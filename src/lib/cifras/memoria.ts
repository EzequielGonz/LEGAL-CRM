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

export function crearMemoriaCorta<T>(ttlMs: number, reloj: () => number = Date.now) {
  const mapa = new Map<string, Entrada<T>>();
  return {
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
    get tamano() {
      return mapa.size;
    },
  };
}

/** Espera una promesa como máximo `ms`; si tarda más, devuelve el respaldo (la lectura sigue y se descarta). */
export function conTope<T>(promesa: Promise<T>, ms: number, respaldo: T): Promise<T> {
  let t: ReturnType<typeof setTimeout> | undefined;
  const tope = new Promise<T>((r) => {
    t = setTimeout(() => r(respaldo), ms);
  });
  return Promise.race([promesa.catch(() => respaldo), tope]).finally(() => clearTimeout(t));
}
