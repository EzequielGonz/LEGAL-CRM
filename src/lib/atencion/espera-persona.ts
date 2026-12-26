/**
 * ¿Al chat lo tiene que atender una persona? (25/12). Pura.
 *
 * Hace falta porque pausar un chat no dice por qué: quien pide una persona, amenaza o está en crisis queda con
 * `ai_enabled = false` y sin `human_takeover_at`, igual que en la pausa simple de la captación. Antes de volver a
 * encender el asistente hay que mirar el motivo.
 */
import { esCrisis } from "@/lib/agentes/crisis-y-enojo";
import { reclamoEnMensaje } from "@/lib/atencion/reclamos";

/** `opportunities.attention_state` de quien espera a una persona o ya la tiene. */
export const ATENCION_DE_UNA_PERSONA: readonly string[] = ["requiere_humano", "humano_en_curso"];
/** Incidencias que, abiertas, dejan el chat en manos de una persona. */
export const INCIDENCIAS_DE_UNA_PERSONA: readonly string[] = ["amenaza_legal", "queja_cliente_captado", "crisis"];

/** El chat lo tomó una persona del equipo. Con el asistente encendido, la hora es historia y no una toma vigente. Pura. */
export const loTieneUnaPersona = (chat: { ai_enabled: boolean | null; human_takeover_at?: string | null }): boolean => chat.ai_enabled === false && !!chat.human_takeover_at;

export interface SituacionDeAtencion {
  /** `attention_state` de sus oportunidades en el negocio. */
  atenciones: (string | null)[];
  captado: boolean;
  incidenciaAbierta: boolean;
  /** Lo que escribió recién: la recepción tarda unos segundos en anotar una crisis o un reclamo. */
  escribio: (string | null)[];
}

export function esperaAUnaPersona(s: SituacionDeAtencion): boolean {
  return (
    s.incidenciaAbierta ||
    s.atenciones.some((a) => ATENCION_DE_UNA_PERSONA.includes(a ?? "")) ||
    s.escribio.some((texto) => esCrisis(texto) || !!reclamoEnMensaje(texto, { captado: s.captado }))
  );
}
