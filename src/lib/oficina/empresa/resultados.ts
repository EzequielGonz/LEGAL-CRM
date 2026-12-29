/**
 * Plata (12/12, pedido del dueño): «que me ayuden y tambien me hagan ganar plata, sino es pura decoracion».
 *
 * Tablero de resultados por rubro y semana: captados, derivados y ventas cerradas. Qué acción de la empresa
 * los movió se mide contra el grupo de control con `aprendizaje()` del arnés. Con eso la empresa prioriza
 * sus tareas por clientes esperados.
 *
 * Sin inventar cifras: si un dato no se mide, dice «sin medir» (nunca 0 en su lugar).
 *  - Captados: `opportunities.capture_state = 'captado'` con `captured_at`.
 *  - Derivados: `derivation_state = 'derivado'` con `derived_at`.
 *  - Ventas cerradas: `post_derivation_state = 'operacion_concretada'` con `post_derivation_at`. Solo cuentan
 *    como medidas en un rubro donde alguien ya carga el resultado de las derivaciones; si nadie lo carga,
 *    «sin medir».
 *
 * Puro: sin base ni red.
 */
import type { Slug } from "@/lib/alcance";
import { aprendizaje, type Grupo, type Veredicto } from "./arnes";
import { PRIORIDAD_RUBRO, PRIORIDAD_PANEL } from "./director";

export const SIN_MEDIR = "sin medir" as const;
export type Cifra = number | typeof SIN_MEDIR;

export type Indicador = "captados" | "derivados" | "ventas";
export const INDICADORES: readonly Indicador[] = ["captados", "derivados", "ventas"];
export const NOMBRE_INDICADOR: Record<Indicador, string> = { captados: "Captados", derivados: "Derivados", ventas: "Ventas cerradas" };

/** Una venta pesa más que un captado al priorizar (una venta es plata; un captado, una posibilidad). */
export const PESO_VENTA = 3;

// --- Semanas -------------------------------------------------------------------------------------

const DESFASE_AR_MS = -3 * 60 * 60_000;
const DIA_MS = 24 * 60 * 60_000;

/** Lunes (fecha argentina, AAAA-MM-DD) de la semana de `fecha`. */
export function semanaDe(fecha: Date | string): string {
  const d = new Date(typeof fecha === "string" ? fecha : fecha.getTime());
  const local = new Date(d.getTime() + DESFASE_AR_MS);
  const dow = (local.getUTCDay() + 6) % 7; // 0 = lunes
  const lunes = new Date(local.getTime() - dow * DIA_MS);
  return lunes.toISOString().slice(0, 10);
}

/** Las últimas `n` semanas, de la más vieja a la actual. */
export function ultimasSemanas(ahora: Date, n: number): string[] {
  const actual = semanaDe(ahora);
  const base = new Date(`${actual}T12:00:00Z`).getTime();
  return Array.from({ length: Math.max(0, n) }, (_, i) => new Date(base - (n - 1 - i) * 7 * DIA_MS).toISOString().slice(0, 10));
}

// --- Tablero -------------------------------------------------------------------------------------

export interface Evento {
  rubro: Slug;
  indicador: Indicador;
  at: string;
}

export interface FilaTablero {
  rubro: Slug;
  semana: string;
  captados: Cifra;
  derivados: Cifra;
  ventas: Cifra;
}

/**
 * Arma el tablero. `medidos` dice qué indicador se mide en cada rubro: si no se mide, toda la columna de
 * ese rubro dice «sin medir»; si se mide, una semana sin eventos es un 0 real.
 */
export function armarTablero(i: { eventos: readonly Evento[]; semanas: readonly string[]; rubros: readonly Slug[]; medidos: (rubro: Slug, indicador: Indicador) => boolean }): FilaTablero[] {
  const cuenta = new Map<string, number>();
  const clave = (r: Slug, s: string, ind: Indicador) => `${r}|${s}|${ind}`;
  const semanas = new Set(i.semanas);
  for (const e of i.eventos) {
    const s = semanaDe(e.at);
    if (!semanas.has(s)) continue;
    const k = clave(e.rubro, s, e.indicador);
    cuenta.set(k, (cuenta.get(k) ?? 0) + 1);
  }
  const filas: FilaTablero[] = [];
  for (const r of i.rubros) {
    for (const s of i.semanas) {
      const cifra = (ind: Indicador): Cifra => (i.medidos(r, ind) ? cuenta.get(clave(r, s, ind)) ?? 0 : SIN_MEDIR);
      filas.push({ rubro: r, semana: s, captados: cifra("captados"), derivados: cifra("derivados"), ventas: cifra("ventas") });
    }
  }
  return filas;
}

