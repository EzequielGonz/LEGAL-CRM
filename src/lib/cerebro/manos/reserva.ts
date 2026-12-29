/**
 * Que nada corra dos veces (25/12, etapa 2). Reglas puras de la reserva y de la confirmación.
 *
 * Una orden con efecto se reserva en la base antes de cumplirla. Lo que se aprobó vale para esa línea, esa cantidad de
 * personas y por pocos minutos: si algo de eso cambia, la aprobación no sirve más y se vuelve a decidir.
 */
import { createHash } from "node:crypto";
import type { Orden, TipoOrden } from "@/lib/cerebro/orquestador";

/** Órdenes que salen hacia afuera: mandan mensajes o publican. */
export const TIPOS_CON_EFECTO: readonly TipoOrden[] = ["recontactar", "lanzar_campana", "publicar_en_redes"];
export const TIPOS_DE_ENVIO: readonly TipoOrden[] = ["recontactar", "lanzar_campana"];

export const tieneEfecto = (o: Pick<Orden, "tipo">) => TIPOS_CON_EFECTO.includes(o.tipo);
export const esEnvio = (o: Pick<Orden, "tipo">) => TIPOS_DE_ENVIO.includes(o.tipo);

/** Minutos que vale una aprobación (del directorio o de la persona). */
export const MINUTOS_CONFIRMACION = 10;
/** Un latido en marcha hace más de esto quedó colgado (la función dura 5 minutos como mucho). */
export const MINUTOS_LATIDO_COLGADO = 6;

/** La media hora del reloj: los dos relojes que llaman en el mismo minuto caen en la misma. */
export function franjaDe(ahora: Date): string {
  const media = 30 * 60_000;
  return `reloj:${new Date(Math.floor(ahora.getTime() / media) * media).toISOString()}`;
}

/** Motivo si la aprobación no tiene fecha o ya pasó su plazo; null = sigue valiendo. */
export function aprobacionVencida(aprobadaAt: string | undefined, ahora: Date): string | null {
  const edad = ahora.getTime() - (aprobadaAt ? Date.parse(aprobadaAt) : NaN);
  // Sin fecha, `edad` es NaN y la comparación da falso: cuenta como vencida.
  return edad <= MINUTOS_CONFIRMACION * 60_000 && edad >= -60_000 ? null : "La aprobación venció: se vuelve a decidir con los datos de ahora.";
}

/** Lo aprobado contra lo que se está por hacer. null = sigue valiendo. */
export function problemaDeConfirmacion(
  aprobado: { aprobadaAt?: string; lineaId?: string; cantidad?: number },
  real: { lineaId: string; destinatarios: number },
  ahora: Date
): string | null {
  const vencida = aprobacionVencida(aprobado.aprobadaAt, ahora);
  if (vencida) return vencida;
  if (!aprobado.lineaId || aprobado.lineaId !== real.lineaId) return "Cambió la línea después de aprobarla: se vuelve a decidir.";
  if (!Number.isInteger(aprobado.cantidad) || (aprobado.cantidad as number) < 1) return "La orden no dice para cuántas personas se aprobó: no sale.";
  // Se aprueba «hasta N»: los filtros pueden sacar gente, nunca sumarla.
  if (real.destinatarios > (aprobado.cantidad as number)) return `Se aprobó para ${aprobado.cantidad} personas y ahora serían ${real.destinatarios}: se vuelve a decidir.`;
  return null;
}

// --- Confirmación de la persona (botón «Correr un turno ahora») ------------------------------------------------------

export interface SalidaPrevista {
  clave: string;
  titulo: string;
  rubro: string | null;
  linea: string | null;
  cantidad: number;
  /** Costo de IA en dólares; el de Meta por mensaje no se estima. */
  iaUsd: number;
  nota: string;
}

export interface PreviaLatido {
  salidas: SalidaPrevista[];
  venceAt: string;
  huella: string;
}

/** Huella de lo que se muestra: destino, línea, cantidad, costo y vencimiento. Si algo cambia, cambia la huella. */
export function huellaDe(salidas: readonly SalidaPrevista[], venceAt: string): string {
  const filas = salidas.map((s) => [s.clave, s.rubro, s.linea, s.cantidad, s.iaUsd]).sort((a, b) => (String(a[0]) < String(b[0]) ? -1 : 1));
  return createHash("sha256").update(JSON.stringify([filas, venceAt])).digest("hex").slice(0, 40);
}

export function armarPrevia(salidas: SalidaPrevista[], ahora: Date): PreviaLatido {
  const venceAt = new Date(ahora.getTime() + MINUTOS_CONFIRMACION * 60_000).toISOString();
  return { salidas, venceAt, huella: huellaDe(salidas, venceAt) };
}

export interface Confirmacion {
  huella: string;
  venceAt: string;
}

export function leerConfirmacion(cuerpo: unknown): Confirmacion | null {
  const c = (cuerpo as { confirmacion?: { huella?: unknown; venceAt?: unknown } } | null)?.confirmacion;
  return c && typeof c.huella === "string" && typeof c.venceAt === "string" ? { huella: c.huella, venceAt: c.venceAt } : null;
}

/** ¿Lo que la persona confirmó es exactamente lo que saldría ahora? */
export function confirmacionSirve(c: Confirmacion | null | undefined, salidas: readonly SalidaPrevista[], ahora: Date): boolean {
  if (!c) return false;
  const falta = Date.parse(c.venceAt) - ahora.getTime();
  if (!(falta > 0) || falta > MINUTOS_CONFIRMACION * 60_000) return false;
  return c.huella === huellaDe(salidas, c.venceAt);
}
