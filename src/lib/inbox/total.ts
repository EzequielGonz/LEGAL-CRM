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

/**
 * Pie de la lista de Chats: cuántas hay, en qué página se está y si hay otra (25/12). Pura. Sin el total no se muestra
 * el de otros filtros ni «0»: se dice lo que se ve, y una página llena deja pasar a la siguiente.
 */
export function pieDeLista(d: { total: number | null; pagina: number; tamano: number; filas: number; cargando: boolean }): { texto: string; paginas: string; haySiguiente: boolean } {
  if (d.total !== null) {
    const paginas = Math.max(1, Math.ceil(d.total / d.tamano));
    return { texto: `${d.total.toLocaleString("es-AR")} ${d.total === 1 ? "conversación" : "conversaciones"}`, paginas: `${d.pagina}/${paginas}`, haySiguiente: d.pagina < paginas };
  }
  const vistas = d.filas ? (d.pagina - 1) * d.tamano + d.filas : 0;
  return {
    texto: d.cargando ? "Cargando conversaciones…" : vistas ? `${vistas.toLocaleString("es-AR")} o más conversaciones` : "Sin el total por ahora",
    paginas: String(d.pagina),
    haySiguiente: !d.cargando && d.filas >= d.tamano,
  };
}