export function textoCifra(c: Cifra): string {
  return c === SIN_MEDIR ? "sin medir" : String(c);
}

/** Suma de una columna; si alguna fila no se mide, el total tampoco. */
export function totalDe(filas: readonly FilaTablero[], ind: Indicador): Cifra {
  let total = 0;
  for (const f of filas) {
    const v = f[ind];
    if (v === SIN_MEDIR) return SIN_MEDIR;
    total += v;
  }
  return total;
}

// --- Qué acción movió los números (contra el grupo de control) ------------------------------------

export interface AccionMedida {
  /** Id de la ejecución o de la orden. */
  id: string;
  rubro: Slug;
  /** Tipo de acción (lanzar_campana, recontactar…). */
  accion: string;
  titulo: string;
  tratado: Grupo;
  control: Grupo;
  /** Ventas cerradas en cada grupo, si se miden (null = sin medir). */
  ventasTratado?: number | null;
  ventasControl?: number | null;
}

export interface Atribucion {
  id: string;
  rubro: Slug;
  accion: string;
  titulo: string;
  veredicto: Veredicto;
  /** Captados de más por persona tratada frente al control (null = sin medir). */
  diferencia: number | null;
  /** Captados atribuibles a la acción (diferencia × personas tratadas), o «sin medir». */
  captadosDeMas: Cifra;
  ventasDeMas: Cifra;
  texto: string;
}

export function atribuir(a: AccionMedida): Atribucion {
  const { veredicto, diferencia } = aprendizaje(a.tratado, a.control);
  const captadosDeMas: Cifra = diferencia === null ? SIN_MEDIR : Math.round(diferencia * a.tratado.personas * 10) / 10;
  let ventasDeMas: Cifra = SIN_MEDIR;
  if (diferencia !== null && typeof a.ventasTratado === "number" && typeof a.ventasControl === "number" && a.control.personas > 0) {
    const dv = a.ventasTratado / a.tratado.personas - a.ventasControl / a.control.personas;
    ventasDeMas = Math.round(dv * a.tratado.personas * 10) / 10;
  }
  const texto =
    veredicto === "sin_datos"
      ? `${a.titulo}: sin medir (hacen falta 30 personas por grupo).`
      : veredicto === "funciona"
        ? `${a.titulo}: funciona, ${textoCifra(captadosDeMas)} captados de más frente al control.`
        : `${a.titulo}: no mueve captados frente al control.`;
  return { id: a.id, rubro: a.rubro, accion: a.accion, titulo: a.titulo, veredicto, diferencia, captadosDeMas, ventasDeMas, texto };
}

// --- Prioridad por plata --------------------------------------------------------------------------

/**
 * Clientes esperados de hacer `accion` en `rubro`, según lo que ya se midió: promedio de captados de más
 * (y ventas de más, con su peso) de las acciones iguales que ya tienen veredicto. Sin historia: 0 (no se
 * inventa) y el orden lo decide la prioridad del rubro.
 */
export function valorEsperado(rubro: Slug | null, accion: string, historial: readonly Atribucion[]): number {
  const iguales = historial.filter((h) => h.accion === accion && (rubro === null || h.rubro === rubro) && h.veredicto !== "sin_datos");
  if (!iguales.length) return 0;
  let suma = 0;
  for (const h of iguales) {
    const c = typeof h.captadosDeMas === "number" ? h.captadosDeMas : 0;
    const v = typeof h.ventasDeMas === "number" ? h.ventasDeMas : 0;
    suma += Math.max(0, c) + PESO_VENTA * Math.max(0, v);
  }
  return Math.round((suma / iguales.length) * 100) / 100;
}

export interface TareaPriorizable {
  clave: string;
  rubro: Slug | null;
  accion: string;
  gravedad?: number;
}

/**
 * Orden de la empresa: primero lo que más clientes trae (valor esperado), después la prioridad del rubro de
 * los dueños (VITA, Marketing, Coberturas y Autos, panel) y después la gravedad.
 */
export function priorizarPorPlata<T extends TareaPriorizable>(tareas: readonly T[], historial: readonly Atribucion[]): (T & { valorEsperado: number; rango: number })[] {
  return tareas
    .map((t) => ({ ...t, valorEsperado: valorEsperado(t.rubro, t.accion, historial), rango: t.rubro ? PRIORIDAD_RUBRO[t.rubro] : PRIORIDAD_PANEL }))
    .sort((a, b) => b.valorEsperado - a.valorEsperado || a.rango - b.rango || (b.gravedad ?? 0) - (a.gravedad ?? 0) || (a.clave < b.clave ? -1 : a.clave > b.clave ? 1 : 0));
}
