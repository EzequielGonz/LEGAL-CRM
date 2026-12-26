/**
 * El 131049 de Meta: «límite de mensajes de marketing por persona». Meta limita a ESA persona, no a la línea.
 *
 * 19/12 (dueño: «ese freno sacalo. que automaticamente se vuelva a intentar en 4 dias»): el 131049 ya no frena,
 * no pausa ni baja el cupo de nada (antes había un freno por campaña y una alarma de línea). Se cuenta como
 * dato y esas personas vuelven solas a la cola a los 4 días (`reintento-131049.ts`). Lo único que frena solo
 * una campaña es la calidad roja de la línea en Meta.
 */
import { leerErrorGuardado } from "@/lib/envios/explicacion";

export const CODIGO_LIMITE_MARKETING = 131049;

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

/** Un destinatario que Meta limitó y que se puede volver a poner en cola. */
export function esReintentable131049(f: IntentoCampana): boolean {
  return f.status === "fallo" && es131049(f.error);
}

/**
 * ¿Se pueden volver a poner en cola los limitados A MANO (botón de la campaña)? Solo con la campaña quieta (si
 * no, salen enseguida). Lo automático a los 4 días va por `reintento-131049.ts`.
 */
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
