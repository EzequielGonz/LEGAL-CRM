import type { ErrorBase } from "@/lib/base/resultado";

/** La base cortó la consulta por tiempo: esa tanda entera no se guardó. */
export const CORTE_POR_TIEMPO = "57014";
/** Se acabó el tiempo que tenía todo el trabajo: lo que falta no se intenta. */
export const FUERA_DE_PLAZO = "fuera_de_plazo";
const MINIMO = 20;
/** Antes de repetir una lectura que falló por otra cosa: un corte de red dura un instante. */
const RESPIRO_MS = 500;

interface OpcionesTandas {
  inicial?: number;
  maximo?: number;
  /** Hora límite (milisegundos). Pasada, no se empieza otra tanda. */
  hasta?: number;
  /** Solo para leer: repetir una lectura que falló no hace daño. Un guardado no se repite, porque pudo haber entrado. */
  repetir?: number;
  ahora?: () => number;
}

/**
 * Recorre una lista larga en tandas que se acomodan solas a la velocidad de la base (26/12). Con tandas fijas de 500, la
 * carga de una base se cortaba a mitad cuando la base estaba lenta: cada fila importada dispara más trabajo y la tanda
 * pasaba los 8 segundos que permite. Si se corta por tiempo no quedó nada de esa tanda, así que se repite más chica;
 * cualquier otra falla al guardar se devuelve sin repetir, porque no se sabe si llegó a guardarse. Devuelve el error, o null.
 */
export async function hacerEnTandas<T>(
  filas: readonly T[],
  hacer: (tanda: T[]) => PromiseLike<ErrorBase>,
  { inicial = 250, maximo = 500, hasta = Infinity, repetir = 0, ahora = Date.now }: OpcionesTandas = {}
): Promise<ErrorBase> {
  let tamano = Math.min(inicial, maximo);
  let quedan = repetir;
  for (let i = 0; i < filas.length; ) {
    const empezo = ahora();
    if (empezo >= hasta) return { code: FUERA_DE_PLAZO, message: `se acabó el tiempo y faltaban ${filas.length - i} de ${filas.length}` };
    const tanda = filas.slice(i, i + tamano);
    const error = await hacer(tanda);
    if (error) {
      if (error.code === CORTE_POR_TIEMPO && tanda.length > MINIMO) tamano = Math.max(MINIMO, Math.floor(tanda.length / 3));
      else if (quedan-- <= 0) return error;
      else await new Promise((r) => setTimeout(r, RESPIRO_MS));
      continue;
    }
    i += tanda.length;
    const tardo = ahora() - empezo;
    if (tardo > 2_500) tamano = Math.max(MINIMO, Math.floor(tamano / 2));
    else if (tardo < 700) tamano = Math.min(maximo, tamano * 2);
  }
  return null;
}
