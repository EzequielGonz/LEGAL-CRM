/**
 * Herramientas del agente programador (11/12, ORDENES 20). Pura.
 *
 * Definiciones para la API de Claude (con `eager_input_streaming`: el contenido
 * de un archivo llega mientras se genera) y validación de cada entrada antes de
 * ejecutarla, porque con esa opción la entrada puede llegar incompleta. No hay
 * herramienta para borrar archivos, ni para la base, ni para Vercel, ni para
 * secretos: eso lo hacen los dueños.
 */
import { validarCarpetaRepo, validarRutaRepo, pareceSecreto } from "./rutas";

export const MAX_CONTENIDO_ARCHIVO = 400_000;
export const MAX_CARACTERES_LECTURA = 60_000;
export const MAX_TEXTO_BUSQUEDA = 200;
export const MAX_MENSAJE_COMMIT = 200;

export type NombreHerramienta = "listar_archivos" | "buscar_archivos" | "leer_archivo" | "buscar_texto" | "escribir_archivo" | "reemplazar_texto" | "ver_cambios" | "estado_verificacion";

export const NOMBRES_HERRAMIENTAS: readonly NombreHerramienta[] = ["listar_archivos", "buscar_archivos", "leer_archivo", "buscar_texto", "escribir_archivo", "reemplazar_texto", "ver_cambios", "estado_verificacion"];

/** Las que cambian la rama (para avisar al panel «Cambios» que se actualice). */
export const HERRAMIENTAS_QUE_ESCRIBEN: readonly NombreHerramienta[] = ["escribir_archivo", "reemplazar_texto"];

const texto = (description: string, extra: Record<string, unknown> = {}) => ({ type: "string", description, ...extra });
const entero = (description: string) => ({ type: "integer", description, minimum: 1 });

/** Definiciones para `tools` de la API (orden fijo: así el caché del prompt se reusa). */
export function definicionesHerramientas() {
  const d = (name: NombreHerramienta, description: string, properties: Record<string, unknown>, required: string[] = []) => ({
    name,
    description,
    input_schema: { type: "object", properties, required, additionalProperties: false },
    eager_input_streaming: true,
  });
  return [
    d("listar_archivos", "Lista archivos y carpetas del repo en la rama de esta sesión. Sin carpeta, la raíz. Devuelve hasta 400 entradas.", {
      carpeta: texto("Carpeta relativa a la raíz del repo, p. ej. «src/lib». Vacía para la raíz."),
      recursivo: { type: "boolean", description: "true para incluir subcarpetas (cuidado en carpetas grandes)." },
    }),
    d("buscar_archivos", "Busca archivos por nombre o parte de la ruta en la rama de esta sesión (sin distinguir mayúsculas).", { patron: texto("Parte del nombre o de la ruta, p. ej. «claude-code» o «.test.ts».") }, ["patron"]),
    d("leer_archivo", "Lee un archivo de la rama de esta sesión, con números de línea. Para archivos largos pedí un rango.", {
      ruta: texto("Ruta relativa a la raíz del repo."),
      desde_linea: entero("Primera línea a leer (desde 1)."),
      hasta_linea: entero("Última línea a leer."),
    }, ["ruta"]),
    d("buscar_texto", "Busca un texto en el contenido del repo. Usa el buscador de GitHub sobre main (puede tardar en indexar) y además revisa los archivos que esta sesión ya cambió.", {
      texto: texto("Texto o identificador a buscar (palabras sueltas, sin expresiones regulares)."),
      carpeta: texto("Opcional: limitar a una carpeta."),
    }, ["texto"]),
    d("escribir_archivo", "Crea un archivo o lo reemplaza entero en la rama de esta sesión (un commit). Para cambios chicos preferí reemplazar_texto.", {
      ruta: texto("Ruta relativa a la raíz del repo."),
      contenido: texto("Contenido completo del archivo."),
      mensaje: texto("Mensaje del commit, corto y en español."),
    }, ["ruta", "contenido"]),
    d("reemplazar_texto", "Reemplaza un fragmento exacto de un archivo en la rama de esta sesión (un commit). El fragmento tiene que aparecer una sola vez: incluí líneas de alrededor si hace falta.", {
      ruta: texto("Ruta relativa a la raíz del repo."),
      buscar: texto("Fragmento exacto actual (con sus espacios y saltos de línea)."),
      reemplazo: texto("Texto nuevo que va en su lugar."),
      mensaje: texto("Mensaje del commit, corto y en español."),
    }, ["ruta", "buscar", "reemplazo"]),
    d("ver_cambios", "Muestra qué archivos cambió esta sesión respecto de main, con líneas sumadas y restadas.", {}),
    d("estado_verificacion", "Estado de las verificaciones automáticas del último commit de la rama (compilación de la vista previa de Vercel y pruebas de GitHub, si las hay).", {}),
  ];
}

