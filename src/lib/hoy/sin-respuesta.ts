/**
 * ¿Alguien atendió el último mensaje de la persona? (11/12, QA B1). Pura: se prueba sola.
 *
 * Qué pasaba: con Gemini sin crédito (402) el bot no contestaba y el chat pasaba a «requiere humano». Si el
 * último mensaje sonaba a descarte («no», «no gracias»), a las 6 h el cierre automático lo cerraba como perdido,
 * la atención volvía a «ia» y el chat salía de la cola humana: cinco personas de Civil quedaron sin ninguna
 * respuesta y figurando como perdidas.
 *
 * Regla: el cierre automático NUNCA cierra
 *  - un chat que espera a una persona (lo pidió, alguien lo tomó, el chat está derivado o el bot está apagado), ni
 *  - un chat cuyo último mensaje de la persona no tuvo respuesta: ni del bot ni de alguien del equipo.
 * Los descartes de «Hoy» tienen, por definición, la última palabra de la persona (nadie escribió después). Por eso
 * la única forma de «atenderlo» es que el bot lo haya visto y decidido a propósito no contestar (turno
 * `sin_texto`: una herramienta pidió silencio). Si el último turno del bot después de ese mensaje fue un error
 * (402, tiempo agotado), una respuesta retenida o bloqueada, o no hubo turno, queda «sin respuesta»: se queda en
 * la cola humana, arriba y con ese aviso. Ante la duda, no se cierra.
 */

export type EstadoDeRespuesta = "silencio_del_bot" | "espera_persona" | "sin_respuesta";

export interface TurnoDelBot {
  /** `agent_turn_logs.resultado`: enviado, retenido, sin_texto, bloqueado o error. */
  resultado: string;
  created_at: string;
}

export interface SenalesDeRespuesta {
  /** Fecha del último mensaje de la persona (el que quedó sin contestar). */
  desde: string;
  /** El chat está en manos de una persona (ver `esperaAUnaPersona`). */
  esperaPersona: boolean;
  /** Turnos del bot de ese chat (puede traer turnos viejos: se miran solo los posteriores a `desde`). */
  turnosBot: TurnoDelBot[];
}

/** El chat espera a una persona. Sin datos (null), ante la duda, sí. */
export function esperaAUnaPersona(c: { attentionState: string | null | undefined; convStatus: string | null | undefined; aiEnabled: boolean | null | undefined }): boolean {
  if (c.attentionState == null || c.aiEnabled == null) return true;
  if (c.attentionState === "requiere_humano" || c.attentionState === "humano_en_curso") return true;
  if (c.convStatus === "requiere_atencion_humana") return true;
  return c.aiEnabled === false;
}

export function estadoDeRespuesta(s: SenalesDeRespuesta): EstadoDeRespuesta {
  if (s.esperaPersona) return "espera_persona";
  const desde = Date.parse(s.desde);
  if (!Number.isFinite(desde)) return "sin_respuesta";
  let ultimo: { t: number; resultado: string } | null = null;
  for (const turno of s.turnosBot) {
    const t = Date.parse(turno.created_at);
    if (!Number.isFinite(t) || t < desde) continue;
    if (!ultimo || t > ultimo.t) ultimo = { t, resultado: turno.resultado };
  }
  return ultimo?.resultado === "sin_texto" ? "silencio_del_bot" : "sin_respuesta";
}

/** Solo el silencio a propósito del bot habilita el cierre automático. */
export function puedeCerrarseSolo(e: EstadoDeRespuesta | null | undefined): boolean {
  return e === "silencio_del_bot";
}
