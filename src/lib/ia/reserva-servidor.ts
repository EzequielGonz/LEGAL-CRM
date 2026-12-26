/**
 * Reservar el gasto antes de llamar a un modelo y conciliarlo después (25/12, plan página 19: REL-9). Lado servidor.
 *
 * Con la migración 0721 la reserva es de la base (dos servidores a la vez no se pasan del tope) y queda anotado el
 * costo real por negocio y tarea (REL-10). Sin ella, la reserva vive en la memoria de esta instancia: el panel anda
 * igual que antes, con un freno más. Reservar no gasta: el registro del gasto sigue siendo el de cada proveedor.
 */
import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { esFuncionFaltante, esTablaFaltante } from "@/lib/base/falta-tabla";
import { CONFIG_PRESUPUESTO_POR_DEFECTO, inicioDeMesArgentina } from "@/lib/presupuesto/reglas";
import { leerGastoClaude, leerGastoGeminiConCache, vaciarCachePresupuestoClaude } from "@/lib/presupuesto/servidor";
import { crearContadorTurno, crearReservasLocales, estimarTurnoUsd, LIMITE_TURNO_USD, nombreDeProveedor, TopeDeGastoError, type ContadorTurno, type PrecioPorMillon, type ProveedorGasto } from "@/lib/ia/gasto-turno";

const locales = crearReservasLocales();
const PRECIO_GEMINI_POR_DEFECTO: PrecioPorMillon = { entradaMillon: CONFIG_PRESUPUESTO_POR_DEFECTO.precioEntradaMillon, salidaMillon: CONFIG_PRESUPUESTO_POR_DEFECTO.precioSalidaMillon };

export interface Reserva {
  id: string;
  proveedor: ProveedorGasto;
  /** Lo que queda del mes contando esta reserva; null si el freno está apagado o no se pudo medir (solo Gemini en vivo). */
  restanteMesUsd: number | null;
  /** Precio por millón de Gemini (el de Claude viene con el modelo). */
  precio: PrecioPorMillon | null;
  enBase: boolean;
}

/** Separables para las pruebas: sin base ni red. */
export interface DepsReserva {
  medir: (p: ProveedorGasto, ahora: Date) => Promise<{ gastadoUsd: number; topeUsd: number | null; precio: PrecioPorMillon }>;
  /** true/false = la base decidió; null = la 0721 todavía no está. */
  reservarEnBase: (f: { id: string; proveedor: ProveedorGasto; origen: string; rubroId: string | null; usd: number; gastadoUsd: number; topeUsd: number | null; desdeMes: string }) => Promise<boolean | null>;
  cerrarEnBase: (id: string, realUsd: number | null) => Promise<void>;
}

const DEPS: DepsReserva = {
  medir: async (p, ahora) => {
    if (p === "claude") {
      const { config, mesUsd } = await leerGastoClaude(ahora);
      return { gastadoUsd: mesUsd, topeUsd: config.frenar ? config.mensualUsd : null, precio: { entradaMillon: config.precioEntradaMillon, salidaMillon: config.precioSalidaMillon } };
    }
    // Sin registro de gasto no se puede medir: nunca se lo toma por el de Gemini.
    if (p !== "gemini") throw new Error(`Sin registro de gasto para ${p}`);
    const { config, gasto } = await leerGastoGeminiConCache(ahora);
    return { gastadoUsd: gasto.mesUsd, topeUsd: config.frenar ? config.mensualUsd : null, precio: { entradaMillon: config.precioEntradaMillon, salidaMillon: config.precioSalidaMillon } };
  },
  reservarEnBase: async (f) => {
    // La 0721 solo admite estos dos; con otro, la reserva queda en memoria.
    if (f.proveedor !== "gemini" && f.proveedor !== "claude") return null;
    const { data, error } = await (createAdminClient() as any).rpc("ia_reservar_gasto", {
      p_id: f.id,
      p_proveedor: f.proveedor,
      p_origen: f.origen,
      p_rubro_id: f.rubroId,
      p_usd: f.usd,
      p_gastado_usd: f.gastadoUsd,
      p_tope_usd: f.topeUsd,
      p_desde_mes: f.desdeMes,
    });
    // Solo un sí o un no es una decisión de la base; con cualquier otra respuesta decide la reserva de esta instancia.
    if (!error) return typeof data === "boolean" ? data : null;
    if (!esFuncionFaltante(error) && !esTablaFaltante(error)) console.error("[ia/reserva] No se pudo reservar en la base; sigue la reserva de esta instancia:", error.message);
    return null;
  },
  cerrarEnBase: async (id, realUsd) => {
    const { error } = await (createAdminClient() as any).rpc("ia_conciliar_gasto", { p_id: id, p_real_usd: realUsd });
    if (error) console.error("[ia/reserva] No se pudo conciliar una reserva (vence sola a los 10 minutos):", error.message);
  },
};

