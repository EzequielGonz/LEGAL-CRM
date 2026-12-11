/**
 * Total de la lista de Chats cuando el conteo no llegó (11/12, velocidad). Pura.
 *
 * El conteo de todas las conversaciones de los filtros va aparte de la lista y con tope: si la base tarda, la lista
 * sale igual. En ese caso el total solo se sabe seguro cuando la página vino incompleta (es la última): las de antes
 * más las de esta. Si la página vino llena puede haber más, y el total queda sin saber (null): la pantalla conserva
 * el último total que conocía y lo vuelve a pedir en la próxima consulta.
 */
export function totalSinConteo(pagina: number, tamanoPagina: number, filasDeLaPagina: number): number | null {
  const p = Math.max(1, Math.floor(pagina));
  if (filasDeLaPagina >= tamanoPagina) return null;
  if (filasDeLaPagina === 0 && p > 1) return null;
  return (p - 1) * tamanoPagina + filasDeLaPagina;
}
