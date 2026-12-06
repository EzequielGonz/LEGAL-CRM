/**
 * Falta de crédito del proveedor de IA (5/12, auditoría).
 *
 * Gemini con saldo prepago agotado contesta 402 «Your prepayment credits are
 * depleted». No es un error pasajero: hasta que alguien recarga el saldo, la
 * IA no responde. Por eso el panel lo dice con todas las letras en vez de
 * «probá de nuevo». Funciones puras.
 */

/** ¿El error dice que el proveedor de IA se quedó sin crédito prepago? */
export function esFaltaDeCreditoIA(error: unknown): boolean {
  const t = (typeof error === "string" ? error : String((error as any)?.message ?? error ?? "")).toLowerCase();
  if (!t) return false;
  if (t.includes("prepayment credits") || t.includes("credits are depleted")) return true;
  return /\b402\b/.test(t) && /(credit|prepay|billing|payment)/.test(t);
}

/** Qué pasa y qué hay que hacer, en una frase para cualquier pantalla. */
export const AVISO_SIN_CREDITO_IA =
  "Se terminó el crédito prepago de Gemini: hasta que se recargue en AI Studio la IA no puede contestar.";