export type EntradaHerramienta =
  | { nombre: "listar_archivos"; carpeta: string; recursivo: boolean }
  | { nombre: "buscar_archivos"; patron: string }
  | { nombre: "leer_archivo"; ruta: string; desde: number | null; hasta: number | null }
  | { nombre: "buscar_texto"; texto: string; carpeta: string }
  | { nombre: "escribir_archivo"; ruta: string; contenido: string; mensaje: string }
  | { nombre: "reemplazar_texto"; ruta: string; buscar: string; reemplazo: string; mensaje: string }
  | { nombre: "ver_cambios" }
  | { nombre: "estado_verificacion" };

export type EntradaValidada = { ok: true; entrada: EntradaHerramienta } | { ok: false; error: string };

const lineaOpcional = (v: unknown): number | null | false => {
  if (v === undefined || v === null) return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 ? n : false;
};

function mensajeCommit(v: unknown, porDefecto: string): string {
  const m = typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "";
  return (m || porDefecto).slice(0, MAX_MENSAJE_COMMIT);
}

/** Valida la entrada de una herramienta (puede llegar incompleta con el streaming anticipado). */
export function validarEntradaHerramienta(nombre: unknown, crudo: unknown): EntradaValidada {
  if (typeof nombre !== "string" || !(NOMBRES_HERRAMIENTAS as readonly string[]).includes(nombre)) return { ok: false, error: `No existe la herramienta «${String(nombre)}».` };
  if (crudo === null || typeof crudo !== "object" || Array.isArray(crudo)) return { ok: false, error: "La entrada de la herramienta no es un objeto JSON válido." };
  const x = crudo as Record<string, unknown>;
  switch (nombre as NombreHerramienta) {
    case "listar_archivos": {
      const c = validarCarpetaRepo(x.carpeta);
      if (!c.ok) return c;
      return { ok: true, entrada: { nombre: "listar_archivos", carpeta: c.ruta, recursivo: x.recursivo === true } };
    }
    case "buscar_archivos": {
      const p = typeof x.patron === "string" ? x.patron.trim() : "";
      if (!p || p.length > MAX_TEXTO_BUSQUEDA) return { ok: false, error: "Falta el patrón (hasta 200 caracteres)." };
      return { ok: true, entrada: { nombre: "buscar_archivos", patron: p } };
    }
    case "leer_archivo": {
      const r = validarRutaRepo(x.ruta, "lectura");
      if (!r.ok) return r;
      const desde = lineaOpcional(x.desde_linea);
      const hasta = lineaOpcional(x.hasta_linea);
      if (desde === false || hasta === false) return { ok: false, error: "Los números de línea tienen que ser enteros desde 1." };
      if (desde !== null && hasta !== null && hasta < desde) return { ok: false, error: "hasta_linea no puede ser menor que desde_linea." };
      return { ok: true, entrada: { nombre: "leer_archivo", ruta: r.ruta, desde, hasta } };
    }
    case "buscar_texto": {
      const t = typeof x.texto === "string" ? x.texto.trim() : "";
      if (!t || t.length > MAX_TEXTO_BUSQUEDA) return { ok: false, error: "Falta el texto a buscar (hasta 200 caracteres)." };
      const c = validarCarpetaRepo(x.carpeta);
      if (!c.ok) return c;
      return { ok: true, entrada: { nombre: "buscar_texto", texto: t, carpeta: c.ruta } };
    }
    case "escribir_archivo": {
      const r = validarRutaRepo(x.ruta, "escritura");
      if (!r.ok) return r;
      if (typeof x.contenido !== "string") return { ok: false, error: "Falta el contenido del archivo (la entrada pudo llegar cortada)." };
      if (x.contenido.length > MAX_CONTENIDO_ARCHIVO) return { ok: false, error: "El archivo es demasiado grande para escribirlo desde el panel." };
      if (pareceSecreto(x.contenido)) return { ok: false, error: "El contenido parece tener una clave: no la escribo en el repo. Las claves van en las variables de Vercel y las cargan los dueños." };
      return { ok: true, entrada: { nombre: "escribir_archivo", ruta: r.ruta, contenido: x.contenido, mensaje: mensajeCommit(x.mensaje, `Panel: actualizar ${r.ruta}`) } };
    }
    case "reemplazar_texto": {
      const r = validarRutaRepo(x.ruta, "escritura");
      if (!r.ok) return r;
      if (typeof x.buscar !== "string" || x.buscar.length === 0) return { ok: false, error: "Falta el fragmento a buscar." };
      if (typeof x.reemplazo !== "string") return { ok: false, error: "Falta el texto de reemplazo (la entrada pudo llegar cortada)." };
      if (x.reemplazo.length > MAX_CONTENIDO_ARCHIVO || x.buscar.length > MAX_CONTENIDO_ARCHIVO) return { ok: false, error: "El fragmento es demasiado grande." };
      if (pareceSecreto(x.reemplazo)) return { ok: false, error: "El reemplazo parece tener una clave: no la escribo en el repo. Las claves las cargan los dueños en Vercel." };
      return { ok: true, entrada: { nombre: "reemplazar_texto", ruta: r.ruta, buscar: x.buscar, reemplazo: x.reemplazo, mensaje: mensajeCommit(x.mensaje, `Panel: editar ${r.ruta}`) } };
    }
    case "ver_cambios":
      return { ok: true, entrada: { nombre: "ver_cambios" } };
    case "estado_verificacion":
      return { ok: true, entrada: { nombre: "estado_verificacion" } };
  }
}

