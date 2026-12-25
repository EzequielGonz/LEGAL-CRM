/**
 * Acciones que salen afuera y terminan sin saberse si salieron (25/12, plan página 19). Puro.
 *
 * Si el envío, el lanzamiento o la publicación se corta por tiempo o por red, el otro lado pudo haberlo hecho igual.
 * Eso no es «falló»: queda «a conciliar», no se repite solo y se le pide a la persona que lo mire antes.
 */
import { esPropuestaSensible } from "@/lib/jarvis/seguridad";

const SIN_RESPUESTA = /timeout|timed? ?out|tiempo agotado|aborted|AbortError|TimeoutError|ECONNRESET|ETIMEDOUT|EPIPE|fetch failed|socket hang up|network|terminated|El panel respondió 5\d\d/i;

export const AVISO_CONCILIAR = "Se cortó antes de saber si salió. Miralo en la pantalla antes de pedirlo de nuevo: no lo repito solo.";

/** ¿Se cortó sin respuesta (tiempo o red)? Ahí no se sabe si del otro lado se hizo. Pura. */
export function cortoSinRespuesta(err: unknown): boolean {
  const e = err as { name?: unknown; message?: unknown; code?: unknown } | null;
  return SIN_RESPUESTA.test(`${e?.name ?? ""} ${e?.message ?? err ?? ""} ${e?.code ?? ""}`);
}

/** ¿Quedó en duda una acción que sale afuera? Un rechazo claro («No se mandó: …») no es duda. Pura. */
export function quedoIncierta(a: { tipo: string; payload?: unknown }, err: unknown): boolean {
  if (!esPropuestaSensible({ tipo: a.tipo, detalle: a.payload })) return false;
  return cortoSinRespuesta(err);
}
