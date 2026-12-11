/**
 * Ventana de 24 horas de WhatsApp (4/12 · auditoría). Por la línea oficial, el texto libre solo se entrega
 * dentro de las 24 h del último mensaje de la persona; después hace falta una plantilla aprobada. El chat
 * no avisaba nada: se escribía igual y el mensaje fallaba. Pura.
 */
import { decidirLineaArchivada } from "@/lib/juridico/linea-unica";

export const VENTANA_HORAS = 24;

/** 06/12: aviso cuando la persona escribió al línea de Penal (sin uso en Meta). */
export const AVISO_LINEA_ARCHIVADA =
  "Esta persona le escribió a la línea de Penal en Meta, que no se usa porque las consultas penales las atiende la línea de Civil. Desde el número de Civil no hay ventana abierta con ella: un texto libre no le llega o le llega desde un número que no conoce. Reabrí con una plantilla aprobada desde Civil, o contestale desde el teléfono de Penal hasta que ese número se redirija.";

export interface EstadoVentana {
  /** true = pasaron más de 24 h del último mensaje de la persona (o nunca escribió). */
  cerrada: boolean;
  /** Horas desde el último mensaje de la persona; null si nunca escribió. */
  horas: number | null;
  aviso: string | null;
  /** 06/12: el último mensaje de la persona llegó por la línea de Penal (sin uso en Meta): solo plantilla desde Civil. */
  porLineaArchivada?: boolean;
}

export function estadoDeVentana(
  mensajes: { direction: string; created_at: string; metadata?: Record<string, unknown> | null }[],
  ahora: Date = new Date(),
): EstadoVentana {
  let ultimo: number | null = null;
  let ultimoMeta: Record<string, unknown> | null | undefined = null;
  for (const m of mensajes) {
    if (m.direction !== "entrante") continue;
    const t = Date.parse(m.created_at);
    if (Number.isFinite(t) && (ultimo === null || t > ultimo)) {
      ultimo = t;
      ultimoMeta = m.metadata;
    }
  }
  // 06/12 (revisión de Ingeniería): si el último mensaje llegó al línea de Penal (sin uso en Meta), la ventana abierta
  // es la de ese número, no la de Civil: el texto libre no llega. Solo plantilla.
  if (ultimo !== null && decidirLineaArchivada(ultimoMeta)) {
    const horas = Math.max(0, (ahora.getTime() - ultimo) / 3_600_000);
    return { cerrada: true, horas, aviso: AVISO_LINEA_ARCHIVADA, porLineaArchivada: true };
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
