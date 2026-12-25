/**
 * Los grupos de Chats, en el servidor (25/12, plano 04 · 3.3). Una sola lectura por grupo: la cifra es el largo de la
 * lista, nunca otra cuenta. Quien llama ya comprobó la sesión.
 */
import { exigir } from "@/lib/base/resultado";
import { soloDigitos } from "@/lib/busqueda";
import { crearMemoriaCorta } from "@/lib/cifras/memoria";
import { enTandas } from "@/lib/cifras/paginar";
import type { SlugPerfil } from "@/lib/marca";
import { normalizePhoneAR } from "@/lib/phone";
import { RUBRO_IDS } from "@/lib/rubros";
import { createAdminClient } from "@/lib/supabase/admin";
import { DERIVADOS, leerCaptados, POR_DERIVAR, resumenDeCaptados } from "./captados";
import type { DireccionChats } from "./direccion";
import { leerChatsDeLaCausa, leerIncidencias, TRAMO_DETENCIONES } from "./incidencias";
import { leerEsperan, leerPrioritarios } from "./prioritarios";
import { leerSeguimiento } from "./seguimiento";
import { enlaceDeFila, type LecturaDeGrupo } from "./servidor-tipos";
import type { FilaGrupo, GrupoConCifra, GrupoDeLista, RespuestaConteos, RespuestaGrupo, ResumenDeGrupos } from "./tipos";

export const FILAS_POR_PAGINA = 40;
/** Con más filas que suman, la cifra es «—»: no se afirma. */
export const MAX_FILAS = 2000;

const MEMORIA_MS = 20_000;
type Prioritarios = Awaited<ReturnType<typeof leerPrioritarios>>;
type Seguimiento = Awaited<ReturnType<typeof leerSeguimiento>>;
/** Se vacían al responder, derivar o tomar un chat. Los otros grupos no guardan nada: sus rutas no avisan. */
const memoriaCaptados = crearMemoriaCorta<LecturaDeGrupo>(MEMORIA_MS, Date.now, { deCifras: true });
const memoriaPrioritarios = crearMemoriaCorta<Prioritarios>(MEMORIA_MS, Date.now, { deCifras: true });

const captados = (perfil: SlugPerfil) => memoriaCaptados.leer(perfil, () => leerCaptados(perfil));
const prioritarios = (perfil: SlugPerfil) => memoriaPrioritarios.leer(perfil, () => leerPrioritarios(perfil));

/** Las detenciones vigentes se muestran al final de Incidencias, pero son un registro: no suman. Pura. */
export function cuentaEnElGrupo(grupo: GrupoDeLista, fila: Pick<FilaGrupo, "tramo">): boolean {
  return !(grupo === "incidencias" && fila.tramo === TRAMO_DETENCIONES);
}

const lasQueSuman = (grupo: GrupoDeLista, filas: FilaGrupo[]) => filas.filter((f) => cuentaEnElGrupo(grupo, f)).length;
const pasaElTope = (grupo: GrupoDeLista, lectura: LecturaDeGrupo) => lasQueSuman(grupo, lectura.filas) > MAX_FILAS;

/**
 * `filas`: las que quedan después de filtrar. `null` si el grupo pasa el tope o faltó una fuente que suma: sin las
 * detenciones, que se nombran igual que su tramo, la cifra sigue siendo cierta. Pura.
 */
export function totalDelGrupo(grupo: GrupoDeLista, lectura: LecturaDeGrupo, filas = lectura.filas): number | null {
  if (lectura.sinLeer.some((fuente) => cuentaEnElGrupo(grupo, { tramo: fuente })) || pasaElTope(grupo, lectura)) return null;
  return lasQueSuman(grupo, filas);
}

/** Si la página pedida ya no existe (el grupo se achicó), la última. Pura. */
export function paginaDe(filas: FilaGrupo[], pedida: number): Pick<RespuestaGrupo, "pagina" | "paginas" | "filas"> {
  const paginas = Math.max(1, Math.ceil(filas.length / FILAS_POR_PAGINA));
  const pagina = Math.min(Math.max(1, pedida), paginas);
  return { pagina, paginas, filas: filas.slice((pagina - 1) * FILAS_POR_PAGINA, pagina * FILAS_POR_PAGINA) };
}

