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
 * Cifras (19/12, auditoría de Gemini en la Oficina del 16/12): el lugar de las cifras queda
 * reservado y, si no alcanza, se achica parejo el renglón de cada rubro (mismo formato para los
 * cuatro). Antes se cortaba al final y Autos y Marketing quedaban afuera. Lo esencial (envíos,
 * captados y citas) guarda la semana anterior mientras entre, y el título dice si la trae.
 *
 * Reglas: con `perfil`, solo ese rubro (renglones de otros rubros afuera, lo aprendido y la
 * bitácora de ese rubro y lo general, y las cifras de ese perfil). Sin datos personales (se
 * tapan) y sin renglones que parezcan claves (se sacan). Las cifras no se tapan: son números y
 * nombres fijos, y el tapado las confundía con teléfonos.
 */
import { taparDatosPersonales } from "@/lib/bandeja-claude";
import { pareceSecreto, pieDeConocimiento } from "@/lib/cerebro/conocimiento";
import { ETIQUETA_RUBRO } from "@/lib/cerebro/contenido";
import { CIFRAS_SEMANA, type CifrasPerfilSemana, type ClaveSemana } from "@/lib/asistente/semana-reglas";
import { filtrarAprendidoPorRubro, rubrosNombrados } from "@/lib/jarvis/alcance";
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

/** Comienzo común del título de cifras: sirve para encontrar el bloque en el texto armado. */
export const PREFIJO_TITULO_CIFRAS = "Cifras del panel por rubro";

/** Título de cifras cuando el formato que entró no lleva la semana anterior (no promete paréntesis que no están). */
export const TITULO_CIFRAS_SIN_ANTERIOR = `${PREFIJO_TITULO_CIFRAS} (semana en curso)`;

/** El título de cifras que corresponde al formato usado. Pura. */
export function tituloCifras(antes: boolean): string {
  return antes ? TITULO_BLOQUE.cifras : TITULO_CIFRAS_SIN_ANTERIOR;
}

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
  fuente?: string | null;
  creado_por?: string;
  created_at?: string;
  responsable?: string | null;
  vigente_hasta?: string | null;
  reemplaza_id?: string | null;
}