/**
 * Reserva `usd` para un turno. Lanza `TopeDeGastoError` si no entra en el mes. Claude sin medir no corre (como
 * siempre); Gemini con una persona esperando sigue el criterio de su tope, que ya se consultó antes.
 */
export async function reservarGasto(o: { proveedor: ProveedorGasto; origen: string; rubroId?: string | null; usd: (precio: PrecioPorMillon) => number }, ahora: Date = new Date(), deps: DepsReserva = DEPS): Promise<Reserva> {
  const id = randomUUID();
  let m: Awaited<ReturnType<DepsReserva["medir"]>>;
  try {
    m = await deps.medir(o.proveedor, ahora);
  } catch (err) {
    if (o.proveedor !== "gemini") throw new TopeDeGastoError(o.proveedor, "mes", `No pude medir el gasto de ${nombreDeProveedor(o.proveedor)}: no se usa hasta poder medirlo.`);
    console.error("[ia/reserva] Sin medir el gasto de Gemini; decide su tope en vivo:", (err as Error)?.message ?? err);
    return { id, proveedor: o.proveedor, restanteMesUsd: null, precio: null, enBase: false };
  }
  const usd = o.usd(m.precio);
  const t = ahora.getTime();
  const lleno = () => new TopeDeGastoError(o.proveedor, "mes", `Lo que queda del tope del mes de ${nombreDeProveedor(o.proveedor)} no alcanza para este pedido.`);
  if (!locales.reservar(id, o.proveedor, usd, m, t)) throw lleno();
  const enBase = await deps.reservarEnBase({ id, proveedor: o.proveedor, origen: o.origen, rubroId: o.rubroId ?? null, usd, gastadoUsd: m.gastadoUsd, topeUsd: m.topeUsd, desdeMes: inicioDeMesArgentina(ahora).toISOString() }).catch(() => null);
  if (enBase === false) {
    locales.cerrar(id);
    throw lleno();
  }
  const otras = locales.activoUsd(o.proveedor, t) - usd;
  return { id, proveedor: o.proveedor, restanteMesUsd: m.topeUsd === null ? null : Math.max(0, m.topeUsd - m.gastadoUsd - Math.max(0, otras)), precio: m.precio, enBase: enBase === true };
}

/** Cierra la reserva con el costo real (null si no se supo: queda anotada como incierta). Nunca lanza. */
export async function conciliarGasto(r: Reserva, realUsd: number | null, deps: DepsReserva = DEPS): Promise<void> {
  locales.cerrar(r.id);
  // El próximo pedido vuelve a medir: el gasto recién anotado tiene que verse.
  if (r.proveedor === "claude") vaciarCachePresupuestoClaude();
  if (!r.enBase) return;
  await deps.cerrarEnBase(r.id, realUsd).catch((e) => console.error("[ia/reserva] No se pudo conciliar:", (e as Error)?.message ?? e));
}

export interface GastoDeTurno {
  contador: ContadorTurno;
  /** Cierra la reserva. `seSabe` false: no se pudo sumar el uso; el gasto queda igual en el registro del proveedor. */
  cerrar(seSabe: boolean): Promise<void>;
}

/** Reserva para una charla con herramientas y abre su contador. Lanza `TopeDeGastoError` si no entra. */
export async function abrirGastoDeTurno(o: { proveedor: ProveedorGasto; origen: string; rubroId?: string | null; caracteres: number; precio?: PrecioPorMillon }, ahora: Date = new Date(), deps: DepsReserva = DEPS): Promise<GastoDeTurno> {
  const limiteUsd = LIMITE_TURNO_USD[o.proveedor];
  const r = await reservarGasto({ proveedor: o.proveedor, origen: o.origen, rubroId: o.rubroId, usd: (p) => estimarTurnoUsd(o.caracteres, o.precio ?? p, limiteUsd) }, ahora, deps);
  const contador = crearContadorTurno({ proveedor: o.proveedor, precio: o.precio ?? r.precio ?? PRECIO_GEMINI_POR_DEFECTO, limiteUsd, restanteMesUsd: r.restanteMesUsd });
  return { contador, cerrar: (seSabe) => conciliarGasto(r, seSabe ? contador.totalUsd() : null, deps) };
}
