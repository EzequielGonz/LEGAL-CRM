/**
 * Mapa del Cerebro con buscador (06/12). Pedido del dueño (05/12): el Mapa
 * tiene que tener una búsqueda que lleve al archivo o a la pantalla.
 *
 * Los mapas de Graphify (`cerebro/mapa-codigo/graph.json`, 5,8 MB, y
 * `cerebro/mapa-cerebro/graph.json`, 2,6 MB) son muy pesados para viajar con
 * el panel. De ellos se genera un índice liviano (`cerebro/mapa-indice/
 * indice.json`, ver `generar.ts` en esa carpeta) con:
 *  - una entrada por pantalla del panel (cada `page.tsx`, con su dirección);
 *  - una por archivo de código y por cada pieza principal (funciones,
 *    componentes, tipos) con la línea donde está;
 *  - una por título de los documentos del cerebro y la memoria (sin los
 *    chats exportados, que son ruido).
 * Funciones puras, sin dependencias, para usarlas desde el generador y desde
 * la ruta de búsqueda. Sin datos de personas: el mapa solo tiene nombres de
 * archivos, funciones y títulos.
 */

export type TipoEntrada = "pantalla" | "archivo" | "pieza" | "documento";

export interface EntradaMapa {
  /** tipo */
  t: TipoEntrada;
  /** nombre a mostrar */
  n: string;
  /** archivo (ruta desde la raíz del repo) */
  r: string;
  /** línea (0 si no corresponde) */
  l: number;
  /** grupo o barrio de Graphify (las piezas no lo llevan: el índice queda más liviano) */
  g?: string;
  /** dirección de la pantalla del panel, si es una pantalla */
  p?: string;
}

export interface IndiceMapa {
  generado: string;
  entradas: EntradaMapa[];
  /** Huella del código con el que se hizo el mapa (ver `src/lib/conocimiento/huella-codigo.mjs`). */
  huella?: string | null;
  /** Versión del código indexada: es un dato para ubicarse, no se usa para comparar. */
  commit?: string | null;
}

export interface VersionMapa {
  estado: "al_dia" | "viejo" | "sin_comparar";
  generado: string | null;
  /** Primeros 8 del commit indexado, o null si no se guardó. */
  commit: string | null;
  texto: string;
}

/**
 * Qué versión del código está en el mapa y si es la de hoy. Se compara por la huella del contenido: el número de
 * versión cambia hasta con un documento. Si falta alguna de las dos huellas lo dice; nunca lo da por al día. Pura.
 */
export function versionDelMapa(indice: Pick<IndiceMapa, "generado" | "huella" | "commit"> | null, huellaActual: string | null | undefined): VersionMapa {
  if (!indice) return { estado: "sin_comparar", generado: null, commit: null, texto: "No pude leer el mapa del código." };
  const generado = indice.generado || null;
  const commit = indice.commit ? indice.commit.slice(0, 8) : null;
  const [a, m, d] = (generado ?? "").split("-");
  const cual = `Mapa ${d ? `del ${d}/${m}/${a}` : "sin fecha"}${commit ? `, versión ${commit}` : ""}`;
  const base = { generado, commit };
  if (!indice.huella) return { ...base, estado: "sin_comparar", texto: `${cual}: no guarda con qué código se hizo. Puede estar viejo; mirá el archivo antes de cambiar algo.` };
  if (!huellaActual) return { ...base, estado: "sin_comparar", texto: `${cual}: no pude compararlo con el código de hoy. Mirá el archivo antes de cambiar algo.` };
  if (indice.huella !== huellaActual) return { ...base, estado: "viejo", texto: `${cual}: quedó viejo, el código cambió después. Mirá el archivo antes de cambiar algo.` };
  return { ...base, estado: "al_dia", texto: `${cual}: al día con el código.` };
}

export interface NodoGrafo {
  label?: unknown;
  source_file?: unknown;
  source_location?: unknown;
  community_name?: unknown;
  file_type?: unknown;
  node_kind?: unknown;
}

export const REPO_PUBLICO = "https://github.com/EzequielGonz/LEGAL-CRM/blob/main";

/** Carpetas de código que valen para el mapa (las pruebas y la configuración quedan afuera). */
const CODIGO_UTIL = /^src\//;
/** Documentos que no se indexan: chats exportados, muy largos y repetitivos. */
const DOC_EXCLUIDO = /^cerebro\/chats\//;

/** «L73» → 73. */
export function lineaDe(loc: unknown): number {
  const m = /^L(\d+)/.exec(String(loc ?? ""));
  return m ? Number(m[1]) : 0;
}

/**
 * Dirección de una pantalla a partir de su `page.tsx`: saca los grupos entre
 * paréntesis. Devuelve null si la dirección necesita un dato (un `[id]`).
 */
export function rutaDePagina(archivo: string): string | null {
  const m = /^src\/app\/(.*)page\.tsx$/.exec(archivo);
  if (!m) return null;
  const partes = m[1].split("/").filter(Boolean).filter((p) => !/^\(.*\)$/.test(p));
  if (partes.some((p) => p.startsWith("[") || p.startsWith("@") || p.startsWith("_"))) return null;
  return `/${partes.join("/")}`;
}

/** Nombre legible de una pantalla: «/panel/marketing/campanas» → «Panel · marketing · campanas». */
export function nombrePantalla(ruta: string): string {
  if (ruta === "/") return "Inicio del panel";
  const partes = ruta.split("/").filter(Boolean);
  return partes.map((p, i) => (i === 0 ? p.charAt(0).toUpperCase() + p.slice(1) : p)).join(" · ").replace(/[-_]/g, " ");
}

