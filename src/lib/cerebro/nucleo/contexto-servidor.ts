/**
 * Núcleo común del Cerebro (orden 22, 11/12) · servidor.
 *
 * `contextoDelCerebro({ para, perfil, limite })` es la única puerta por la que Jarvis, el chat
 * Claude, el agente, Claude Code, la Oficina y la empresa toman su contexto del Cerebro: lee las
 * órdenes (ORDENES.md), el perfil del dueño (cerebro/DUENO.md), los frentes (cerebro/AHORA.md),
 * lo aprendido en la base, lo último de la bitácora común, las cifras de la semana por rubro y el
 * índice del mapa, y se lo pasa a `armarNucleo` (pura), que decide qué entra y en qué orden.
 *
 * Nunca rompe: si falta un archivo, una tabla o la base tarda, ese bloque no entra y el resto sí.
 * Caché corta (60 s por pieza, rubro y tope) para no releer en cada mensaje.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { esSlugPerfil, type SlugPerfil } from "@/lib/marca";
import { perfilDeRubro } from "@/lib/jarvis/alcance";
import { leerAprendido } from "@/lib/cerebro/conocimiento-servidor";
import { resumenSemanaEnMemoria } from "@/lib/asistente/semana-cache";
import { bloqueDeReferencias, pideCodigo, referenciasMapa } from "./vinculos";
import { indiceDelProyecto } from "./indice-servidor";
import { armarNucleo, limiteEfectivo, type FuentesNucleo, type MapaNucleo, type NucleoArmado } from "./armar";
import { leerBitacora } from "./bitacora-servidor";
import type { Pieza } from "./bitacora";

const TTL_MS = 60_000;
const ESPERA_MS = 4_000;

const cacheTexto = new Map<string, { hasta: number; valor: NucleoArmado }>();
const cacheArchivo = new Map<string, { hasta: number; valor: string | null }>();

/** Lee un archivo del repo (viaja con el despliegue, ver next.config). Null si no está. */
function leerArchivo(relativo: string): string | null {
  const ahora = Date.now();
  const guardado = cacheArchivo.get(relativo);
  if (guardado && guardado.hasta > ahora) return guardado.valor;
  let valor: string | null = null;
  try {
    valor = readFileSync(join(process.cwd(), relativo), "utf8");
  } catch {
    valor = null;
  }
  cacheArchivo.set(relativo, { hasta: ahora + TTL_MS, valor });
  return valor;
}

/** Del índice del mapa, solo cuántas entradas tiene y cuándo se generó. */
function leerMapa(): MapaNucleo | null {
  const indice = indiceDelProyecto();
  return indice ? { entradas: indice.entradas.length, generado: indice.generado } : null;
}

function conTiempo<T>(p: Promise<T>, siFalla: T): Promise<T> {
  return Promise.race([p.catch(() => siFalla), new Promise<T>((resolver) => setTimeout(() => resolver(siFalla), ESPERA_MS))]);
}

/** Acepta el slug de un perfil o el id de un rubro; cualquier otra cosa es «los cuatro». */
export function perfilDe(v: unknown): SlugPerfil | null {
  if (esSlugPerfil(v)) return v;
  return typeof v === "string" ? perfilDeRubro(v) : null;
}

/** Lee todas las fuentes en paralelo, cada una con su red de seguridad. */
async function leerFuentes(perfil: SlugPerfil | null, hasta: string | null): Promise<FuentesNucleo> {
  const [aprendido, bitacora, semana] = await Promise.all([
    conTiempo(leerAprendido(60), { disponible: false, items: [] }),
    conTiempo(leerBitacora(12, perfil, hasta), { disponible: false, entradas: [] }),
    conTiempo(
      (async () => {
        try {
          return await resumenSemanaEnMemoria();
        } catch {
          return null;
        }
      })(),
      null,
    ),
  ]);
  return {
    ordenes: leerArchivo("ORDENES.md"),
    dueno: leerArchivo("cerebro/DUENO.md"),
    ahora: leerArchivo("cerebro/AHORA.md"),
    aprendido: aprendido.items,
    bitacora: bitacora.entradas,
    cifras: semana?.perfiles ?? null,
    mapa: leerMapa(),
  };
}

/**
 * Opciones del núcleo. `perfil`: slug o id del rubro (solo ese rubro). `limite`: tope en caracteres.
 * `hasta`: fecha de corte de la bitácora (Claude Code la usa con el inicio de la sesión para que su
 * sistema no cambie entre mensajes y no se pierda la caché del prompt).
 */
export interface OpcionesNucleo {
  para: Pieza;
  consulta?: string;
  perfil?: unknown;
  limite?: number | null;
  hasta?: string | null;
}

/** El núcleo armado con el detalle de qué entró (para pruebas manuales y la pantalla del Cerebro). */
export async function nucleoDelCerebro(p: OpcionesNucleo): Promise<NucleoArmado> {
  const perfil = perfilDe(p.perfil);
  const hasta = p.hasta ?? null;
  const clave = `${p.para}|${perfil ?? "todos"}|${p.limite ?? ""}|${hasta ?? ""}`;
  const ahora = Date.now();
  const guardado = cacheTexto.get(clave);
  if (guardado && guardado.hasta > ahora) return guardado.valor;
  let valor: NucleoArmado;
  try {
    valor = armarNucleo(await leerFuentes(perfil, hasta), { para: p.para, perfil, limite: p.limite });
  } catch {
    valor = { texto: "", bloques: [], faltan: [] };
  }
  cacheTexto.set(clave, { hasta: ahora + TTL_MS, valor });
  if (cacheTexto.size > 64) cacheTexto.delete(cacheTexto.keys().next().value as string);
  return valor;
}

/**
 * El contexto común del Cerebro para una pieza, listo para pegar en su sistema o en su primer
 * mensaje. `perfil` acepta el slug o el id del rubro: con uno, solo entra ese rubro. Nunca tira
 * error: en el peor caso devuelve "".
 */
export async function contextoDelCerebro(p: OpcionesNucleo): Promise<string> {
  const base = await nucleoDelCerebro(p);
  // La caché compartida contiene solo el núcleo. Las referencias se resuelven por turno,
  // sin incluir el pedido en las claves y sin quitar lugar a las órdenes.
  if (!p.consulta || !pideCodigo(p.consulta)) return base.texto;
  const mapa = indiceDelProyecto();
  if (!mapa) return base.texto;
  const inicio = base.bloques.at(-1)?.id === "mapa" ? base.texto.lastIndexOf("### Mapa del código\n") : -1;
  const prefijo = inicio < 0 ? base.texto : base.texto.slice(0, inicio).trimEnd();
  const espacio = Math.min(570, limiteEfectivo(p.para, p.limite) - prefijo.length - 2);
  if (espacio < 115) return base.texto;
  const pistas = bloqueDeReferencias(referenciasMapa(mapa.entradas, p.consulta, perfilDe(p.perfil)), espacio);
  return pistas ? [prefijo, pistas].filter(Boolean).join("\n\n") : base.texto;
}
