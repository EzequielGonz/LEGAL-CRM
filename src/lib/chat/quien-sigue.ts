/**
 * Quién sigue cuando la persona conteste una plantilla (25/12, plano 04 · 3.6). Pura.
 *
 * La recepción (`src/lib/inbound.ts`) solo mira `conversations.ai_enabled` y sus compuertas de siempre. Acá se
 * decide si vale la pena ofrecer el asistente: si después no iba a contestar, elegirlo dejaría a la persona sin
 * respuesta.
 */

const QUIEN_SIGUE = ["persona", "asistente"] as const;
export type QuienSigue = (typeof QUIEN_SIGUE)[number];

/** Para el pedido y para `messages.metadata.quien_sigue`. `null`: no es una elección válida. */
export function leerQuienSigue(valor: unknown): QuienSigue | null {
  return QUIEN_SIGUE.find((q) => q === valor) ?? null;
}

/** En cada dato, `null` es «no se pudo leer». */
export interface SituacionDelChat {
  /** Área del contacto. */
  area: string | null;
  captado: boolean | null;
  /** `marketing_leads.sale_stage`. Sin etapa o sin poder leerla, un captado lo atiende una persona. */
  etapaVenta: string | null;
  /** Tiene una detención vigente. */
  detenido: boolean | null;
  /** Tiene abierto un reclamo o una crisis. */
  incidenciaAbierta: boolean | null;
  /** El asistente del negocio está encendido y configurado. */
  asistenteListo: boolean | null;
  /** Pausa general de respuestas. */
  respuestasEnPausa: boolean | null;
  /** Por la línea de este chat contesta el asistente. */
  lineaConAsistente: boolean | null;
}

export const TEXTO_SIN_ASISTENTE = {
  captado: "Ya está captado: sus mensajes los atendés vos",
  lo_atiende_una_persona: "Este chat lo tiene que atender una persona",
  asistente_apagado: "El asistente de este negocio está apagado",
  respuestas_en_pausa: "Las respuestas automáticas están en pausa",
  linea_sin_asistente: "Por esta línea no contesta el asistente",
  sin_comprobar: "No se pudo comprobar si el asistente puede seguir. Probá de nuevo",
} as const;

export type MotivoSinAsistente = keyof typeof TEXTO_SIN_ASISTENTE;
export type DecisionAsistente = { puede: true } | { puede: false; motivo: MotivoSinAsistente; texto: string };

/** En Marketing, pedir presupuesto capta, pero la venta la sigue el asistente (`inbound.ts`, regla del 16/10). */
const ETAPAS_QUE_SIGUE_EL_ASISTENTE = ["presupuesto_pedido", "presupuesto_enviado"];

const negar = (v: boolean | null): boolean | null => (typeof v === "boolean" ? !v : null);

/**
 * ¿Se puede elegir «que siga el asistente»? Gana el primer motivo de la lista. Un motivo comprobado se dice
 * aunque falte leer otro dato; sin ninguno, un solo dato sin leer alcanza para no ofrecerlo.
 */
export function puedeSeguirElAsistente(s: SituacionDelChat): DecisionAsistente {
  const sigueLaVenta = s.area === "marketing" && ETAPAS_QUE_SIGUE_EL_ASISTENTE.includes(s.etapaVenta ?? "");
  const frenos: [MotivoSinAsistente, boolean | null][] = [
    ["captado", s.captado === true && sigueLaVenta ? false : s.captado],
    ["lo_atiende_una_persona", s.detenido === true || s.incidenciaAbierta === true ? true : s.detenido === false ? s.incidenciaAbierta : null],
    ["asistente_apagado", negar(s.asistenteListo)],
    ["respuestas_en_pausa", s.respuestasEnPausa],
    ["linea_sin_asistente", negar(s.lineaConAsistente)],
  ];
  const motivo = frenos.find(([, frena]) => frena === true)?.[0] ?? (frenos.some(([, frena]) => frena !== false) ? "sin_comprobar" : null);
  return motivo ? { puede: false, motivo, texto: TEXTO_SIN_ASISTENTE[motivo] } : { puede: true };
}
