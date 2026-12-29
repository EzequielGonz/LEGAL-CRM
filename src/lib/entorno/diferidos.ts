/**
 * Guardia de los efectos diferidos (25/12, AIS-3). La preview comparte la base con producción: una campaña lanzada,
 * una publicación programada o un interruptor prendido desde acá lo ejecuta después la tarea programada de
 * producción, donde el candado de salidas no aplica. Por eso se frena al guardar, no al enviar.
 *
 * Con una base propia no hace falta: el laboratorio usa una local y, el día que la preview tenga la suya, se avisa
 * con PREVIEW_BASE_PROPIA=true y ahí se puede probar el circuito entero sin que nada salga.
 *
 * Uso en una ruta, después de `requireSession` y antes de escribir:
 *   const freno = respuestaDiferidoFrenado("lanzar la campaña");
 *   if (freno) return freno;
 */
import { entornoQueFrena, type EnvEntorno } from "@/lib/entorno/entorno";

export const CODIGO_DIFERIDO = "entorno_de_prueba";
/** La base de este entorno no es la de producción. Solo vale el texto exacto «true». */
export const VARIABLE_BASE_PROPIA = "PREVIEW_BASE_PROPIA";

/** ¿Lo que se guarda acá queda acá? Base en la misma máquina, o declarada como propia. Pura. */
export function tieneBasePropia(env: EnvEntorno = process.env): boolean {
  if ((env[VARIABLE_BASE_PROPIA] ?? "").trim() === "true") return true;
  try {
    return ["127.0.0.1", "localhost", "[::1]"].includes(new URL(env.NEXT_PUBLIC_SUPABASE_URL ?? "").hostname);
  } catch {
    return false;
  }
}

/** Motivo para no dejar guardado algo que producción haría después, o null si se puede. */
export function motivoDiferidoFrenado(accion: string, env: EnvEntorno = process.env): string | null {
  const entorno = entornoQueFrena(env);
  if (!entorno || tieneBasePropia(env)) return null;
  console.warn(`[entorno] No se guardó (${entorno}): ${accion}`);
  return `No se hizo: estás en ${entorno === "preview" ? "la preview" : "el laboratorio"}. Desde acá no se puede ${accion}: comparte los datos con el panel real y saldría de verdad.`;
}

/** Lo mismo para una ruta: la respuesta lista (409) o null para seguir. */
export function respuestaDiferidoFrenado(accion: string, env: EnvEntorno = process.env): Response | null {
  const error = motivoDiferidoFrenado(accion, env);
  return error ? Response.json({ error, code: CODIGO_DIFERIDO, simulado: true }, { status: 409 }) : null;
}
