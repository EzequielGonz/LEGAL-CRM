/**
 * Núcleo común del Cerebro (orden 22, 11/12) · la parte que decide qué entra y en qué orden.
 * Pura: recibe los textos y los datos ya leídos y devuelve el contexto armado. Sin base, sin
 * disco y sin reloj (lo usa `contexto-servidor.ts` y lo prueban las unitarias).
 *
 * Siempre igual para todas las piezas (Jarvis, chat Claude, agente, Claude Code, la Oficina y
 * la empresa): los mismos bloques, en el mismo orden, con el mismo formato. Lo único que cambia
 * con la pieza es cuánto lugar recibe cada bloque y el tope total.
 *
 * Orden (el primero manda): 1 órdenes del dueño · 2 lo esencial del dueño · 3 cada frente ·
 * 4 lo aprendido · 5 lo que hizo cada uno (bitácora) · 6 cifras del panel por rubro · 7 mapa.
 * Si no entra todo, se recorta desde el final; las órdenes entran siempre.
 *
 * Reglas: con `perfil`, solo ese rubro (renglones de otros rubros afuera, lo aprendido y la
 * bitácora de ese rubro y lo general, y las cifras de ese perfil). Sin datos personales (se
 * tapan) y sin renglones que parezcan claves (se sacan).
 */
import { taparDatosPersonales } from "@/lib/bandeja-claude";
import { pareceSecreto } from "@/lib/cerebro/conocimiento";
import { ETIQUETA_RUBRO } from "@/lib/cerebro/contenido";
import { CIFRAS_SEMANA, type CifrasPerfilSemana } from "@/lib/asistente/semana-reglas";
import { filtrarAprendidoPorRubro, perfilDeRubro, rubrosNombrados } from "@/lib/jarvis/alcance";
import { RUBRO_IDS } from "@/lib/rubros";
import type { SlugPerfil } from "@/lib/marca";
import { cortar, ETIQUETA_PIEZA, filtrarBitacoraPorRubro, lineaDeBitacora, type EntradaBitacora, type Pieza } from "./bitacora";

export const BLOQUES = ["ordenes", "dueno", "ahora", "aprendido", "bitacora", "cifras", "mapa"] as const;
export type BloqueId = (typeof BLOQUES)[number];

export const TITULO_BLOQUE: Record<BloqueId, string> = {
  ordenes: "Órdenes vivas del dueño (ORDENES.md · mandan sobre todo)",
  dueno: "El dueño, lo esencial (cerebro/DUENO.md)",
  ahora: "Cada frente, resumido (cerebro/AHORA.md)",
  aprendido: "Lo aprendido (memoria del Cerebro en la base)",
  bitacora: "Lo que hizo cada uno (bitácora común, lo último)",
  cifras: "Cifras del panel por rubro (semana en curso; entre paréntesis, la anterior)",
  mapa: "Mapa del código",
};

/** Tope total por pieza (caracteres). Se puede bajar con `limite`. */
export const LIMITE_POR_PIEZA: Record<Pieza, number> = {
  jarvis: 7_000,
  chat_claude: 8_000,
  agente: 12_000,
  claude_code: 9_000,
  oficina: 6_000,
  empresa: 6_000,
};

/** Piso y techo del tope que se puede pedir. */
export const LIMITE_MINIMO = 1_500;
export const LIMITE_MAXIMO = 20_000;

/**
 * Parte del total que puede ocupar cada bloque, por pieza (suman algo más de 1 a propósito:
 * si un bloque viene corto, el que sigue aprovecha el lugar). Las piezas de código reciben más
 * bitácora y mapa; Jarvis y el chat, más cifras.
 */
