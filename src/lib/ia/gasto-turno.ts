/**
 * Gasto de un turno de IA (25/12, plan página 19: REL-9 y REL-10). Puro: sin red, sin base y sin reloj.
 *
 * El tope del mes se miraba antes de llamar y el gasto se anotaba al final: en el medio, un turno con muchas vueltas
 * (o dos turnos a la vez) podía pasarse sin que nadie lo viera. Acá se estima antes, se suma en cada vuelta y se
 * compara contra el límite del turno y lo que queda del mes. Un dato del tope que falta nunca se lee como «hay margen».
 */
import { EJECUTORES, ejecutorPorId } from "@/lib/ia/registro";

/** El identificador del proveedor en el registro («gemini», «claude», «compatible»). */
export type ProveedorGasto = string;

export interface PrecioPorMillon {
  entradaMillon: number;
  salidaMillon: number;
}

/** Límite de un turno en USD. No sube ningún tope: es un freno más, adentro del tope del mes de cada proveedor. */
export const LIMITE_TURNO_USD: Record<ProveedorGasto, number> = Object.fromEntries(EJECUTORES.filter((e) => e.tipo === "api").map((e) => [e.id, e.topeUsdPorPedido]));

export const nombreDeProveedor = (p: ProveedorGasto) => ejecutorPorId(p)?.nombre ?? p;

/** Vueltas y salida típicas de una charla con herramientas: con eso se estima la reserva. */
const VUELTAS_ESTIMADAS = 3;
const SALIDA_ESTIMADA = 1_500;

const positivo = (n: number) => (Number.isFinite(n) && n > 0 ? n : 0);
const redondo = (usd: number) => Math.round(usd * 1_000_000) / 1_000_000;

/** El turno se frenó por plata: el nombre lo reconocen el respaldo («tope») y la respuesta por reglas. */
export class TopeDeGastoError extends Error {
  readonly proveedor: ProveedorGasto;
  readonly alcance: "turno" | "mes";
  constructor(proveedor: ProveedorGasto, alcance: "turno" | "mes", detalle: string) {
    super(detalle);
    this.name = "TopeDeGastoError";
    this.proveedor = proveedor;
    this.alcance = alcance;
  }
}

/** Costo en USD de unos tokens. Pura. */
export function costoUsd(t: { entrada: number; salida: number }, p: PrecioPorMillon): number {
  return redondo((positivo(t.entrada) * positivo(p.entradaMillon) + positivo(t.salida) * positivo(p.salidaMillon)) / 1_000_000);
}

/** Cuánto reservar para un turno con herramientas, por el largo del contexto (~4 caracteres por token). Nunca más que el límite del turno. Pura. */
export function estimarTurnoUsd(caracteres: number, p: PrecioPorMillon, limiteUsd: number): number {
  const entrada = Math.ceil(positivo(caracteres) / 4) * VUELTAS_ESTIMADAS;
  return redondo(Math.min(limiteUsd, Math.max(0.001, costoUsd({ entrada, salida: SALIDA_ESTIMADA * VUELTAS_ESTIMADAS }, p))));
}

export interface MargenDelMes {
  gastadoUsd: number;
  /** Reservado por otros turnos que todavía no terminaron. */
  reservadoUsd: number;
  /** Tope del mes; null si el dueño apagó el freno. */
  topeUsd: number | null;
}

/** ¿Entra esta reserva en lo que queda del mes? Un número ilegible no entra. Pura. */
export function cabeEnElMes(pedidoUsd: number, m: MargenDelMes): boolean {
  if (m.topeUsd === null) return true;
  const total = m.gastadoUsd + m.reservadoUsd + pedidoUsd;
  return Number.isFinite(total) && total <= m.topeUsd;
}

export interface ContadorTurno {
  /** Suma el uso de una vuelta. */
  sumar(uso: { entrada: number; salida: number }): void;
  sumarUsd(usd: number): void;
  totalUsd(): number;
  /** Error si otra vuelta ya no corresponde; null si se puede seguir. */
  frenar(): TopeDeGastoError | null;
}

/** Lleva el gasto del turno en curso, vuelta por vuelta. `restanteMesUsd` null = sin freno mensual. */
export function crearContadorTurno(o: { proveedor: ProveedorGasto; precio: PrecioPorMillon; limiteUsd: number; restanteMesUsd: number | null }): ContadorTurno {
  let total = 0;
  const nombre = nombreDeProveedor(o.proveedor);
  return {
    sumar: (u) => {
      total += costoUsd(u, o.precio);
    },
    sumarUsd: (usd) => {
      total += positivo(usd);
    },
    totalUsd: () => redondo(total),
    frenar: () => {
      if (o.restanteMesUsd !== null && !(total < o.restanteMesUsd)) return new TopeDeGastoError(o.proveedor, "mes", `Con este pedido ${nombre} llegó al tope de gasto del mes.`);
      if (total >= o.limiteUsd) return new TopeDeGastoError(o.proveedor, "turno", `El pedido llegó al límite de gasto de una sola respuesta de ${nombre}.`);
      return null;
    },
  };
}

// ---------------------------------------------------------------------------
// Reservas en la memoria de la instancia: respaldo mientras la 0721 no esté aplicada
// ---------------------------------------------------------------------------

/** Una reserva que nadie cerró (el servidor se cortó) deja de contar a los 10 minutos. Igual que en la 0721. */
export const VENCE_RESERVA_MS = 10 * 60_000;

export interface ReservasLocales {
  reservar(id: string, proveedor: ProveedorGasto, usd: number, m: Omit<MargenDelMes, "reservadoUsd">, ahora: number): boolean;
  cerrar(id: string): void;
  activoUsd(proveedor: ProveedorGasto, ahora: number): number;
}

export function crearReservasLocales(): ReservasLocales {
  const vivas = new Map<string, { proveedor: ProveedorGasto; usd: number; vence: number }>();
  const activoUsd = (proveedor: ProveedorGasto, ahora: number) => {
    let t = 0;
    for (const [id, r] of vivas) {
      if (r.vence <= ahora) vivas.delete(id);
      else if (r.proveedor === proveedor) t += r.usd;
    }
    return redondo(t);
  };
  return {
    activoUsd,
    cerrar: (id) => void vivas.delete(id),
    reservar: (id, proveedor, usd, m, ahora) => {
      // La misma reserva pedida dos veces no se suma dos veces.
      if (vivas.has(id)) return true;
      if (!cabeEnElMes(usd, { ...m, reservadoUsd: activoUsd(proveedor, ahora) })) return false;
      vivas.set(id, { proveedor, usd, vence: ahora + VENCE_RESERVA_MS });
      return true;
    },
  };
}
