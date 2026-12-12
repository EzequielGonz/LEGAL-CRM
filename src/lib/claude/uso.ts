/**
 * Uso de Claude (11/12, ORDENES 20). Funciones puras, sin red: armado de las
 * cifras del bloque «Uso» y lectura de la respuesta de costos de la
 * organización (Admin API de uso y costos). Sin identificadores de modelo.
 */

export const URL_USO_PLAN_MAX = "https://claude.ai/settings/usage";
export const NOTA_USO_PLAN_MAX = "Anthropic no permite leer ese uso desde afuera: se mira en claude.ai.";
export const VIGENCIA_COSTO_ORG_MS = 5 * 60_000;

export interface EntradaCifras {
  mesUsd: number;
  mensualUsd: number;
  medido: boolean;
}

export interface CifrasGasto {
  mesUsd: number;
  mensualUsd: number;
  /** 0 a 100, con un decimal. */
  porcentaje: number;
  /** Para la barra: nunca pasa de 100. */
  anchoBarra: number;
  restanteUsd: number;
  nivel: "libre" | "aviso" | "tope";
}

function redondear(n: number, d: number): number {
  const f = 10 ** d;
  return Math.round(n * f) / f;
}

/** Cifras del gasto de API del panel contra el tope mensual. Aviso desde el 80 %, tope desde el 100 %. */
export function armarCifrasGasto(e: EntradaCifras): CifrasGasto {
  const mensual = Number.isFinite(e.mensualUsd) && e.mensualUsd > 0 ? e.mensualUsd : 0;
  const mes = Number.isFinite(e.mesUsd) && e.mesUsd > 0 ? e.mesUsd : 0;
  const crudo = mensual > 0 ? (mes / mensual) * 100 : 0;
  return {
    mesUsd: redondear(mes, 2),
    mensualUsd: mensual,
    porcentaje: redondear(crudo, 1),
    anchoBarra: Math.min(100, Math.max(0, redondear(crudo, 1))),
    restanteUsd: redondear(Math.max(0, mensual - mes), 2),
    nivel: crudo >= 100 ? "tope" : crudo >= 80 ? "aviso" : "libre",
  };
}

export interface CostoOrganizacion {
  /** Total en dólares (no centavos). */
  totalUsd: number;
  moneda: string;
  /** Hasta cuándo hay datos completos (la API tarda unas horas), o null. */
  actualizadoHasta: string | null;
  filas: number;
}

/** Primer instante del mes (UTC), como pide la API de costos. */
export function inicioMesUtc(ahora: Date): string {
  return new Date(Date.UTC(ahora.getUTCFullYear(), ahora.getUTCMonth(), 1)).toISOString().replace(".000Z", "Z");
}

function aNumero(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/**
 * Lee una o más páginas de la respuesta de costos. Cada fila trae
 * `cost.amount` como texto decimal en CENTAVOS. Devuelve null si la forma no
 * es la esperada (para decirlo en una línea y no inventar un total).
 */
export function parsearCostoOrganizacion(paginas: unknown[]): CostoOrganizacion | null {
  if (!Array.isArray(paginas) || paginas.length === 0) return null;
  let centavos = 0;
  let filas = 0;
  let moneda = "USD";
  let actualizado: string | null = null;
  for (const p of paginas) {
    if (!p || typeof p !== "object" || !Array.isArray((p as any).data)) return null;
    const ref = (p as any).data_refreshed_at;
    if (typeof ref === "string" && ref && (!actualizado || ref < actualizado)) actualizado = ref;
    for (const f of (p as any).data as unknown[]) {
      const c = (f as any)?.cost;
      const monto = aNumero(c?.amount);
      if (monto === null) return null;
      if (typeof c?.currency === "string" && c.currency) moneda = c.currency;
      centavos += monto;
      filas += 1;
    }
  }
  return { totalUsd: redondear(centavos / 100, 2), moneda, actualizadoHasta: actualizado, filas };
}

/** Texto de una línea para el total de la organización. */
export function textoCostoOrganizacion(c: CostoOrganizacion): string {
  const total = c.totalUsd.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `Organización este mes: ${c.moneda === "USD" ? "USD " : `${c.moneda} `}${total}.`;
}

/** Resultado que la ruta devuelve a la pantalla (nunca incluye la clave). */
export type UsoOrganizacion =
  | { estado: "sin_clave" }
  | { estado: "ok"; costo: CostoOrganizacion; deCache: boolean }
  | { estado: "error"; motivo: string };

/** Mensaje corto y sin datos sensibles para un error de la API de costos. */
export function motivoErrorCostos(status: number | null): string {
  if (status === 401 || status === 403) return "La clave de administración no tiene permiso para leer los costos.";
  if (status === 404) return "La API de costos no está disponible para esta organización.";
  if (status === 429) return "La API de costos pidió esperar; reintentá en un rato.";
  if (status === null) return "No pude consultar los costos de la organización.";
  return `La API de costos respondió con error ${status}.`;
}