const soloPenal = (filas: FilaGrupo[], penal: boolean) => (penal ? filas.filter((f) => f.penal) : filas);

/** `penal` llega hasta Incidencias porque junta los envíos por causa; en el resto alcanza con filtrar las filas. */
function leerGrupo(grupo: GrupoDeLista, perfil: SlugPerfil, penal: boolean, causa: string | null = null): Promise<LecturaDeGrupo> {
  switch (grupo) {
    case "captados":
      return captados(perfil);
    case "prioritarios":
      return prioritarios(perfil);
    case "seguimiento":
      return leerSeguimiento(perfil);
    case "incidencias":
      return causa ? leerChatsDeLaCausa(perfil, causa) : leerIncidencias(perfil, new Date(), penal);
    case "esperan":
      return leerEsperan(perfil);
  }
}

/* ───────────── Cifras ───────────── */

/** La fecha de quien más esperó, en cualquier nivel. */
function esperaMasLarga(filas: FilaGrupo[]): string | null {
  return filas.reduce<string | null>((vieja, f) => (f.desde && (!vieja || Date.parse(f.desde) < Date.parse(vieja)) ? f.desde : vieja), null);
}

async function resumir(grupo: GrupoConCifra, perfil: SlugPerfil, penal: boolean): Promise<Partial<ResumenDeGrupos>> {
  const lectura = await leerGrupo(grupo, perfil, penal);
  const filas = soloPenal(lectura.filas, penal);
  const total = totalDelGrupo(grupo, lectura, filas);
  if (total === null) return { [grupo]: null };
  if (grupo === "captados") return { captados: resumenDeCaptados(filas) };
  if (grupo === "prioritarios") {
    const proximos = filas.slice(0, 2).map((f) => ({ clave: f.clave, href: enlaceDeFila(perfil, f) }));
    return { prioritarios: { total, desde: esperaMasLarga(filas), proximos } };
  }
  return { [grupo]: { total } };
}

/**
 * Lee solo los grupos pedidos; el que falla queda en `null` y no toca a los otros. La usan `conteos=1` y la portada:
 * no hay otra cuenta.
 */
export async function resumenDeGrupos(perfil: SlugPerfil, grupos: readonly GrupoConCifra[], opciones: { penal?: boolean } = {}): Promise<ResumenDeGrupos> {
  const partes = await Promise.all(
    grupos.map((grupo) =>
      resumir(grupo, perfil, !!opciones.penal).catch((err): Partial<ResumenDeGrupos> => {
        console.error(`[chats/grupos] No se pudo contar ${grupo}:`, err?.message ?? err);
        return { [grupo]: null };
      })
    )
  );
  return Object.assign({ perfil }, ...partes);
}

export async function conteosDeGrupos(perfil: SlugPerfil, penal = false): Promise<RespuestaConteos> {
  const r = await resumenDeGrupos(perfil, ["captados", "prioritarios", "seguimiento", "incidencias"], { penal });
  const total = (g: GrupoConCifra) => r[g]?.total ?? null;
  return {
    perfil,
    conteos: { captados: total("captados"), prioritarios: total("prioritarios"), seguimiento: total("seguimiento"), incidencias: total("incidencias") },
    proximos: r.prioritarios?.proximos ?? null,
  };
}

/* ───────────── Listas ───────────── */

/** Un grupo que no se pudo leer. Dice cuál: con `auto`, quien pidió no lo sabe. */
export class GrupoSinLeer extends Error {
  constructor(readonly grupo: GrupoDeLista, causa: unknown) {
    super((causa as Error)?.message ?? String(causa));
    this.name = "GrupoSinLeer";
  }
}

export type PedidoDeGrupo = Pick<DireccionChats, "penal" | "q" | "pagina" | "tramo" | "motivo" | "causa"> & { grupo: GrupoDeLista | "auto" };