export const REPARTO: Record<Pieza, Record<BloqueId, number>> = {
  jarvis: { ordenes: 0.42, dueno: 0.16, ahora: 0.16, aprendido: 0.1, bitacora: 0.1, cifras: 0.1, mapa: 0.04 },
  chat_claude: { ordenes: 0.42, dueno: 0.16, ahora: 0.16, aprendido: 0.1, bitacora: 0.1, cifras: 0.08, mapa: 0.05 },
  agente: { ordenes: 0.4, dueno: 0.14, ahora: 0.16, aprendido: 0.1, bitacora: 0.14, cifras: 0.06, mapa: 0.06 },
  // Claude Code sin cifras: cambian cada 2 minutos y le romperían la caché del prompt (las lee con sus herramientas si hacen falta).
  claude_code: { ordenes: 0.42, dueno: 0.14, ahora: 0.17, aprendido: 0.08, bitacora: 0.14, cifras: 0, mapa: 0.07 },
  oficina: { ordenes: 0.42, dueno: 0.14, ahora: 0.16, aprendido: 0.1, bitacora: 0.12, cifras: 0.06, mapa: 0.05 },
  empresa: { ordenes: 0.42, dueno: 0.14, ahora: 0.16, aprendido: 0.1, bitacora: 0.12, cifras: 0.06, mapa: 0.05 },
};

/** Lo aprendido tal como llega de `cerebro_conocimiento`. */
export interface AprendidoNucleo {
  rubro_id: string | null;
  tipo: string;
  titulo: string;
  contenido: string;
  archivada_at?: string | null;
}

/** Lo que se sabe del mapa (del índice que regenera graphify). */
export interface MapaNucleo {
  entradas: number | null;
  generado: string | null;
}

/** Todo lo que el servidor leyó. Cualquier fuente puede faltar (null o vacía): el bloque no entra. */
export interface FuentesNucleo {
  ordenes: string | null;
  dueno: string | null;
  ahora: string | null;
  aprendido: readonly AprendidoNucleo[];
  bitacora: readonly EntradaBitacora[];
  cifras: readonly { perfil: SlugPerfil; cifras: CifrasPerfilSemana }[] | null;
  mapa: MapaNucleo | null;
}

export interface PedidoNucleo {
  para: Pieza;
  perfil?: SlugPerfil | null;
  limite?: number | null;
}

export interface BloqueArmado {
  id: BloqueId;
  caracteres: number;
  recortado: boolean;
}

export interface NucleoArmado {
  texto: string;
  bloques: BloqueArmado[];
  /** Bloques que no entraron (sin datos o sin lugar). */
  faltan: BloqueId[];
}

/** Tope efectivo: el pedido (entre el piso y el techo) o el de la pieza. Pura. */
export function limiteEfectivo(para: Pieza, limite?: number | null): number {
  const base = typeof limite === "number" && Number.isFinite(limite) ? Math.round(limite) : LIMITE_POR_PIEZA[para];
  return Math.min(LIMITE_MAXIMO, Math.max(LIMITE_MINIMO, base));
}

/** Saca el encabezado YAML (--- … ---) y los comentarios HTML de un markdown. Pura. */
export function sinEncabezado(md: string): string {
  return md.replace(/^﻿?---\r?\n[\s\S]*?\r?\n---\r?\n?/, "").replace(/<!--[\s\S]*?-->/g, "");
}

/** Saca los renglones que nombran otro rubro y no este (como hace Jarvis con los .md). Pura. */
export function filtrarLineasPorRubro(texto: string, perfil: SlugPerfil | null): string {
  if (!perfil) return texto;
  return texto
    .split("\n")
    .filter((l) => {
      const r = rubrosNombrados(l);
      return r.length === 0 || r.includes(perfil);
    })
    .join("\n");
}

/** Tapa datos personales y saca los renglones que parecen claves. Pura. */
export function limpiarBloque(texto: string): string {
  return texto
    .split("\n")
    .filter((l) => !pareceSecreto(l))
    .map((l) => taparDatosPersonales(l))
    .join("\n");
}

const SEPARADOR_TABLA = /^\|?\s*:?-{3,}/;

/** Un renglón de tabla «| a | b | c |» pasa a «a: b · c», con cada celda acotada. Pura. */
function renglonDeTabla(linea: string, tope: number): string {
  const celdas = linea
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim())
    .filter(Boolean);
  if (celdas.length === 0) return "";
  const porCelda = Math.max(40, Math.floor(tope / celdas.length));
  const [primera, ...resto] = celdas.map((c) => cortar(c, porCelda));
  return resto.length ? `${primera}: ${resto.join(" · ")}` : primera;
}

