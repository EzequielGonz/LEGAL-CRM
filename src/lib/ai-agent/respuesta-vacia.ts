/**
 * Qué hacer cuando el turno del bot termina sin texto para la persona (4/12 · auditoría, K062).
 *
 * Antes el turno se anotaba «sin_texto» y nada más: la persona quedaba sin respuesta, el rescate lo
 * salteaba (ya había un turno registrado) y Salud no lo mostraba. Pura.
 *
 * - «nada»: hay texto, o el silencio es intencional (respuesta retenida por el validador, chat ya
 *   derivado a una persona, detención pendiente, o una herramienta pidió no responder: 5/12).
 * - «reintentar»: el modelo no devolvió ni texto ni acciones. Se trata como falla del modelo: el
 *   rescate lo reintenta una vez y, si se repite, el chat pasa a una persona.
 * - «pedir_persona»: el bot hizo acciones (no se repiten) pero no le contestó a la persona.
 */
export type DestinoSinTexto = "nada" | "reintentar" | "pedir_persona";

export function destinoSinTexto(e: { texto: string; retenido: boolean; derivado: boolean; detencionPendiente: boolean; silencioPedido?: boolean; herramientasUsadas: number }): DestinoSinTexto {
  if (e.texto.trim() || e.retenido || e.derivado || e.detencionPendiente || e.silencioPedido) return "nada";
  return e.herramientasUsadas === 0 ? "reintentar" : "pedir_persona";
}

export const ERROR_RESPUESTA_VACIA = "El modelo devolvió una respuesta vacía (sin texto ni acciones).";
