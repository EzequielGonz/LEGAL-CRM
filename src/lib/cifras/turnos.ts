import { FallaDeBase, esFallaDeBase } from "@/lib/base/resultado";

/**
 * Turnos para las cifras pesadas (26/12). La base es chica: si una pantalla le pide veinte de una vez, tardan todas y
 * se atrasa el latido, que es el que envía. Pasan de a pocas por instancia del servidor y el resto espera su turno, en
 * orden: el total tarda lo mismo o menos, porque no compiten entre ellas.
 *
 * Con la base llena no se insiste: si corta dos seguidas, por `descansoMs` las que esperan fallan enseguida y la pantalla
 * dice que no pudo leer. Una lectura colgada suelta su lugar a los `maximoMs` (la base ya la cortó a los 8 s).
 * Si Vercel congeló la función a mitad de una lectura, al despertar el reloj vence de golpe, minutos después: eso no
 * es la base llena. Se lee de nuevo una vez y no cuenta para el descanso (26/12, cortes de las 07:34 y 07:46).
 * Con `antes`, pasa primera entre las que esperan: son las cifras de un negocio, que no pueden quedar detrás de las de
 * treinta campañas.
 * Solo para mostrar cifras: nunca para un tope, un freno o un envío.
 */
const SIN_RESPUESTA = "sin_respuesta";
const BASE_LLENA = ["57014", "PGRST003", SIN_RESPUESTA];
const SEGUIDAS_PARA_DESCANSAR = 2;
/** Si el corte llega así de tarde respecto de su hora, la función estuvo congelada. */
const ATRASO_DE_CONGELADA_MS = 3_000;
const CONGELADA = Symbol("congelada");

const codigoDe = (e: unknown) => (esFallaDeBase(e) ? e.codigo : (e as { code?: string } | null | undefined)?.code);

export function crearTurnos(aLaVez: number, { descansoMs = 10_000, maximoMs = 12_000, ahora = Date.now }: { descansoMs?: number; maximoMs?: number; ahora?: () => number } = {}) {
  let corriendo = 0;
  let seguidas = 0;
  let descansaHasta = 0;
  const cola: (() => void)[] = [];

  /** Cuenta los cortes seguidos por base llena, vengan lanzados o en `error` (así contesta Supabase). */
  const anotarResultado = (falla: unknown) => {
    if (!BASE_LLENA.includes(codigoDe(falla) ?? "")) {
      if (!falla) seguidas = 0;
      return;
    }
    if (++seguidas < SEGUIDAS_PARA_DESCANSAR) return;
    seguidas = 0;
    descansaHasta = ahora() + descansoMs;
  };

  return async function conTurno<T>(hacer: () => PromiseLike<T>, { antes = false }: { antes?: boolean } = {}): Promise<T> {
    if (corriendo < aLaVez) corriendo++;
    // Quien termina le pasa su lugar al que sigue: por eso acá no se suma.
    else await new Promise<void>((pasar) => (antes ? cola.unshift(pasar) : cola.push(pasar)));
    let reloj: ReturnType<typeof setTimeout> | undefined;
    const leer = (puedeRepetir: boolean) => {
      const desde = ahora();
      const limite = new Promise<typeof CONGELADA>((despertar, falla) => {
        reloj = setTimeout(() => {
          if (puedeRepetir && ahora() - desde > maximoMs + ATRASO_DE_CONGELADA_MS) despertar(CONGELADA);
          else falla(new FallaDeBase("leer cifras de pantalla", { code: SIN_RESPUESTA, message: "la base no contestó a tiempo" }));
        }, maximoMs);
      });
      return Promise.race([hacer(), limite]);
    };
    try {
      if (ahora() < descansaHasta) throw new FallaDeBase("leer cifras de pantalla", { message: "la base está ocupada, se vuelve a pedir en unos segundos" });
      const primera = await leer(true);
      const r = primera === CONGELADA ? ((await leer(false)) as T) : primera;
      anotarResultado((r as { error?: unknown } | null | undefined)?.error);
      return r;
    } catch (e) {
      anotarResultado(e);
      throw e;
    } finally {
      clearTimeout(reloj);
      const sigue = cola.shift();
      if (sigue) sigue();
      else corriendo--;
    }
  };
}

/** `campaign_metrics` y `profile_metrics`: las dos consultas que más trabajo le dan a la base. */
export const turnoDeCifras = crearTurnos(2);