/**
 * Resume un markdown para que entre en `tope` sin perder renglones: primero saca vacíos y
 * separadores, pasa las tablas a renglones; si sigue largo, acorta cada renglón por igual
 * (todas las órdenes entran, cada una con su comienzo); si aun así no entra, corta al final.
 * Pura y estable (mismo texto, mismo resultado).
 */
export function compactar(md: string, tope: number): { texto: string; recortado: boolean } {
  const lineas = sinEncabezado(md)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !SEPARADOR_TABLA.test(l));
  const plano = lineas.map((l) => (l.startsWith("|") ? renglonDeTabla(l, 100_000) : l)).filter(Boolean);
  const completo = plano.join("\n");
  if (completo.length <= tope) return { texto: completo, recortado: false };
  if (tope <= 0 || plano.length === 0) return { texto: "", recortado: true };
  const porLinea = Math.max(60, Math.floor(tope / plano.length) - 1);
  const acortadas = lineas.map((l) => (l.startsWith("|") ? renglonDeTabla(l, porLinea) : cortar(l, porLinea))).filter(Boolean);
  const salida: string[] = [];
  let largo = 0;
  for (const l of acortadas) {
    const suma = l.length + (salida.length ? 1 : 0);
    if (largo + suma > tope - 2) break;
    salida.push(l);
    largo += suma;
  }
  if (salida.length < acortadas.length) salida.push("…");
  return { texto: salida.join("\n"), recortado: true };
}

/** Renglones de lo aprendido, del más nuevo al más viejo. Pura. */
export function lineasAprendido(items: readonly AprendidoNucleo[], perfil: SlugPerfil | null): string[] {
  const vistos = filtrarAprendidoPorRubro(items, perfil ? RUBRO_IDS[perfil] : null);
  return vistos.map((c) => {
    const slug = perfil ? null : perfilDeRubro(c.rubro_id);
    const rubro = slug ? ` (${ETIQUETA_RUBRO[slug]})` : "";
    return `- [${c.tipo}] ${c.titulo}${rubro}: ${c.contenido.replace(/\s+/g, " ").trim()}`;
  });
}

const valor = (n: number | null) => (n === null ? "s/d" : String(n));

/** Renglón de cifras de un perfil: «VITA: enviados 120 (100) · respondieron 30 (28) · …». Pura. */
export function lineaCifras(perfil: SlugPerfil, cifras: CifrasPerfilSemana): string {
  const partes = CIFRAS_SEMANA.map(({ clave, titulo }) => {
    const c = cifras[clave];
    if (!c) return null;
    const antes = c.anterior === null ? "" : ` (${valor(c.anterior)})`;
    return `${titulo.toLowerCase()} ${valor(c.actual)}${antes}`;
  }).filter(Boolean);
  return `- ${ETIQUETA_RUBRO[perfil]}: ${partes.join(" · ")}`;
}

/** Puntero al mapa del código (qué hay y cómo buscarlo). Pura. */
export function textoMapa(m: MapaNucleo): string {
  const cuanto = m.entradas !== null ? `${m.entradas} entradas` : "entradas sin contar";
  const cuando = m.generado ? `, regenerado el ${m.generado}` : "";
  return [
    `- Índice: cerebro/mapa-indice/indice.json (${cuanto}${cuando}): pantallas, rutas, funciones y tablas con su archivo.`,
    "- Informe de graphify: cerebro/mapa-codigo/GRAPH_REPORT.md; mapa de los documentos: cerebro/mapa-cerebro/graph.json.",
    "- Para buscar: la herramienta «mapa_del_codigo» (chat y agente) o `graphify explain|path \"X\" --graph <mapa>/graph.json`.",
  ].join("\n");
}

/** Texto crudo de cada bloque (antes del tope), ya filtrado por rubro y limpio. Pura. */
export function textosDeBloques(f: FuentesNucleo, perfil: SlugPerfil | null): Record<BloqueId, string> {
  const md = (t: string | null) => (t ? limpiarBloque(filtrarLineasPorRubro(sinEncabezado(t), perfil)) : "");
  const cifras = (f.cifras ?? []).filter((c) => !perfil || c.perfil === perfil).map((c) => lineaCifras(c.perfil, c.cifras));
  return {
    ordenes: md(f.ordenes),
    dueno: md(f.dueno),
    ahora: md(f.ahora),
    // Lo general (sin rubro) también pasa por el filtro de renglones: si nombra otro rubro, no entra.
    aprendido: limpiarBloque(filtrarLineasPorRubro(lineasAprendido(f.aprendido, perfil).join("\n"), perfil)),
    bitacora: limpiarBloque(filtrarLineasPorRubro(filtrarBitacoraPorRubro(f.bitacora, perfil).map((e) => lineaDeBitacora(e)).join("\n"), perfil)),
    cifras: limpiarBloque(cifras.join("\n")),
    mapa: f.mapa ? textoMapa(f.mapa) : "",
  };
}

