import { esTablaFaltante } from "@/lib/base/falta-tabla";

/**
 * Resultados de la base sin errores tragados (19/12, plan de errores de Supabase, tanda 0).
 *
 * El cliente de Supabase no tira: devuelve `{ data, error }` y, si nadie mira `error`, una falla de la base
 * se lee como «no hay filas» o como un conteo de 0. En un tope o un freno eso es lo peor que puede pasar:
 * la línea sigue enviando porque cree que no envió nada. Estas funciones obligan a decidir qué hacer:
 *
 * - `exigir`: lanza `FallaDeBase` si hubo error; `null` sigue significando «no hay fila».
 * - `contar`: lanza ante un error o un conteo ausente; nunca convierte una falla en 0.
 * - `contarSiExiste`: igual que `contar`, pero si la tabla todavía no existe (migración sin aplicar) cuenta 0.
 * - `anotar`: para bitácoras; deja el error en el registro del servidor y nunca lanza.
 *
 * Se usan en lugar de `.throwOnError()` porque el error de la base no dice qué se estaba leyendo, los
 * clientes falsos de las pruebas no lo tienen y no deja tratar aparte la tabla faltante.
 */

/** Forma mínima del error que devuelve Supabase (PostgrestError o uno de prueba). */
export type ErrorBase = { message?: string; code?: string; details?: string | null; hint?: string | null } | null | undefined;

/** Texto fijo para el panel cuando un tope o un freno no se pudo leer: se frena y se vuelve a mirar en el próximo latido. */
export const DETALLE_SIN_LEER = "no se pudo leer la base, se reintenta en el próximo latido";

export class FallaDeBase extends Error {
  readonly contexto: string;
  readonly causa: { message?: string; code?: string };

  constructor(contexto: string, causa: { message?: string; code?: string }) {
    super(`${contexto}: ${causa.message ?? "error de la base"}`);
    this.name = "FallaDeBase";
    this.contexto = contexto;
    this.causa = { message: causa.message, code: causa.code };
  }

  /** Código de la base (por ejemplo XX000, 42P01 o PGRST205), si vino. */
  get codigo(): string | undefined {
    return this.causa.code;
  }
}

export function esFallaDeBase(e: unknown): e is FallaDeBase {
  return e instanceof FallaDeBase;
}

/** Devuelve `data` o lanza `FallaDeBase` con lo que se estaba haciendo. `null` sin error = no hay fila. */
export function exigir<T>(r: { data: T; error: ErrorBase }, contexto: string): T {
  if (r.error) throw new FallaDeBase(contexto, r.error);
  return r.data;
}

/** Conteo exacto o `FallaDeBase`. Un conteo ausente también es una falla: nunca se toma como 0. */
export function contar(r: { count: number | null; error: ErrorBase }, contexto: string): number {
  if (r.error) throw new FallaDeBase(contexto, r.error);
  if (typeof r.count !== "number" || !Number.isFinite(r.count)) {
    throw new FallaDeBase(contexto, { message: "la base no devolvió el conteo" });
  }
  return r.count;
}

/**
 * Como `contar`, pero una tabla que todavía no existe (42P01 o PGRST205: la migración no se aplicó) cuenta 0.
 * Cualquier otra falla lanza.
 */
export function contarSiExiste(r: { count: number | null; error: ErrorBase }, contexto: string): number {
  if (r.error && esTablaFaltante(r.error)) return 0;
  return contar(r, contexto);
}

/**
 * Para bitácoras y marcas que no deciden nada (registro de cambios, avisos, eventos): si la escritura falla,
 * queda en el registro del servidor con el contexto y se sigue. Nunca lanza. Devuelve si se guardó.
 */
export async function anotar(q: PromiseLike<{ error: ErrorBase }>, contexto: string): Promise<boolean> {
  try {
    const { error } = await q;
    if (!error) return true;
    console.error(`[base] ${contexto}: ${error.message ?? "error de la base"}${error.code ? ` (${error.code})` : ""}`);
    return false;
  } catch (e) {
    console.error(`[base] ${contexto}:`, (e as Error)?.message ?? e);
    return false;
  }
}
