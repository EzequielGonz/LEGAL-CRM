/**
 * Freno por Meta 131049 (10/12, urgentes). Módulo puro: sin red ni base, se prueba solo.
 *
 * Desde el 03/12 Meta rechaza entre el 50 y el 90 % de los envíos de campañas frías con el código 131049
 * («not delivered to maintain healthy ecosystem engagement»): es el tope de mensajes de marketing POR PERSONA,
 * no un problema de la cuenta ni del número. Las campañas seguían mandando y quemaban la base.
 *
 * Regla: si en los últimos 40 intentos de una campaña (desde que se reanudó y en las últimas 48 h) al menos
 * la mitad volvió con 131049, la campaña se pausa sola con un motivo claro. Con menos de 20 intentos no se
 * decide (muestra chica). Los destinatarios con 131049 no se dan por perdidos: se pueden volver a poner en
 * cola desde la campaña («Volver a la cola los limitados por Meta»), sin borrar nada.
 */
import { leerErrorGuardado } from "@/lib/envios/explicacion";

export const CODIGO_LIMITE_MARKETING = 131049;
export const FRENO_131049 = { ventana: 40, minimo: 20, fraccion: 0.5, horas: 48 } as const;
export const PREFIJO_FRENO_131049 = "Freno por Meta (131049):";
export const TEXTO_FRENO_131049 =
  "Meta está frenando los mensajes de marketing: más de la mitad no se entregó. Probá en 48 h, con otra base o con menos envíos por día.";

/** ¿El error guardado de un destinatario es el 131049? Acepta el JSON de Meta, el texto o un número. */
export function es131049(error: unknown): boolean {
  if (error == null || error === "") return false;
  if (typeof error === "number") return error === CODIGO_LIMITE_MARKETING;
  if (leerErrorGuardado(error).codigo === CODIGO_LIMITE_MARKETING) return true;
  // Texto armado por el panel («Vuelto a la cola… Antes: […131049…]») o JSON cortado.
  return typeof error === "string" && /\b131049\b/.test(error);
}

export interface IntentoCampana {
  status: string | null;
  error: unknown;
}

/** Estados en los que un intento con 131049 cuenta como «no entregado por Meta». */
const ESTADOS_FALLO = new Set(["fallo", "revisar"]);

/** Un destinatario que Meta limitó y que se puede volver a poner en cola. */
export function esReintentable131049(f: IntentoCampana): boolean {
  return f.status === "fallo" && es131049(f.error);
}

/**
 * Desde cuándo cuentan los intentos: lo más nuevo entre la última reanudación y hace 48 h. Así, reanudar
 * después del freno no vuelve a pausar enseguida por los mismos fallos viejos.
 */
export function desdeFreno131049(reanudadaAt: string | null | undefined, ahora: Date = new Date()): string {
  const limite = ahora.getTime() - FRENO_131049.horas * 3_600_000;
  const r = reanudadaAt ? Date.parse(reanudadaAt) : NaN;
  return new Date(Number.isFinite(r) && r > limite ? r : limite).toISOString();
}

export interface EvaluacionFreno131049 {
  frena: boolean;
  limitados: number;
  total: number;
  motivo: string | null;
}

/**
 * Evalúa los últimos intentos (del más nuevo al más viejo; se toman los primeros 40). Frena si hay al menos
 * 20 intentos y la mitad o más volvió con 131049.
 */
export function evaluarFreno131049(intentos: readonly IntentoCampana[]): EvaluacionFreno131049 {
  const ultimos = intentos.slice(0, FRENO_131049.ventana);
  const total = ultimos.length;
  const limitados = ultimos.filter((i) => ESTADOS_FALLO.has(String(i.status)) && es131049(i.error)).length;
  const frena = total >= FRENO_131049.minimo && limitados / total >= FRENO_131049.fraccion;
  return {
    frena,
    limitados,
    total,
    motivo: frena ? `${PREFIJO_FRENO_131049} ${TEXTO_FRENO_131049} (${limitados} de los últimos ${total} envíos.)` : null,
  };
}

/** ¿Se pueden volver a poner en cola los limitados? Solo con la campaña quieta (si no, salen enseguida). */
export function puedeReintentarLimitados(c: { status: string | null; archived_at: string | null }): { ok: true } | { ok: false; motivo: string } {
  if (c.archived_at) return { ok: false, motivo: "La campaña está archivada: recuperala antes." };
  if (c.status === "en_curso") return { ok: false, motivo: "Pausá la campaña primero: si no, salen enseguida y Meta los vuelve a frenar." };
  return { ok: true };
}

/** Texto que queda en el destinatario al volver a la cola (el detalle de Meta sigue en el historial de estados). */
export function errorAlReintentar131049(anterior: unknown): string {
  const antes = typeof anterior === "string" ? anterior : anterior == null ? "" : JSON.stringify(anterior);
  return `Vuelto a la cola por una persona: Meta lo había limitado (131049). Antes: ${antes}`.slice(0, 1000);
}