/** Arma las entradas del índice a partir de los nodos de los dos mapas. Pura. */
export function indiceDeGrafos(codigo: readonly NodoGrafo[], documentos: readonly NodoGrafo[], generado: string): IndiceMapa {
  const out: EntradaMapa[] = [];
  const archivos = new Map<string, string>();
  const vistas = new Set<string>();
  const agregar = (e: EntradaMapa) => {
    const k = `${e.t}|${e.r}|${e.n}|${e.l}`;
    if (vistas.has(k)) return;
    vistas.add(k);
    out.push(e);
  };

  for (const n of codigo) {
    const r = String(n.source_file ?? "");
    if (!CODIGO_UTIL.test(r)) continue;
    const g = String(n.community_name ?? "");
    if (!archivos.has(r)) archivos.set(r, g);
    const nombre = String(n.label ?? "").trim();
    if (!nombre || nombre.length > 80 || nombre === r.split("/").pop()) continue;
    // Solo piezas con nombre propio (Componente, funcionPublica): fuera variables sueltas de una letra.
    if (!/^[A-Za-z_$][\w$]{2,}/.test(nombre)) continue;
    agregar({ t: "pieza", n: nombre, r, l: lineaDe(n.source_location) });
  }
  for (const [r, g] of archivos) {
    const p = rutaDePagina(r);
    if (p) agregar({ t: "pantalla", n: nombrePantalla(p), r, l: 0, g, p });
    agregar({ t: "archivo", n: r.split("/").pop() ?? r, r, l: 0, g });
  }

  const docs = new Set<string>();
  for (const n of documentos) {
    const r = String(n.source_file ?? "");
    if (!r || DOC_EXCLUIDO.test(r) || !r.endsWith(".md")) continue;
    const nombre = String(n.label ?? "").trim();
    if (!docs.has(r)) {
      docs.add(r);
      agregar({ t: "documento", n: r.split("/").pop() ?? r, r, l: 0, g: String(n.community_name ?? "") });
    }
    if (!nombre || nombre.length > 140) continue;
    agregar({ t: "documento", n: nombre, r, l: lineaDe(n.source_location), g: String(n.community_name ?? "") });
  }

  const ordenTipo: Record<TipoEntrada, number> = { pantalla: 0, documento: 1, archivo: 2, pieza: 3 };
  out.sort((a, b) => ordenTipo[a.t] - ordenTipo[b.t] || a.r.localeCompare(b.r) || a.l - b.l);
  return { generado, entradas: out };
}

function plano(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[-_./]+/g, " ");
}

/** Puntaje de una entrada para la búsqueda (0 = no coincide). Pantallas y documentos primero. */
export function puntajeEntrada(e: EntradaMapa, q: string): number {
  const consulta = plano(q).trim();
  if (consulta.length < 2) return 0;
  const palabras = consulta.split(/\s+/).filter((w) => w.length > 1);
  const nombre = plano(e.n);
  const ruta = plano(e.r);
  const pantalla = plano(e.p ?? "");
  let p = 0;
  if (nombre === consulta) p += 12;
  else if (nombre.startsWith(consulta)) p += 8;
  else if (nombre.includes(consulta)) p += 5;
  for (const w of palabras) {
    if (nombre.includes(w)) p += 2;
    else if (pantalla.includes(w) || ruta.includes(w)) p += 1;
    else return 0; // todas las palabras tienen que aparecer
  }
  const bonus: Record<TipoEntrada, number> = { pantalla: 4, documento: 2, archivo: 1, pieza: 0 };
  return p + bonus[e.t];
}

/** Las mejores coincidencias. */
export function buscarEnMapa(entradas: readonly EntradaMapa[], q: string, max = 20): EntradaMapa[] {
  return entradas
    .map((e, i) => ({ e, i, p: puntajeEntrada(e, q) }))
    .filter((x) => x.p > 0)
    .sort((a, b) => b.p - a.p || a.i - b.i)
    .slice(0, Math.max(1, Math.min(50, max)))
    .map((x) => x.e);
}

/** Adónde lleva cada resultado: la pantalla del panel, el visor de la memoria o el archivo en el repositorio. */
export function destinoDeEntrada(e: EntradaMapa): { href: string; externo: boolean; texto: string } {
  if (e.t === "pantalla" && e.p) return { href: e.p, externo: false, texto: "Abrir la pantalla" };
  if (e.r.startsWith("cerebro/") && e.r.endsWith(".md")) {
    const ruta = e.r.slice("cerebro/".length);
    return { href: `/cerebro/archivo?ruta=${encodeURIComponent(ruta)}${e.l ? `#L${e.l}` : ""}`, externo: false, texto: "Leer en el panel" };
  }
  return { href: `${REPO_PUBLICO}/${e.r.split("/").map(encodeURIComponent).join("/")}${e.l ? `#L${e.l}` : ""}`, externo: true, texto: "Ver el archivo" };
}

export const NOMBRE_TIPO_ENTRADA: Record<TipoEntrada, string> = {
  pantalla: "Pantalla",
  archivo: "Archivo",
  pieza: "Pieza de código",
  documento: "Memoria",
};

/** Cifras del índice para la pantalla Mapa. */
export function cifrasDelIndice(entradas: readonly EntradaMapa[]): Record<TipoEntrada, number> {
  const c: Record<TipoEntrada, number> = { pantalla: 0, archivo: 0, pieza: 0, documento: 0 };
  for (const e of entradas) c[e.t]++;
  return c;
}
