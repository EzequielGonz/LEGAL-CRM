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
