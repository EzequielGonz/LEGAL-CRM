/**
 * Ventana de 24 horas de WhatsApp (4/12 · auditoría). Por la línea oficial, el texto libre solo se entrega
 * dentro de las 24 h del último mensaje de la persona; después hace falta una plantilla aprobada. El chat
 * no avisaba nada: se escribía igual y el mensaje fallaba. Pura.
 */
export const VENTANA_HORAS = 24;

export interface EstadoVentana {
  /** true = pasaron más de 24 h del último mensaje de la persona (o nunca escribió). */
  cerrada: boolean;
  /** Horas desde el último mensaje de la persona; null si nunca escribió. */
  horas: number | null;
  aviso: string | null;
}

export function estadoDeVentana(mensajes: { direction: string; created_at: string }[], ahora: Date = new Date()): EstadoVentana {
  let ultimo: number | null = null;
  for (const m of mensajes) {
    if (m.direction !== "entrante") continue;
    const t = Date.parse(m.created_at);
    if (Number.isFinite(t) && (ultimo === null || t > ultimo)) ultimo = t;
  }
  if (ultimo === null) {
    return { cerrada: true, horas: null, aviso: "Esta persona todavía no escribió. Por la línea oficial de WhatsApp, el primer mensaje tiene que ser una plantilla aprobada: un texto libre puede no llegar." };
  }
  const horas = Math.max(0, (ahora.getTime() - ultimo) / 3_600_000);
  if (horas <= VENTANA_HORAS) return { cerrada: false, horas, aviso: null };
  const dias = Math.floor(horas / 24);
  const hace = dias >= 2 ? `hace ${dias} días` : "hace más de 24 horas";
  return { cerrada: true, horas, aviso: `Su último mensaje fue ${hace}. Por la línea oficial de WhatsApp, un texto libre ya no llega: hace falta reabrir con una plantilla aprobada. Si escribís igual, mirá si queda como «fallido».` };
}
