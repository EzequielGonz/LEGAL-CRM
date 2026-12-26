/**
 * Quién sigue cuando la persona conteste una plantilla (25/12, plano 04 · 3.6). Pura.
 *
 * Acá se decide si se ofrece el asistente; quien contesta o no después es la recepción (`src/lib/inbound.ts`), con
 * sus propias compuertas. No son la misma regla: ante la duda, esta es más estricta. Una detención frena siempre,
 * aunque la recepción a veces le conteste a un contacto detenido.
 */
import { GENERAL_HOURS } from "@/lib/contacto/reglas";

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
  /** `rubros.inbound_24h_enabled`: el asistente del negocio contesta a toda hora. */
  atiende24h: boolean | null;
}

export const TEXTO_SIN_ASISTENTE = {
  captado: "Ya está captado: sus mensajes los atendés vos",
  lo_atiende_una_persona: "Este chat lo tiene que atender una persona",
  asistente_apagado: "El asistente de este negocio está apagado",
  respuestas_en_pausa: "Las respuestas automáticas están en pausa",
  linea_sin_asistente: "Por esta línea no contesta el asistente",
  sin_comprobar: "No se pudo comprobar si el asistente puede seguir. Probá de nuevo",
} as const;

/** Sin atención de 24 horas se puede elegir igual, pero sabiendo cuándo no contesta (`hoursForDay`). */
export const AVISO_FUERA_DE_HORARIO = `Fuera de horario el asistente no contesta: si escribe entre las ${GENERAL_HOURS.endHour} y las ${GENERAL_HOURS.startHour}, un domingo o un día cerrado, te queda a vos`;

export type MotivoSinAsistente = keyof typeof TEXTO_SIN_ASISTENTE;
export type DecisionAsistente = { puede: true; aviso: string | null } | { puede: false; motivo: MotivoSinAsistente; texto: string };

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
  const faltaLeer = typeof s.atiende24h !== "boolean" || frenos.some(([, frena]) => typeof frena !== "boolean");
  const motivo = frenos.find(([, frena]) => frena === true)?.[0] ?? (faltaLeer ? "sin_comprobar" : null);
  if (motivo) return { puede: false, motivo, texto: TEXTO_SIN_ASISTENTE[motivo] };
  return { puede: true, aviso: s.atiende24h ? null : AVISO_FUERA_DE_HORARIO };
}
