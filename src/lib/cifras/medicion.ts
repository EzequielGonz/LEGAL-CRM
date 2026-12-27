/**
 * Cuánto tarda cada lectura del estado de Perfiles, pedido por pedido (25/12, etapa 1C, VEL-4).
 *
 * Cada pedido tiene un identificador y deja UNA línea en el registro del servidor, con lo que tardó cada lectura y
 * cuáles fallaron. Así, varios renglones de error del mismo pedido se leen como un solo incidente. Una lectura que
 * llega después de cerrada la línea (pasó el tope) deja otra, con el mismo identificador.
 * Solo rubros, nombres de lectura, códigos y milisegundos: ningún dato de personas.
 */
import { after } from "next/server";
import { conTope } from "@/lib/cifras/memoria";

/** Al responder, Vercel puede congelar la función: `after` la deja viva hasta que llegue la lectura atrasada. */
export function seguirDespues(lectura: Promise<unknown>): void {
  try {
    after(() => lectura.then(() => {}, () => {}));
  } catch {
    // Fuera de un pedido de Next (pruebas, tareas): no hace falta.
  }
}

/** Lo que tarda Next en guardar en su caché una cifra recién leída. */
const MARGEN_PARA_GUARDAR_MS = 500;

/**
 * Para lecturas guardadas con `unstable_cache` (26/12). Al navegar dentro del panel, Next contesta con la copia vencida
 * y no espera la renovación: sin esto la función se congela en el medio y la cifra vieja queda hasta la próxima visita.
 */
export function seguirHastaGuardar<T>(lectura: Promise<T>): Promise<T> {
  seguirDespues(lectura.then(() => new Promise<void>((r) => setTimeout(r, MARGEN_PARA_GUARDAR_MS)), () => {}));
  return lectura;
}

export interface Medicion {
  readonly pedido: string;
  /** Corre la lectura y anota cuánto tardó. Si lanza, anota la falla (con su código) y vuelve a lanzar. */
  medir<T>(rubro: string, lectura: string, leer: () => PromiseLike<T>, incompleta?: (valor: T) => boolean): Promise<T>;
  /** Una falla sin lectura propia: pasó el tope de espera. */
  falla(rubro: string, lectura: string, motivo: string): void;
  /** El rubro salió de la memoria: lo leyó otro pedido (`origen`). */
  guardado(rubro: string, origen: string | undefined): void;
  /** Escribe la línea del pedido (una sola vez). */
  cerrar(): void;
}

export type Escribir = (linea: string, conFallas: boolean) => void;

const alRegistro: Escribir = (linea, conFallas) => (conFallas ? console.warn(linea) : console.log(linea));

/** Código corto de la falla (por ejemplo 57014 = venció la consulta). Nunca el mensaje entero. */
export function motivoDe(e: unknown): string {
  const x = (e ?? {}) as { code?: unknown; causa?: { code?: unknown }; name?: unknown };
  const codigo = x.causa?.code ?? x.code;
  if (typeof codigo === "string" && codigo) return codigo;
  return typeof x.name === "string" && x.name !== "Error" ? x.name : "sin dato";
}

export function crearMedicion(desde: string, opciones: { pedido?: string; reloj?: () => number; escribir?: Escribir } = {}): Medicion {
  const reloj = opciones.reloj ?? Date.now;
  const escribir = opciones.escribir ?? alRegistro;
  const pedido = opciones.pedido ?? crypto.randomUUID().slice(0, 8);
  const inicio = reloj();
  const tiempos: Record<string, Record<string, number>> = {};
  const fallaron: string[] = [];
  const guardados: Record<string, string> = {};
  let cerrada = false;

  const anotar = (rubro: string, lectura: string, ms: number, motivo: string | null) => {
    if (cerrada) {
      escribir(JSON.stringify({ evento: "perfiles-tarde", pedido, lectura: `${rubro}.${lectura}`, ms, falla: motivo }), motivo !== null);
      return;
    }
    (tiempos[rubro] ??= {})[lectura] = ms;
    if (motivo !== null) fallaron.push(`${rubro}.${lectura}:${motivo}`);
  };

  return {
    pedido,
    async medir(rubro, lectura, leer, incompleta) {
      const t = reloj();
      try {
        const valor = await leer();
        anotar(rubro, lectura, reloj() - t, incompleta?.(valor) ? "sin dato" : null);
        return valor;
      } catch (e) {
        anotar(rubro, lectura, reloj() - t, motivoDe(e));
        throw e;
      }
    },
    falla(rubro, lectura, motivo) {
      if (!cerrada) fallaron.push(`${rubro}.${lectura}:${motivo}`);
    },
    guardado(rubro, origen) {
      if (!cerrada) guardados[rubro] = origen ?? "otro";
    },
    cerrar() {
      if (cerrada) return;
      cerrada = true;
      escribir(JSON.stringify({ evento: "perfiles", pedido, desde, ms: reloj() - inicio, fallaron, lecturas_ms: tiempos, de_memoria: guardados }), fallaron.length > 0);
    },
  };
}

/** Lectura medida y con tope: si tarda más que `ms` o falla, null (la lectura sigue y deja su línea al llegar). */
export async function medirConTope<T>(medicion: Medicion, rubro: string, lectura: string, leer: () => Promise<T>, ms: number, incompleta?: (valor: T) => boolean): Promise<T | null> {
  const vencio = Symbol("tope");
  const pedido = medicion.medir(rubro, lectura, leer, incompleta).catch(() => null);
  const r = await conTope<T | null | typeof vencio>(pedido, ms, vencio);
  if (r !== vencio) return r;
  seguirDespues(pedido);
  medicion.falla(rubro, lectura, "tope");
  return null;
}
