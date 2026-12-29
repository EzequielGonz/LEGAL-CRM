/**
 * En qué entorno corre el panel y si desde acá pueden salir cosas de verdad (25/12, etapa 0B). Pura.
 *
 *  - Producción (VERCEL_ENV = production): todo sale como siempre. La marca de ensayo no la frena nunca.
 *  - Sin VERCEL_ENV (pruebas y desarrollo): también como siempre, salvo con la marca de ensayo.
 *  - Preview (VERCEL_ENV = preview) o ensayo (CRM_ENSAYO): los envíos reales quedan apagados.
 *
 * Es la segunda barrera: no reemplaza darle a la preview su propia base y sus propias claves. Tampoco es un
 * panel de solo lectura: se puede navegar y probar; lo que no pasa es que algo le llegue a alguien de verdad.
 */

export type EnvEntorno = Record<string, string | undefined>;
export type Entorno = "produccion" | "preview" | "laboratorio" | "desarrollo";

/** Marca explícita de ensayo. Cualquier valor la prende, menos vacío, 0, false o no. */
export const VARIABLE_ENSAYO = "CRM_ENSAYO";
/** Permiso para que la preview o el ensayo manden de verdad. Apagado por defecto: solo vale el texto exacto «true». */
export const VARIABLE_PERMISO = "PREVIEW_SALIDAS_REALES";

const APAGADO = new Set(["", "0", "false", "no"]);
const limpio = (v: string | undefined) => (v ?? "").trim().toLowerCase();

export function detectarEntorno(env: EnvEntorno = process.env): Entorno {
  const vercel = limpio(env.VERCEL_ENV);
  if (vercel === "production") return "produccion";
  if (vercel === "preview") return "preview";
  if (!APAGADO.has(limpio(env[VARIABLE_ENSAYO]))) return "laboratorio";
  return "desarrollo";
}

/** ¿Este entorno tiene los envíos apagados? Solo mira las variables que recibe. */
function envApagaSalidas(env: EnvEntorno): boolean {
  const e = detectarEntorno(env);
  return (e === "preview" || e === "laboratorio") && (env[VARIABLE_PERMISO] ?? "").trim() !== "true";
}

/**
 * El entorno que frena la salida, o null si se puede salir. Mira siempre el del servidor además del recibido:
 * si una función llega con una copia parcial de las variables, el candado no se pierde.
 */
export function entornoQueFrena(env: EnvEntorno = process.env): "preview" | "laboratorio" | null {
  for (const e of env === process.env ? [env] : [process.env, env]) {
    if (envApagaSalidas(e)) return detectarEntorno(e) as "preview" | "laboratorio";
  }
  return null;
}

export interface MarcaEntorno {
  entorno: "preview" | "laboratorio";
  /** Los envíos salen de verdad (se dio el permiso a propósito). */
  salidasReales: boolean;
  texto: string;
}

/** Qué dice la franja de arriba. null en producción y en desarrollo sin marca: ahí todo sigue como siempre. */
export function marcaDeEntorno(env: EnvEntorno = process.env): MarcaEntorno | null {
  const entorno = detectarEntorno(env);
  if (entorno !== "preview" && entorno !== "laboratorio") return null;
  const salidasReales = !envApagaSalidas(env);
  const nombre = entorno === "preview" ? "Preview" : "Ensayo";
  return { entorno, salidasReales, texto: salidasReales ? `${nombre} · ojo: los envíos salen de verdad` : `${nombre} · los envíos no salen` };
}
