import type { ConversationStatus } from "@/lib/supabase/database.types";

/**
 * Tono de cada insignia de estado (ola 3, 21/12; guía única §1 y §8).
 * Las insignias dejaron los pasteles («re contra infantiles», DUENO.md): ahora son una
 * pastilla de superficie con borde fino y un punto del color del estado. El color nunca
 * va solo: la palabra del estado sigue al lado del punto.
 *
 * - `ok`: salió bien (calificado, ganado).
 * - `aviso`: espera algo de alguien (esperando al prospecto).
 * - `error`: se perdió o pide una persona ya.
 * - `info`: en curso (conversando, calificando).
 * - `oro`: lo que el dueño quiere ver primero (agendado).
 * - `neutro`: sin novedad (nuevo, no califica).
 */
export type TonoInsignia = "ok" | "aviso" | "error" | "info" | "oro" | "neutro";

const TONO_ESTADO: Record<ConversationStatus, TonoInsignia> = {
  nuevo: "neutro",
  en_conversacion: "info",
  esperando_respuesta_prospecto: "aviso",
  calificando: "info",
  calificado: "ok",
  no_califica: "neutro",
  agendado: "oro",
  cerrado_ganado: "ok",
  cerrado_perdido: "error",
  requiere_atencion_humana: "error",
};

/** Un estado que no se conoce (dato viejo o nuevo en la base) queda neutro, nunca rompe. */
export function tonoDeEstadoConversacion(estado: string | null | undefined): TonoInsignia {
  if (!estado) return "neutro";
  return (TONO_ESTADO as Record<string, TonoInsignia>)[estado] ?? "neutro";
}

/** Clases de la insignia común (`.d-insignia` en la sección 12 de `panel-base.css`). */
export function clasesInsignia(tono: TonoInsignia = "neutro"): { className: string; "data-tono": TonoInsignia } {
  return { className: "d-insignia", "data-tono": tono };
}
