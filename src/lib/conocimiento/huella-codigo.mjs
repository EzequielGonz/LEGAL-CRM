/**
 * Huella del código que lee el mapa (25/12, etapa 2 del plan, CER-3).
 *
 * El mapa se compara con el código por su contenido, no por el número de versión: guardar el propio mapa, o
 * cambiar un documento, crea otra versión sin que el código haya cambiado. Entran los .ts, .tsx y .sql de `src` y
 * `supabase`, con los renglones terminados igual en Windows y en Linux.
 *
 * Es .mjs para que la usen igual la configuración del panel, el generador del índice y las pruebas.
 */
import { createHash } from "node:crypto";
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const CARPETAS = ["src", "supabase"];
const UTIL = /\.(?:ts|tsx|sql)$/;
export const RUTA_GRAFO = "cerebro/mapa-codigo/graph.json";
export const RUTA_SELLO = "cerebro/mapa-codigo/sello.json";

const sha = (/** @type {string} */ t) => createHash("sha256").update(t).digest("hex");
const normal = (/** @type {string} */ t) => t.replace(/\r\n/g, "\n");

/** Huella de una lista de archivos: cambia si cambia un contenido, un nombre o la cantidad. Pura.
 * @param {readonly { ruta: string, texto: string }[]} archivos */
export function huellaDeArchivos(archivos) {
  const renglones = archivos.map((a) => `${a.ruta.replace(/\\/g, "/")} ${sha(normal(a.texto))}`).sort();
  return sha(renglones.join("\n"));
}

/** Rutas de los archivos que cuentan, relativas a la raíz y con «/».
 * @param {string} raiz @returns {string[]} */
export function archivosDelCodigo(raiz) {
  /** @type {string[]} */
  const out = [];
  const recorrer = (/** @type {string} */ dir) => {
    for (const e of readdirSync(join(raiz, dir), { withFileTypes: true })) {
      const ruta = `${dir}/${e.name}`;
      if (e.isDirectory()) recorrer(ruta);
      else if (UTIL.test(e.name)) out.push(ruta);
    }
  };
  for (const c of CARPETAS) if (existsSync(join(raiz, c))) recorrer(c);
  return out.sort();
}

/** Huella del código que hay en el disco, o null si no se puede leer (en el servidor publicado no viaja).
 * @param {string} raiz @returns {string | null} */
export function huellaDelCodigo(raiz) {
  try {
    const rutas = archivosDelCodigo(raiz);
    if (!rutas.some((r) => r.startsWith("src/"))) return null;
    return huellaDeArchivos(rutas.map((ruta) => ({ ruta, texto: readFileSync(join(raiz, ruta), "utf8") })));
  } catch {
    return null;
  }
}

/** Cuánto del código no figura en el mapa. Pura.
 * @param {readonly string[]} rutas @param {readonly { source_file?: unknown }[]} nodos */
export function faltanEnElMapa(rutas, nodos) {
  const vistos = new Set(nodos.map((n) => String(n.source_file ?? "").replace(/\\/g, "/")));
  return rutas.filter((r) => /^src\/.*\.tsx?$/.test(r) && !vistos.has(r));
}

/** Tope de archivos sin indexar para aceptar que el mapa es de este código. */
export const MAX_FALTANTES = 0.05;

/** Lo que deja Graphify en la carpeta donde corre, y lo que se guarda en el repositorio. */
const SALIDA = "graphify-out";
const ARCHIVOS_DEL_MAPA = ["GRAPH_REPORT.md", "graph.json", "graph.html"];

/**
 * Regenera el mapa y deja escrito con qué código se hizo, en un solo paso. Trabaja sobre una copia: la huella es la
 * de los mismos archivos que leyó el generador, aunque mientras tanto alguien siga editando. No hay forma de sellar
 * un mapa que ya estaba: eso haría pasar uno viejo por nuevo. Si algo falla, el mapa y el sello anteriores quedan
 * como estaban.
 * @param {string} raiz
 * @param {string | null} commit
 * @param {(carpeta: string) => void} generar corre Graphify adentro de la carpeta; lanza si falla
 * @returns {{ ok: true, huella: string } | { ok: false, error: string }}
 */
export function regenerarYSellar(raiz, commit, generar) {
  const copia = mkdtempSync(join(tmpdir(), "mapa-codigo-"));
  try {
    for (const c of CARPETAS) if (existsSync(join(raiz, c))) cpSync(join(raiz, c), join(copia, c), { recursive: true });
    const huella = huellaDelCodigo(copia);
    if (!huella) return { ok: false, error: "No se pudo leer el código." };
    try {
      generar(copia);
    } catch (e) {
      return { ok: false, error: `Graphify no terminó: ${e instanceof Error ? e.message : e}` };
    }
    const nuevo = join(copia, SALIDA, "graph.json");
    if (!existsSync(nuevo)) return { ok: false, error: "Graphify no dejó un mapa nuevo. No se selló nada." };
    if (huellaDelCodigo(copia) !== huella) return { ok: false, error: "El código cambió mientras se armaba el mapa. Volvé a correrlo." };
    const grafo = readFileSync(nuevo, "utf8");
    const rutas = archivosDelCodigo(copia);
    const deSrc = rutas.filter((r) => /^src\/.*\.tsx?$/.test(r)).length;
    const faltan = faltanEnElMapa(rutas, JSON.parse(grafo).nodes ?? []).length;
    if (!deSrc || faltan / deSrc > MAX_FALTANTES) return { ok: false, error: `Al mapa nuevo le faltan ${faltan} de ${deSrc} archivos. No se selló nada.` };
    const destino = dirname(join(raiz, RUTA_GRAFO));
    mkdirSync(destino, { recursive: true });
    for (const a of ARCHIVOS_DEL_MAPA) if (existsSync(join(copia, SALIDA, a))) copyFileSync(join(copia, SALIDA, a), join(destino, a));
    writeFileSync(join(raiz, RUTA_SELLO), `${JSON.stringify({ huella, commit, grafo: sha(normal(grafo)) })}\n`);
    return { ok: true, huella };
  } finally {
    rmSync(copia, { recursive: true, force: true });
  }
}

/** El sello, solo si es de este mapa: si el mapa cambió después, no vale.
 * @param {string} raiz @returns {{ huella: string, commit: string | null } | null} */
export function leerSello(raiz) {
  try {
    const s = JSON.parse(readFileSync(join(raiz, RUTA_SELLO), "utf8"));
    if (typeof s.huella !== "string" || s.grafo !== sha(normal(readFileSync(join(raiz, RUTA_GRAFO), "utf8")))) return null;
    return { huella: s.huella, commit: typeof s.commit === "string" ? s.commit : null };
  } catch {
    return null;
  }
}