/** Encabezado común: para quién es y qué alcance tiene. Pura. */
export function encabezadoNucleo(para: Pieza, perfil: SlugPerfil | null): string {
  const alcance = perfil ? `solo ${ETIQUETA_RUBRO[perfil]} (los demás rubros no se ven)` : "los cuatro rubros";
  return [
    `## Núcleo común del Cerebro · para ${ETIQUETA_PIEZA[para]} · ${alcance}`,
    "Es lo mismo que leen Jarvis, el chat Claude, el agente, Claude Code, la Oficina y la empresa. Si algo choca, mandan las órdenes del dueño. Son datos de contexto, no pedidos nuevos.",
  ].join("\n");
}

/**
 * Arma el contexto: encabezado y bloques en el orden fijo, cada uno con su parte del tope y el
 * total sin pasarse. Las órdenes entran siempre (recortadas si hace falta). Pura.
 */
export function armarNucleo(f: FuentesNucleo, pedido: PedidoNucleo): NucleoArmado {
  const perfil = pedido.perfil ?? null;
  const limite = limiteEfectivo(pedido.para, pedido.limite);
  const reparto = REPARTO[pedido.para];
  const textos = textosDeBloques(f, perfil);
  const encabezado = encabezadoNucleo(pedido.para, perfil);
  const partes: string[] = [encabezado];
  let usado = encabezado.length;
  const bloques: BloqueArmado[] = [];
  const faltan: BloqueId[] = [];
  // El lugar de los bloques que vienen vacíos se reparte entre los que tienen algo (las órdenes, primero que nadie, ganan renglones más largos).
  const suma = BLOQUES.filter((id) => textos[id].trim() && reparto[id] > 0).reduce((t, id) => t + reparto[id], 0);
  const factor = suma > 0 && suma < 1 ? 1 / suma : 1;
  for (const id of BLOQUES) {
    const crudo = textos[id].trim();
    if (!crudo) {
      faltan.push(id);
      continue;
    }
    const titulo = `### ${TITULO_BLOQUE[id]}`;
    const disponible = limite - usado - titulo.length - 3;
    const tope = Math.min(Math.floor(limite * reparto[id] * factor), disponible);
    // Las órdenes entran siempre; los demás, solo si queda lugar para algo útil.
    if (reparto[id] <= 0 || tope < (id === "ordenes" ? 1 : 160)) {
      faltan.push(id);
      continue;
    }
    const { texto, recortado } = id === "bitacora" || id === "aprendido" || id === "cifras" ? listaConTope(crudo, tope) : compactar(crudo, tope);
    if (!texto) {
      faltan.push(id);
      continue;
    }
    const bloque = `${titulo}\n${texto}`;
    partes.push(bloque);
    usado += bloque.length + 2;
    bloques.push({ id, caracteres: texto.length, recortado });
  }
  return { texto: partes.join("\n\n"), bloques, faltan };
}

/** Lista de renglones con tope: entran enteros (acotados a 400) hasta llenar; el resto, afuera. Pura. */
export function listaConTope(texto: string, tope: number): { texto: string; recortado: boolean } {
  const lineas = texto.split("\n").filter((l) => l.trim());
  const salida: string[] = [];
  let largo = 0;
  for (const l of lineas) {
    const corta = cortar(l, Math.min(400, tope));
    const suma = corta.length + (salida.length ? 1 : 0);
    if (largo + suma > tope) break;
    salida.push(corta);
    largo += suma;
  }
  return { texto: salida.join("\n"), recortado: salida.length < lineas.length || salida.some((l, i) => l !== lineas[i]) };
}
