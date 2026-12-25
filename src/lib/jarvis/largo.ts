/** Lo que entra en un mensaje a Jarvis: lo mismo en la caja y en el servidor. */
export const MAX_MENSAJE_JARVIS = 4000;

/**
 * Aviso si un texto no entra; vacío si entra. Pura (24/12): lo que escribe el dueño nunca se corta en
 * silencio, porque al final suele ir la restricción («No publicar»). Si no entra, se avisa y no se manda.
 */
export function avisoTextoLargo(texto: string, max: number): string {
  const largo = texto.trim().length;
  if (largo <= max) return "";
  return `Es muy largo: tiene ${largo.toLocaleString("es-AR")} caracteres y entran ${max.toLocaleString("es-AR")}. Acortalo para poder mandarlo entero.`;
}

/** Lo que queda en la caja después de mandar: se vacía solo si se mandó lo escrito; un botón manda su pedido y no borra el tuyo. Pura. */
export function cajaTrasEnviar(escrito: string, enviado: string): string {
  return escrito === enviado ? "" : escrito;
}

/** Suma una sugerencia para completar a lo escrito, sin pisarlo. Si la caja solo tiene otra sugerencia sin tocar, la cambia. Pura. */
export function sumarSugerencia(escrito: string, sugerencia: string, sugerencias: string[]): string {
  if (!escrito.trim() || sugerencias.includes(escrito)) return sugerencia;
  return escrito.includes(sugerencia) ? escrito : `${escrito.trimEnd()}\n${sugerencia}`;
}