export type Reemplazo = { ok: true; contenido: string } | { ok: false; error: string };

/** Reemplaza `buscar` por `reemplazo` solo si aparece exactamente una vez. */
export function aplicarReemplazo(contenido: string, buscar: string, reemplazo: string): Reemplazo {
  if (!buscar) return { ok: false, error: "El fragmento a buscar está vacío." };
  const primera = contenido.indexOf(buscar);
  if (primera === -1) return { ok: false, error: "No encontré ese fragmento exacto en el archivo. Leelo de nuevo y copiá el texto tal cual (espacios y saltos de línea incluidos)." };
  const segunda = contenido.indexOf(buscar, primera + 1);
  if (segunda !== -1) {
    let veces = 0;
    for (let k = contenido.indexOf(buscar); k !== -1; k = contenido.indexOf(buscar, k + buscar.length)) veces++;
    return { ok: false, error: `Ese fragmento aparece ${veces} veces. Sumá líneas de alrededor para que sea único.` };
  }
  return { ok: true, contenido: contenido.slice(0, primera) + reemplazo + contenido.slice(primera + buscar.length) };
}

/** Texto con números de línea, recortado al rango pedido y al máximo de caracteres. */
export function numerarLineas(contenido: string, desde: number | null, hasta: number | null, maxCaracteres = MAX_CARACTERES_LECTURA): { texto: string; total: number; mostradas: [number, number]; recortado: boolean } {
  const lineas = contenido.split("\n");
  if (lineas.length > 1 && lineas[lineas.length - 1] === "") lineas.pop();
  const total = lineas.length;
  const ini = Math.min(Math.max(1, desde ?? 1), Math.max(1, total));
  const fin = Math.min(total, hasta ?? total);
  const ancho = String(fin).length;
  const partes: string[] = [];
  let largo = 0;
  let ultima = ini - 1;
  let recortado = false;
  for (let n = ini; n <= fin; n++) {
    const fila = `${String(n).padStart(ancho, " ")}\t${lineas[n - 1]}`;
    if (largo + fila.length + 1 > maxCaracteres && partes.length > 0) {
      recortado = true;
      break;
    }
    partes.push(fila);
    largo += fila.length + 1;
    ultima = n;
  }
  return { texto: partes.join("\n"), total, mostradas: [ini, ultima], recortado };
}

/** Resumen de una llamada de herramienta para el historial y la pantalla (sin contenido de archivos). */
export function resumenHerramienta(e: EntradaHerramienta): string {
  switch (e.nombre) {
    case "listar_archivos":
      return `Listar ${e.carpeta || "la raíz"}${e.recursivo ? " (con subcarpetas)" : ""}`;
    case "buscar_archivos":
      return `Buscar archivos «${e.patron}»`;
    case "leer_archivo":
      return `Leer ${e.ruta}${e.desde || e.hasta ? ` (líneas ${e.desde ?? 1}–${e.hasta ?? "fin"})` : ""}`;
    case "buscar_texto":
      return `Buscar «${e.texto}»${e.carpeta ? ` en ${e.carpeta}` : ""}`;
    case "escribir_archivo":
      return `Escribir ${e.ruta}`;
    case "reemplazar_texto":
      return `Editar ${e.ruta}`;
    case "ver_cambios":
      return "Ver cambios de la sesión";
    case "estado_verificacion":
      return "Ver verificaciones";
  }
}
