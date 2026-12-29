import { unstable_cache } from "next/cache";
import { contarIndicador, indicadorPorClave } from "@/lib/indicadores";
import { crearMemoriaCorta } from "@/lib/cifras/memoria";

/**
 * Conteos de indicadores compartidos (11/12, velocidad de la primera entrada).
 *
 * Hoy, Chats, Recuperar y el parte de Jarvis cuentan los mismos indicadores en cada entrada (posibles captaciones,
 * hablando ahora, se insiste, caídos…). En una instancia recién encendida la memoria corta está vacía y cada conteo
 * va a la base, justo cuando la base está más ocupada. Ahora se guardan 30 s en dos capas, como `getProfileMetrics`:
 *  1. memoria de la instancia (pedidos simultáneos = una sola lectura); se vacía con `olvidarCifras()`;
 *  2. caché de datos de Next (`unstable_cache`, etiqueta `conteos-indicadores`), compartida entre instancias.
 * Son solo cantidades: ningún nombre ni teléfono sale de acá. Si la base falla no se guarda nada y vuelve null.
 */
export const SEGUNDOS_CONTEOS = 30;
export const ETIQUETA_CONTEOS = "conteos-indicadores";

class ErrorConteo extends Error {}

async function leerConteo(rubroId: string, clave: string): Promise<number> {
  const ind = indicadorPorClave(clave);
  if (!ind) throw new ErrorConteo(`Indicador desconocido: ${clave}`);
  const r = await contarIndicador(rubroId, ind);
  if (r.error || r.count === null) throw new ErrorConteo(r.error ?? "Sin conteo");
  return r.count;
}

const conteoEnCache = unstable_cache(leerConteo, ["conteo-indicador-30"], { revalidate: SEGUNDOS_CONTEOS, tags: [ETIQUETA_CONTEOS] });
const memoriaConteos = crearMemoriaCorta<number>(SEGUNDOS_CONTEOS * 1000, Date.now, { deCifras: true });

async function leerConCache(rubroId: string, clave: string): Promise<number> {
  try {
    return await conteoEnCache(rubroId, clave);
  } catch (e) {
    if (e instanceof ErrorConteo) throw e;
    // Fuera de un pedido de Next (pruebas, tareas): sin la caché de datos, con la memoria de la instancia.
    return leerConteo(rubroId, clave);
  }
}

/** Cantidad de un indicador del rubro, guardada 30 s. null = no se pudo contar. */
export async function contarIndicadorCompartido(rubroId: string, clave: string): Promise<number | null> {
  try {
    return await memoriaConteos.leer(`${rubroId}|${clave}`, () => leerConCache(rubroId, clave));
  } catch {
    return null;
  }
}
