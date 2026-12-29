/**
 * Estados de entrega en el Inbox (función pura, se prueba sola). El polling
 * trae el estado actual de los mensajes salientes recientes y se aplica a
 * los que ya están en pantalla, además de agregar los mensajes nuevos.
 */
export interface DeliveryUpdate {
  id: string;
  delivery_status: string | null;
  delivery_status_at: string | null;
  /** Errores que informó Meta si no se entregó (23/10: se explican en el chat). */
  delivery_error?: unknown;
}

export function mergeDeliveryUpdates<T extends { id: string; delivery_status?: string | null; delivery_status_at?: string | null }>(
  prev: T[],
  updates: DeliveryUpdate[]
): { list: T[]; changed: boolean } {
  if (!updates.length) return { list: prev, changed: false };
  const byId = new Map(updates.map((u) => [u.id, u]));
  let changed = false;
  const list = prev.map((m) => {
    const u = byId.get(m.id);
    if (u && (u.delivery_status ?? null) !== (m.delivery_status ?? null)) {
      changed = true;
      return { ...m, delivery_status: u.delivery_status, delivery_status_at: u.delivery_status_at, ...(u.delivery_error !== undefined ? { delivery_error: u.delivery_error } : {}) };
    }
    return m;
  });
  return { list: changed ? list : prev, changed };
}

/**
 * Cuánto para atrás del último mensaje se vuelve a pedir (26/12). Lo que mandamos se guarda con la hora de antes de
 * llamar a WhatsApp: si la persona escribe mientras sale, el nuestro llega después con una hora anterior.
 */
export const SOLAPE_SONDEO_MS = 2 * 60_000;

/** Une lo que ya se ve con lo que trajo el polling: estados actualizados y los mensajes que faltan, cada uno en su hora. */
export function mergePoll<T extends { id: string; created_at?: string; delivery_status?: string | null; delivery_status_at?: string | null }>(
  prev: T[],
  nuevos: T[],
  updates: DeliveryUpdate[]
): T[] {
  const { list } = mergeDeliveryUpdates(prev, updates);
  const known = new Set(list.map((m) => m.id));
  const extra = nuevos.filter((m) => !known.has(m.id));
  if (!extra.length) return list;
  const hora = (m: T) => Date.parse(m.created_at ?? "") || 0;
  const todos = [...list, ...extra];
  // `sort` respeta el orden de los que tienen la misma hora.
  return extra.some((m) => hora(m) < hora(list[list.length - 1] ?? m)) ? todos.sort((a, b) => hora(a) - hora(b)) : todos;
}

/** Texto de un audio que se pasó a texto después de que el mensaje ya estaba en pantalla (13/11). */
export interface AudioUpdate {
  id: string;
  audio_texto?: string | null;
  audio_texto_estado?: string | null;
  audio_texto_detalle?: string | null;
}

export function mergeAudios<T extends { id: string; audio_texto?: string | null; audio_texto_estado?: string | null; audio_texto_detalle?: string | null }>(
  prev: T[],
  audios: AudioUpdate[]
): T[] {
  if (!audios.length) return prev;
  const byId = new Map(audios.map((a) => [a.id, a]));
  let changed = false;
  const list = prev.map((m) => {
    const a = byId.get(m.id);
    if (!a) return m;
    if ((a.audio_texto ?? null) === (m.audio_texto ?? null) && (a.audio_texto_estado ?? null) === (m.audio_texto_estado ?? null)) return m;
    changed = true;
    return { ...m, audio_texto: a.audio_texto ?? null, audio_texto_estado: a.audio_texto_estado ?? null, audio_texto_detalle: a.audio_texto_detalle ?? null };
  });
  return changed ? list : prev;
}
