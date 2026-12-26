import type { ErrorBase } from "@/lib/base/resultado";

/** La base cortó la consulta por tiempo: esa tanda entera no se guardó. */
export const CORTE_POR_TIEMPO = "57014";
const MINIMO = 20;

/**
 * Guarda una lista larga en tandas que se acomodan solas a la velocidad de la base (26/12). Con tandas fijas de 500, la
 * carga de una base se cortaba a mitad cuando la base estaba lenta: cada fila importada dispara más trabajo y la tanda
 * pasaba los 8 segundos que permite. Si se corta por tiempo no quedó nada de esa tanda, así que se repite más chica;
 * cualquier otra falla se devuelve sin repetir, porque no se sabe si llegó a guardarse. Devuelve el error, o null.
 */
export async function guardarEnTandas<T>(
  filas: readonly T[],
  guardar: (tanda: T[]) => PromiseLike<ErrorBase>,
  { inicial = 250, maximo = 500, ahora = Date.now }: { inicial?: number; maximo?: number; ahora?: () => number } = {}
): Promise<ErrorBase> {
  let tamano = inicial;
  for (let i = 0; i < filas.length; ) {
    const tanda = filas.slice(i, i + tamano);
    const empezo = ahora();
    const error = await guardar(tanda);
    if (error) {
      if (error.code !== CORTE_POR_TIEMPO || tanda.length <= MINIMO) return error;
      tamano = Math.max(MINIMO, Math.floor(tanda.length / 3));
      continue;
    }
    i += tanda.length;
    const tardo = ahora() - empezo;
    if (tardo > 2_500) tamano = Math.max(MINIMO, Math.floor(tamano / 2));
    else if (tardo < 700) tamano = Math.min(maximo, tamano * 2);
  }
  return null;
}
