/**
 * Reserva del envío de un presupuesto (20/12).
 *
 * Antes la reserva usaba `enviado_at`: si el servidor se cortaba entre la reserva y el envío, el presupuesto
 * quedaba «listo» con `enviado_at` lleno y no salía nunca más. Ahora la reserva va en `envio_reservado_at` y
 * `enviado_at` se llena solo cuando el documento salió. Una reserva vieja (más de 15 minutos sin terminar) se
 * revisa: si el documento figura en la conversación, se marca como enviado; si no, se puede volver a mandar.
 *
 * Funciones puras: el acceso a la base está en `presupuestos.ts`.
 */

/** Cuánto puede durar un envío en curso antes de considerarlo cortado. */
export const RESERVA_ENVIO_VENCE_MS = 15 * 60_000;

/** Cómo empieza el mensaje que deja el envío del documento en la conversación. */
export const PREFIJO_MENSAJE_PRESUPUESTO = "[Presupuesto enviado:";

export type EstadoReservaEnvio = "libre" | "enviado" | "en_curso" | "vencida";

/**
 * Estado del envío según la fila del presupuesto.
 * - `enviado`: el documento ya salió.
 * - `libre`: nadie lo está mandando.
 * - `en_curso`: otro proceso lo reservó hace menos de 15 minutos.
 * - `vencida`: la reserva quedó colgada (el servidor se cortó o la marca es ilegible).
 */
export function estadoReservaEnvio(
  fila: { enviado_at?: string | null; envio_reservado_at?: string | null },
  ahora: Date,
  venceMs = RESERVA_ENVIO_VENCE_MS
): EstadoReservaEnvio {
  if (fila.enviado_at) return "enviado";
  if (!fila.envio_reservado_at) return "libre";
  const reservado = Date.parse(fila.envio_reservado_at);
  if (!Number.isFinite(reservado)) return "vencida";
  return ahora.getTime() - reservado >= venceMs ? "vencida" : "en_curso";
}

/** Instante antes del cual una reserva se considera vencida (para filtrar en la base). */
export function corteReservaVencida(ahora: Date, venceMs = RESERVA_ENVIO_VENCE_MS): string {
  return new Date(ahora.getTime() - venceMs).toISOString();
}

/** Texto del mensaje que deja el documento en la conversación. */
export function cuerpoMensajePresupuesto(archivoNombre: string | null | undefined, caption: string): string {
  return `${PREFIJO_MENSAJE_PRESUPUESTO} ${archivoNombre ?? "archivo"}] ${caption}`;
}

/**
 * Patrón `like` del mensaje de un documento anterior al 20/12 (sin `metadata.budget_id`): el prefijo y el
 * nombre del archivo. Escapa `%`, `_` y la barra invertida, y cambia `*` (que PostgREST convierte en `%`) por
 * `_`, que solo admite un carácter: un nombre raro no puede encontrar el mensaje de otro archivo de largo distinto.
 */
export function patronMensajeDelArchivo(archivoNombre: string | null | undefined): string {
  const nombre = (archivoNombre ?? "archivo").replace(/[\\%_]/g, (c) => `\\${c}`).replace(/\*/g, "_");
  return `${PREFIJO_MENSAJE_PRESUPUESTO} ${nombre}]%`;
}
