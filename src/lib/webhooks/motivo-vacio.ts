import { ERROR_RESPUESTA_VACIA } from "@/lib/ai-agent/respuesta-vacia";

/**
 * Por qué el modelo no devolvió texto ni acciones (RESC-1 y RESC-2). Solo sirve para dejarlo registrado:
 * no cambia lo que contesta el bot. Puras y sin datos de la persona: se guardan nada más que los códigos
 * del proveedor (por ejemplo SAFETY o MAX_TOKENS), nunca un texto.
 */
const CODIGO = /^[a-z][a-z0-9_]{0,39}$/i;

export function motivoSinTexto(r: { fin?: unknown; bloqueo?: unknown }): string | null {
  const partes = [["bloqueo", r.bloqueo], ["fin", r.fin]].flatMap(([rotulo, v]) => (typeof v === "string" && CODIGO.test(v) ? [`${rotulo}: ${v}`] : []));
  return partes.length ? partes.join(", ") : null;
}

/** El error de siempre, con el motivo al final cuando se conoce. */
export function errorRespuestaVacia(motivo: string | null | undefined): Error {
  return new Error(motivo ? `${ERROR_RESPUESTA_VACIA} Motivo del proveedor: ${motivo}.` : ERROR_RESPUESTA_VACIA);
}

/** ¿El modelo terminó bien y no escribió nada? Un corte por largo o por seguridad no es una decisión de callar. */
export function calloPorDecision(motivo: string | null | undefined): boolean {
  return motivo === "fin: STOP" || motivo === "fin: end_turn";
}

export function esRespuestaVacia(e: unknown): e is Error {
  return e instanceof Error && e.message.startsWith(ERROR_RESPUESTA_VACIA);
}