const sinTildes = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/**
 * Las formas en que puede estar guardado un teléfono escrito a mano: se guardan como 549 + área + número y la gente los
 * escribe con 0, con 15 o sin el 9. Las que recortan piden 6 dígitos: con menos, cualquiera coincide. Pura.
 */
export function formasDelTelefono(escrito: string): string[] {
  const digitos = soloDigitos(escrito);
  if (!digitos) return [];
  const local = digitos.replace(/^54/, "").replace(/^0/, "");
  const recortadas = [local, normalizePhoneAR(escrito).phone ?? ""];
  if (/^15\d{6,8}$/.test(local)) recortadas.push(local.slice(2));
  // Con 0 y 15 («0351 15 …») el largo es 12: el 15 va después de un área de 2, 3 o 4 dígitos.
  if (local.length === 12) for (const n of [2, 3, 4]) if (local.startsWith("15", n)) recortadas.push(local.slice(0, n) + local.slice(n + 2));
  return [...new Set([digitos, ...recortadas.filter((d) => d.length >= 6)])];
}

/** Por nombre o por teléfono. El teléfono lo compara la base: no se trae ni viaja en la fila. */
async function buscar(perfil: SlugPerfil, filas: FilaGrupo[], q: string): Promise<FilaGrupo[]> {
  const nombre = sinTildes(q);
  const formas = /^[\d\s()+.-]+$/.test(q) ? formasDelTelefono(q) : [];
  const conEseTelefono = new Set<string>();
  if (formas.length) {
    const s = createAdminClient();
    const ids = [...new Set(filas.flatMap((f) => f.contactId ?? []))];
    const partes = await Promise.all(
      enTandas(ids).map(async (tanda) =>
        exigir(await s.from("contacts").select("id").eq("rubro_id", RUBRO_IDS[perfil]).in("id", tanda).or(formas.map((d) => `phone.ilike.%${d}%`).join(",")), "chats/grupos: buscar por teléfono")
      )
    );
    for (const c of partes.flat() as { id: string }[]) conEseTelefono.add(c.id);
  }
  return filas.filter((f) => sinTildes(f.nombre).includes(nombre) || (f.contactId !== null && conEseTelefono.has(f.contactId)));
}

async function listar(grupo: GrupoDeLista, perfil: SlugPerfil, p: PedidoDeGrupo): Promise<RespuestaGrupo> {
  try {
    const lectura = await leerGrupo(grupo, perfil, p.penal, p.causa);
    let filas = soloPenal(lectura.filas, p.penal);
    if (grupo === "captados" && p.tramo) {
      const tramo = p.tramo === "por-derivar" ? POR_DERIVAR : DERIVADOS;
      filas = filas.filter((f) => f.tramo === tramo);
    }
    if (grupo === "prioritarios" && p.motivo === "piden_persona") {
      const pidieron = new Set((lectura as Prioritarios).pidieronPersona);
      filas = filas.filter((f) => pidieron.has(f.clave));
    }
    if (p.q) filas = await buscar(perfil, filas, p.q);
    const sinLeer = pasaElTope(grupo, lectura) ? [...lectura.sinLeer, `el total (son más de ${MAX_FILAS.toLocaleString("es-AR")})`] : lectura.sinLeer;
    return {
      perfil,
      grupo,
      total: totalDelGrupo(grupo, lectura, filas),
      ...paginaDe(filas, p.pagina),
      sinLeer,
      ...(grupo === "seguimiento" ? { programadosDelAsistente: (lectura as Seguimiento).programadosDelAsistente } : {}),
    };
  } catch (err) {
    throw new GrupoSinLeer(grupo, err);
  }
}

/** Con `auto` abre Prioritarios si hay alguien y, si no, Captados. Si Prioritarios no se puede leer, no se saltea. */
export async function listaDeGrupo(perfil: SlugPerfil, p: PedidoDeGrupo): Promise<RespuestaGrupo> {
  if (p.grupo !== "auto") return listar(p.grupo, perfil, p);
  const primero = await listar("prioritarios", perfil, p);
  return primero.total === 0 ? listar("captados", perfil, p) : primero;
}