/** Lo que se sabe del mapa (del índice que regenera graphify). */
export interface MapaNucleo {
  entradas: number | null;
  generado: string | null;
  /** Qué versión del código tiene y si quedó vieja. */
  version?: string;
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

/** Lugar mínimo para que un bloque (salvo las órdenes) valga la pena. */
const MINIMO_BLOQUE = 160;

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

/** Renglones de lo aprendido, del más nuevo al más viejo. Sin perfil, solo lo común: los negocios no se mezclan. Pura. */
export function lineasAprendido(items: readonly AprendidoNucleo[], perfil: SlugPerfil | null): string[] {
  const vistos = filtrarAprendidoPorRubro(items, perfil ? RUBRO_IDS[perfil] : null).filter((c) => perfil !== null || c.rubro_id === null);
  return vistos.map((c) => {
    // La fuente va antes del texto: si el renglón se acorta, se pierde el final y no de dónde salió.
    const pie = c.created_at ? ` (${cortar(pieDeConocimiento({ ...c, fuente: c.fuente ?? null }), 160)})` : "";
    return `- [${c.tipo}] ${c.titulo}${pie}: ${c.contenido.replace(/\s+/g, " ").trim()}`;
  });
}

const valor = (n: number | null) => (n === null ? "s/d" : String(n));

/** Cifras de un perfil, como llegan del resumen de la semana. */
export interface CifrasDePerfil {
  perfil: SlugPerfil;
  cifras: CifrasPerfilSemana;
}

/** Cómo se escribe el renglón de cifras de un rubro: qué cifras, con qué nombre y si va la semana anterior. */
export interface FormatoCifras {
  claves: readonly ClaveSemana[];
  corto: boolean;
  antes: boolean;
}

/** Nombres cortos de cada cifra, para cuando hay que achicar. */
export const NOMBRE_CORTO_CIFRA: Record<ClaveSemana, string> = {
  enviados: "enviados",
  respondieron: "respondieron",
  captados: "captados",
  citas: "citas",
  derivados: "derivados",
  campanas: "campañas",
  piden: "piden persona",
};

const TODAS_LAS_CIFRAS: readonly ClaveSemana[] = CIFRAS_SEMANA.map((c) => c.clave);

/** Lo esencial de cada rubro: lo último que se saca. */
export const CIFRAS_ESENCIALES: readonly ClaveSemana[] = ["enviados", "captados", "citas"];

/**
 * Formatos del renglón de cifras, en orden de preferencia (del más completo al más chico). Antes
 * de perder la semana anterior se sacan las cifras menos importantes: lo esencial (envíos,
 * captados y citas) conserva la comparación mientras entre. El último deja lo esencial sin la
 * semana anterior. Todos los rubros usan siempre el mismo formato.
 */
export const FORMATOS_CIFRAS: readonly FormatoCifras[] = [
  { claves: TODAS_LAS_CIFRAS, corto: false, antes: true },
  { claves: TODAS_LAS_CIFRAS, corto: true, antes: true },
  { claves: ["enviados", "respondieron", "captados", "citas", "derivados"], corto: true, antes: true },
  { claves: CIFRAS_ESENCIALES, corto: true, antes: true },
  { claves: CIFRAS_ESENCIALES, corto: true, antes: false },
];

/** Renglón de cifras de un perfil: «VITA: mensajes enviados 120 (100) · personas que respondieron 30 (28) · …». Pura. */
export function lineaCifras(perfil: SlugPerfil, cifras: CifrasPerfilSemana, formato: FormatoCifras = FORMATOS_CIFRAS[0]): string {
  const partes = formato.claves
    .map((clave) => {
      const c = cifras[clave];
      if (!c) return null;
      const nombre = formato.corto ? NOMBRE_CORTO_CIFRA[clave] : (CIFRAS_SEMANA.find((x) => x.clave === clave)?.titulo ?? clave).toLowerCase();
      // Si el formato lleva la semana anterior, la llevan todos los rubros: sin dato, «(s/d)» (misma estructura para los cuatro).
      const antes = formato.antes ? ` (${valor(c.anterior)})` : "";
      return `${nombre} ${valor(c.actual)}${antes}`;
    })
    .filter(Boolean);
  return `- ${ETIQUETA_RUBRO[perfil]}: ${partes.join(" · ")}`;
}

/** Las cifras que corresponden al pedido: con perfil, solo ese rubro; sin perfil, los cuatro. Pura. */
export function cifrasDelPedido(f: FuentesNucleo, perfil: SlugPerfil | null): CifrasDePerfil[] {
  return (f.cifras ?? []).filter((c) => !perfil || c.perfil === perfil);
}

/**
 * Bloque de cifras con tope, sin dejar rubros afuera: usa el formato más completo que entra
 * entero para todos; si ni el más chico entra, acorta cada renglón por igual (cada rubro recibe
 * la misma parte). Nunca corta al final de la lista. `antes` dice si los renglones llevan la
 * semana anterior (para elegir el título). Pura y estable.
 */
export function cifrasConTope(cifras: readonly CifrasDePerfil[], tope: number): { texto: string; recortado: boolean; antes: boolean } {
  if (!cifras.length || tope <= 0) return { texto: "", recortado: cifras.length > 0, antes: false };
  for (let i = 0; i < FORMATOS_CIFRAS.length; i++) {
    const texto = cifras.map((c) => lineaCifras(c.perfil, c.cifras, FORMATOS_CIFRAS[i])).join("\n");
    if (texto.length <= tope) return { texto, recortado: i > 0, antes: FORMATOS_CIFRAS[i].antes };
  }
  const porRenglon = Math.max(1, Math.floor((tope - (cifras.length - 1)) / cifras.length));
  const ultimo = FORMATOS_CIFRAS[FORMATOS_CIFRAS.length - 1];
  return { texto: cifras.map((c) => cortar(lineaCifras(c.perfil, c.cifras, ultimo), porRenglon)).join("\n"), recortado: true, antes: ultimo.antes };
}

/** Puntero al mapa del código (qué hay y cómo buscarlo). Pura. */
export function textoMapa(m: MapaNucleo): string {
  const cuanto = m.entradas !== null ? `${m.entradas} entradas` : "entradas sin contar";
  const cuando = m.generado ? `, regenerado el ${m.generado}` : "";
  return [
    `- Índice: cerebro/mapa-indice/indice.json (${cuanto}${cuando}): pantallas, rutas, funciones y tablas con su archivo.`,
    ...(m.version ? [`- ${m.version}`] : []),
    "- Informe de graphify: cerebro/mapa-codigo/GRAPH_REPORT.md; mapa de los documentos: cerebro/mapa-cerebro/graph.json.",
    "- Para buscar: la herramienta «mapa_del_codigo» (chat y agente) o `graphify explain|path \"X\" --graph <mapa>/graph.json`.",
  ].join("\n");
}

/** Texto crudo de cada bloque (antes del tope), ya filtrado por rubro y limpio. Pura. */
export function textosDeBloques(f: FuentesNucleo, perfil: SlugPerfil | null): Record<BloqueId, string> {
  const md = (t: string | null) => (t ? limpiarBloque(filtrarLineasPorRubro(sinEncabezado(t), perfil)) : "");
  const cifras = cifrasDelPedido(f, perfil).map((c) => lineaCifras(c.perfil, c.cifras));
  return {
    ordenes: md(f.ordenes),
    dueno: md(f.dueno),
    ahora: md(f.ahora),
    // Lo general (sin rubro) también pasa por el filtro de renglones: si nombra otro rubro, no entra.
    aprendido: limpiarBloque(filtrarLineasPorRubro(lineasAprendido(f.aprendido, perfil).join("\n"), perfil)),
    bitacora: limpiarBloque(filtrarLineasPorRubro(filtrarBitacoraPorRubro(f.bitacora, perfil).map((e) => lineaDeBitacora(e)).join("\n"), perfil)),
    // Las cifras se arman solo con números y nombres fijos: no pueden traer datos de personas. No pasan por el tapado,
    // que confundía «enviados 1950 (1850)» con un teléfono y dejaba «enviados •••)».
    cifras: cifras.join("\n"),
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
  const parteDe = (id: BloqueId) => Math.floor(limite * reparto[id] * factor);
  // Las cifras tienen su lugar guardado: los bloques de antes no se lo comen (si no, los últimos rubros quedaban afuera).
  const reservaCifras = textos.cifras.trim() !== "" && parteDe("cifras") >= MINIMO_BLOQUE ? parteDe("cifras") + `### ${TITULO_BLOQUE.cifras}`.length + 3 : 0;
  const cifras = cifrasDelPedido(f, perfil);
  for (const id of BLOQUES) {
    const crudo = textos[id].trim();
    if (!crudo) {
      faltan.push(id);
      continue;
    }
    const titulo = `### ${TITULO_BLOQUE[id]}`;
    const antesDeCifras = BLOQUES.indexOf(id) < BLOQUES.indexOf("cifras");
    const disponible = limite - usado - titulo.length - 3 - (antesDeCifras ? reservaCifras : 0);
    const tope = Math.min(parteDe(id), disponible);
    // Las órdenes entran siempre; los demás, solo si queda lugar para algo útil.
    if (reparto[id] <= 0 || tope < (id === "ordenes" ? 1 : MINIMO_BLOQUE)) {
      faltan.push(id);
      continue;
    }
    const armado =
      id === "cifras"
        ? cifrasConTope(cifras, tope)
        : id === "bitacora" || id === "aprendido"
          ? listaConTope(crudo, tope)
          : compactar(crudo, tope);
    const { texto, recortado } = armado;
    if (!texto) {
      faltan.push(id);
      continue;
    }
    // El título de cifras dice lo que hay: sin semana anterior, no promete paréntesis (nunca es más largo que el reservado).
    const encabezadoBloque = id === "cifras" ? `### ${tituloCifras(Boolean((armado as { antes?: boolean }).antes))}` : titulo;
    const bloque = `${encabezadoBloque}\n${texto}`;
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
