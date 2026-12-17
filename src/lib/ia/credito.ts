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

/**
 * 10/12 (urgentes): Gemini responde 402 desde el 05/12. Además de la detección por texto, un error con
 * `status` 402 (el que arma el SDK de Google) también es falta de crédito: 402 es «hay que pagar», nunca
 * un límite pasajero.
 */
export function esFaltaDeCreditoGemini(error: unknown): boolean {
  const e: any = error;
  const status = Number(e?.status ?? e?.code ?? e?.response?.status ?? e?.error?.code);
  if (status === 402) return true;
  return esFaltaDeCreditoIA(error);
}

/** El aviso que se ve en Hoy y en Salud mientras dura (texto pedido por el dueño, 10/12). */
export const AVISO_GEMINI_SIN_CREDITO =
  "Gemini se quedó sin crédito prepago: los bots no contestan y los chats pasan a una persona. Cargá crédito en Google AI Studio.";

/** Mientras dure, lo automático (tanda de la Oficina, Jarvis, rescate de campañas) no vuelve a llamar a Gemini. */
export const MINUTOS_FRENO_SIN_CREDITO = 15;
/** Un 402 sin una respuesta buena después se sigue avisando hasta 24 h (si sigue sin crédito, el bot lo vuelve a marcar). */
export const HORAS_AVISO_SIN_CREDITO = 24;

export interface MarcaCredito {
  /** Último 402 de crédito agotado (ISO) o null. */
  sin_credito_at: string | null;
  /** Última respuesta buena de Gemini después de un 402 (ISO) o null. */
  ok_at: string | null;
}

/** Lee la marca guardada; tolera lo que venga roto. Pura. */
export function leerMarcaCredito(v: unknown): MarcaCredito {
  const o = v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  const fecha = (x: unknown) => (typeof x === "string" && Number.isFinite(Date.parse(x)) ? x : null);
  return { sin_credito_at: fecha(o.sin_credito_at), ok_at: fecha(o.ok_at) };
}

/**
 * Qué hacer con la marca: `frenar` (no llamar a Gemini desde lo automático) dura 15 minutos desde el último
 * 402; `avisar` (cartel en Hoy y Salud) dura hasta que Gemini vuelva a contestar bien, con un tope de 24 h.
 * Pura.
 */
export function estadoCredito(m: MarcaCredito, ahora: Date = new Date()): { frenar: boolean; avisar: boolean } {
  const sin = m.sin_credito_at ? Date.parse(m.sin_credito_at) : NaN;
  if (!Number.isFinite(sin)) return { frenar: false, avisar: false };
  const ok = m.ok_at ? Date.parse(m.ok_at) : NaN;
  if (Number.isFinite(ok) && ok >= sin) return { frenar: false, avisar: false };
  // Un reloj apenas adelantado en otra instancia no apaga el freno.
  const edad = Math.max(0, ahora.getTime() - sin);
  return { frenar: edad < MINUTOS_FRENO_SIN_CREDITO * 60_000, avisar: edad < HORAS_AVISO_SIN_CREDITO * 3_600_000 };
}
