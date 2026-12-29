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

/** 25/12: no se pudo leer cuándo escribió por última vez. No se bloquea con un dato que no se tiene: se avisa. */
export const AVISO_SIN_HORA =
  "No se pudo leer la hora de su último mensaje. Podés escribirle, pero si ya pasaron 24 horas el texto no le llega: en ese caso, reabrí con una plantilla aprobada.";

/**
 * 25/12: el mensaje escrito a mano salió, pero el servidor no pudo comprobar la ventana (ni, a veces, el canal). Dice
 * «No entregado» y no «Entregado» porque Instagram y Facebook no informan la entrega: ahí «Entregado» no figura nunca.
 */
export const AVISO_SALIO_SIN_COMPROBAR =
  "El mensaje salió, pero no se pudo comprobar la ventana de 24 h. Si en el chat figura «No entregado», no le llegó.";

export interface EstadoVentana {
  /** true = pasaron 24 h del último mensaje de la persona (o nunca escribió): solo sale una plantilla. */
  cerrada: boolean;
  /** Horas desde el último mensaje de la persona; null si nunca escribió. */
  horas: number | null;
  aviso: string | null;
  /** 06/12: el último mensaje de la persona llegó por la línea de Penal (sin uso en Meta): solo plantilla desde Civil. */
  porLineaArchivada?: boolean;
  /** 25/12: no se sabe cuándo escribió por última vez: se puede escribir, con aviso. */
  sinHora?: boolean;
}

/** `historialCompleto` en false: la lista está recortada, así que no encontrar un mensaje suyo no prueba que no escribió. */
export function estadoDeVentana(
  mensajes: { direction: string; created_at: string; metadata?: Record<string, unknown> | null }[],
  ahora: Date = new Date(),
  historialCompleto = true,
): EstadoVentana {
  let ultimo: number | null = null;
  let ultimoMeta: Record<string, unknown> | null | undefined = null;
  let sinLeer = false;
  for (const m of mensajes) {
    if (m.direction !== "entrante") continue;
    const t = Date.parse(m.created_at);
    if (!Number.isFinite(t)) sinLeer = true;
    if (Number.isFinite(t) && (ultimo === null || t > ultimo)) {
      ultimo = t;
      ultimoMeta = m.metadata;
    }
  }
  const horas = ultimo === null ? null : Math.max(0, (ahora.getTime() - ultimo) / 3_600_000);
  const archivada = ultimo !== null && !!decidirLineaArchivada(ultimoMeta);
  if (horas !== null && horas < VENTANA_HORAS && !archivada) return { cerrada: false, horas, aviso: null };
  if (sinLeer || (ultimo === null && !historialCompleto)) return { cerrada: false, horas: null, aviso: AVISO_SIN_HORA, sinHora: true };
  // 06/12 (revisión de Ingeniería): si el último mensaje llegó al línea de Penal (sin uso en Meta), la ventana abierta
  // es la de ese número, no la de Civil: el texto libre no llega. Solo plantilla.
  if (archivada) return { cerrada: true, horas, aviso: AVISO_LINEA_ARCHIVADA, porLineaArchivada: true };
  if (horas === null) {
    return { cerrada: true, horas, aviso: "Esta persona todavía no escribió. Por la línea oficial de WhatsApp, el primer mensaje tiene que ser una plantilla aprobada. Cuando conteste, vas a poder escribirle." };
  }
  const dias = Math.floor(horas / 24);
  const hace = dias >= 2 ? `hace ${dias} días` : "hace más de 24 horas";
  return { cerrada: true, horas, aviso: `Su último mensaje fue ${hace}. Por la línea oficial de WhatsApp ya no sale texto ni archivos: hace falta reabrir con una plantilla aprobada. Cuando conteste, vas a poder escribirle.` };
}

/** Lo que contestó el servidor. Vale mientras la clave sea la misma: hasta que la persona escribe, la ventana cambia o se abre otro chat. */
export interface VeredictoVentana {
  clave: string;
  estado: EstadoVentana;
}

/**
 * 25/12: si se puede escribir en el hilo. Con la ventana vencida según los mensajes, decide el servidor (`?ventana=1`):
 * sabe por qué línea sale el chat y no depende del reloj de la computadora. Hasta que conteste, la línea oficial queda
 * cerrada y cualquier otra (QR, Instagram, Facebook o sin dato) sigue abierta, sin afirmar nada. `preguntar` = falta su respuesta.
 */
export function ventanaDelHilo({
  conversationId,
  mensajes,
  ahora,
  historialCompleto,
  lineaOficial,
  veredicto,
}: {
  conversationId: string;
  mensajes: { id: string; direction: string; created_at: string; metadata?: Record<string, unknown> | null }[];
  /** null = todavía no se sabe la hora del navegador. */
  ahora: Date | null;
  historialCompleto: boolean;
  /** El chat entró por la línea oficial de Meta. */
  lineaOficial: boolean;
  veredicto: VeredictoVentana | null;
}): { ventana: EstadoVentana; clave: string; preguntar: boolean } {
  const abierta: EstadoVentana = { cerrada: false, horas: null, aviso: null };
  const segunMensajes = ahora ? estadoDeVentana(mensajes, ahora, historialCompleto) : abierta;
  const porComprobar = segunMensajes.cerrada || !!segunMensajes.sinHora;
  const clave = `${conversationId}|${porComprobar}|${mensajes.filter((m) => m.direction === "entrante").at(-1)?.id ?? ""}`;
  const respuesta = veredicto?.clave === clave ? veredicto.estado : null;
  if (!respuesta) return { ventana: lineaOficial ? segunMensajes : abierta, clave, preguntar: porComprobar };
  // Si coinciden, se muestra el aviso propio, que dice hace cuánto escribió.
  const coinciden = respuesta.cerrada === segunMensajes.cerrada && !segunMensajes.sinHora;
  return { ventana: coinciden ? segunMensajes : respuesta, clave, preguntar: false };
}
