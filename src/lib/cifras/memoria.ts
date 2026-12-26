/**
 * Memoria corta por instancia del servidor (05/12, velocidad). Guarda en la memoria del proceso, nunca en
 * la caché de datos de Vercel: lo que se guarda puede llevar nombres y no debe quedar escrito en ningún lado.
 * Dura segundos; si la lectura falla no se guarda, y dos pedidos simultáneos comparten la misma lectura.
 */
interface Entrada<T> {
  vence: number;
  valor: Promise<T>;
}

const MAX_ENTRADAS = 200;

/**
 * Memorias que guardan cifras de «Esperan respuesta» o que se apoyan en ellas (06/12, revisión de Ingeniería).
 * Después de responder, derivar, tomar un chat o cerrar descartes, `olvidarCifras()` las vacía todas juntas: así
 * Hoy, Resumen y Perfiles no muestran por 20-50 s una lista que ya no tiene esas personas.
 * Alcance: la instancia del servidor que atendió el cambio. Otra instancia en caliente puede tardar hasta su TTL.
 */
const memoriasDeCifras = new Set<{ olvidar: (clave?: string) => void }>();

/** Vacía todas las memorias de cifras de esta instancia. */
export function olvidarCifras(): void {
  for (const m of memoriasDeCifras) m.olvidar();
}

export function crearMemoriaCorta<T>(ttlMs: number, reloj: () => number = Date.now, opciones: { deCifras?: boolean } = {}) {
  const mapa = new Map<string, Entrada<T>>();
  const memoria = {
    leer(clave: string, leer: () => Promise<T>): Promise<T> {
      const ahora = reloj();
      const hay = mapa.get(clave);
      if (hay && hay.vence > ahora) return hay.valor;
      const valor = leer();
      mapa.set(clave, { vence: ahora + ttlMs, valor });
      // Si falla, se olvida enseguida: el próximo pedido vuelve a leer.
      valor.catch(() => {
        if (mapa.get(clave)?.valor === valor) mapa.delete(clave);
      });
      if (mapa.size > MAX_ENTRADAS) {
        for (const [k, v] of mapa) if (v.vence <= ahora) mapa.delete(k);
        while (mapa.size > MAX_ENTRADAS) mapa.delete(mapa.keys().next().value as string);
      }
      return valor;
    },
    olvidar(clave?: string) {
      if (clave === undefined) mapa.clear();
      else mapa.delete(clave);
    },
    /** Deja vencer antes lo guardado (nunca lo alarga). Para resultados incompletos: sirven unos segundos, no todo el plazo. */
    acortar(clave: string, ms: number) {
      const hay = mapa.get(clave);
      if (hay) hay.vence = Math.min(hay.vence, reloj() + ms);
    },
    get tamano() {
      return mapa.size;
    },
  };
  if (opciones.deCifras) memoriasDeCifras.add(memoria);
  return memoria;
}

/** Espera una promesa como máximo `ms`; si tarda más, devuelve el respaldo (la lectura sigue y se descarta). */
export function conTope<T>(promesa: Promise<T>, ms: number, respaldo: T): Promise<T> {
  let t: ReturnType<typeof setTimeout> | undefined;
  const tope = new Promise<T>((r) => {
    t = setTimeout(() => r(respaldo), ms);
  });
  return Promise.race([promesa.catch(() => respaldo), tope]).finally(() => clearTimeout(t));
}

/**
 * Comparte una lectura mientras está en camino (26/12): quien pide lo mismo a la vez espera esa, no hace otra. Al
 * terminar, bien o mal, se olvida: no guarda nada, así que nunca muestra algo viejo.
 */
export function crearEnCamino<T>(): (clave: string, leer: () => Promise<T>) => Promise<T> {
  const enCurso = new Map<string, Promise<T>>();
  return (clave, leer) => {
    const hay = enCurso.get(clave);
    if (hay) return hay;
    const nueva = leer().finally(() => enCurso.delete(clave));
    enCurso.set(clave, nueva);
    return nueva;
  };
}
