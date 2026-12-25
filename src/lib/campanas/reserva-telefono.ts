/**
 * Reserva del teléfono entre campañas (25/12, CAMP-6, migración 0720). La base deja que una sola campaña tome un
 * número normalizado; la otra no envía y queda «a revisar» con el conflicto escrito. Acá están los textos y la
 * lectura de la respuesta. Puro.
 */

/**
 * Cuánto dura la reserva: lo mismo que ya dura la de un destinatario (CLAIM_LEASE_SECONDS). Cubre que dos campañas
 * coincidan en el mismo momento; no fija una espera comercial entre campañas (eso lo decide el dueño).
 */
export const RESERVA_TELEFONO_SEGUNDOS = 600;

export const PREFIJO_CONFLICTO = "Conflicto entre campañas";

export type RespuestaReserva =
  | { resultado: "ok" }
  | { resultado: "reserva_perdida" }
  | { resultado: "conflicto"; mismaCampana: boolean; campana: string | null; incierto: boolean };

/** Lee lo que devolvió la base. null = respuesta que no se entiende: se trata como «no se pudo verificar». */
export function leerRespuestaReserva(data: unknown): RespuestaReserva | null {
  const d = data as { resultado?: unknown; misma_campana?: unknown; campana?: unknown; incierto?: unknown } | null;
  if (d?.resultado === "ok" || d?.resultado === "reserva_perdida") return { resultado: d.resultado };
  if (d?.resultado !== "conflicto") return null;
  return { resultado: "conflicto", mismaCampana: d.misma_campana === true, campana: typeof d.campana === "string" && d.campana ? d.campana : null, incierto: d.incierto === true };
}

/** Motivo que se guarda y se ve. `campana` llega vacía si es de otro perfil: ahí no se dice cuál es. */
export function textoConflicto(c: Extract<RespuestaReserva, { resultado: "conflicto" }>): string {
  const donde = c.mismaCampana ? "otra ficha de esta misma campaña" : c.campana ? `la campaña «${c.campana}»` : "otra campaña";
  // Sin nombre es de otro perfil: desde acá no se puede abrir ni resolver.
  const quien = c.mismaCampana || c.campana ? "Resolvé primero ese caso, que está «A revisar»." : "Lo tiene que resolver quien maneja la otra campaña.";
  return c.incierto
    ? `${PREFIJO_CONFLICTO}: a este teléfono ya se le intentó escribir desde ${donde} y no se sabe si el mensaje salió. No se le envió. ${quien}`
    : `${PREFIJO_CONFLICTO}: este teléfono ya lo tomó ${donde}. No se le envió para no mandarle dos mensajes juntos.`;
}
