/**
 * Turnos para las cifras pesadas (26/12). La base es chica: si una pantalla le pide veinte de una vez, tardan todas y
 * se atrasa el latido, que es el que envía. Pasan de a pocas por instancia del servidor y el resto espera su turno, en
 * orden: el total tarda lo mismo o menos, porque no compiten entre ellas.
 */
export function crearTurnos(aLaVez: number) {
  let corriendo = 0;
  const cola: (() => void)[] = [];
  return async function conTurno<T>(hacer: () => PromiseLike<T>): Promise<T> {
    if (corriendo < aLaVez) corriendo++;
    // Quien termina le pasa su lugar al que sigue: por eso acá no se suma.
    else await new Promise<void>((pasar) => cola.push(pasar));
    try {
      return await hacer();
    } finally {
      const sigue = cola.shift();
      if (sigue) sigue();
      else corriendo--;
    }
  };
}

/** `campaign_metrics` y `profile_metrics`: las dos consultas que más trabajo le dan a la base. */
export const turnoDeCifras = crearTurnos(2);
