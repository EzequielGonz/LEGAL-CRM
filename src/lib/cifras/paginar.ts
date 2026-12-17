/**
 * Lecturas completas para las cifras (10/12, revisión de Ingeniería de cifras). Puras: no tocan la base,
 * reciben la función que pide cada página.
 *
 * Una cifra como «Esperan respuesta» tiene que ser completa o decir que no se pudo leer: nunca una cifra exacta
 * falsa por un `.limit()` escondido. `leerTodasLasPaginas` pide de a páginas hasta agotar; si pasa el tope de
 * seguridad, devuelve `completa: false` y quien llama muestra «—» en vez de un número recortado.
 */

export interface PaginaLeida<T> {
  data: T[] | null;
  error: unknown;
}

export interface LecturaCompleta<T> {
  filas: T[];
  /** false = se cortó en el tope de seguridad: la cifra no es completa. */
  completa: boolean;
}

/** Pide páginas `[desde, hasta]` (ambos incluidos, como `.range()` de Supabase) hasta que una vuelva corta. */
export async function leerTodasLasPaginas<T>(
  pedir: (desde: number, hasta: number) => PromiseLike<PaginaLeida<T>>,
  opciones: { pagina?: number; tope?: number } = {}
): Promise<LecturaCompleta<T>> {
  const pagina = Math.max(1, opciones.pagina ?? 1000);
  const tope = Math.max(pagina, opciones.tope ?? 10_000);
  const filas: T[] = [];
  for (let desde = 0; desde < tope; desde += pagina) {
    const r = await pedir(desde, desde + pagina - 1);
    if (r.error) throw r.error;
    const data = r.data ?? [];
    filas.push(...data);
    if (data.length < pagina) return { filas, completa: true };
  }
  return { filas, completa: false };
}

/** Parte una lista en tandas (para `.in()` con muchos ids: la dirección del pedido tiene un largo máximo). */
export function enTandas<T>(lista: T[], tamano = 150): T[][] {
  const n = Math.max(1, tamano);
  const tandas: T[][] = [];
  for (let i = 0; i < lista.length; i += n) tandas.push(lista.slice(i, i + n));
  return tandas;
}
