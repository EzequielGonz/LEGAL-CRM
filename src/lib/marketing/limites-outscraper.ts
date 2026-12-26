/**
 * Marketing · tope diario de Outscraper para la búsqueda simple y el barrido de Captación (25/12). El mismo tope de
 * Extraer negocios (`limites_outscraper.por_dia`), leído en modo estricto: si no se puede leer, no se gasta.
 *
 * Primero se anota lo que se va a pedir y después se vuelve a mirar el tope, así dos pedidos a la vez no usan el mismo
 * cupo. Mientras tanto las filas quedan «ejecutando» con la marca `buscando_desde`: el latido no las corre y, si algo se
 * corta, la recuperación las cierra en error sin buscarlas.
 */
import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { anotar, exigir, FallaDeBase } from "@/lib/base/resultado";
import { ExtraccionError, leerLimites, usadosHoy } from "./extraer";
import { conReintento } from "./reintento";
import { MAX_POR_CONSULTA, textoTopeDiario } from "./venta";

const ahora = () => new Date().toISOString();

/** Negocios por búsqueda: entero entre 1 y el máximo que trae una consulta. */
export function cantidadPorBusqueda(pedida: unknown, porDefecto: number): number {
  return Math.min(Math.max(Math.floor(Number(pedida)) || porDefecto, 1), MAX_POR_CONSULTA);
}

const cambiarReserva = (reserva: string, campos: Record<string, unknown>) =>
  conReintento(() =>
    (createAdminClient().from("marketing_scrape_jobs") as any)
      .update(campos)
      .eq("result->>reserva", reserva)
      .eq("status", "ejecutando")
  );

/** Aparta el cupo del día para estas búsquedas y devuelve la reserva. Lanza `ExtraccionError` si no entran. */
export async function reservarBusquedas(input: { rubro: string; zonas: string[]; cantidad: number }): Promise<string> {
  const pedido = input.zonas.length * input.cantidad;
  const limites = await leerLimites({ estricto: true });
  const noEntra = (usados: number) => new ExtraccionError(`${textoTopeDiario(limites, usados)} Esta búsqueda pide hasta ${pedido}.`, 409);
  const usados = await usadosHoy();
  if (usados + pedido > limites.por_dia) throw noEntra(usados);

  const reserva = randomUUID();
  const desde = ahora();
  exigir(
    await createAdminClient()
      .from("marketing_scrape_jobs")
      .insert(input.zonas.map((zona) => ({ rubro: input.rubro, zona, cantidad: input.cantidad, status: "ejecutando", started_at: desde, result: { buscando_desde: desde, reserva } }))),
    "reservar las búsquedas"
  );
  try {
    const conEsta = await usadosHoy();
    if (conEsta > limites.por_dia) throw noEntra(conEsta - pedido);
  } catch (e) {
    await cancelarReserva(reserva, "No entró en el tope del día");
    throw e;
  }
  return reserva;
}

/** Suelta el cupo sin haber buscado nada. */
export async function cancelarReserva(reserva: string, motivo: string): Promise<void> {
  await anotar(cambiarReserva(reserva, { status: "cancelada", finished_at: ahora(), error: motivo }), "cancelar una reserva de búsquedas");
}

/** Barrido: pone en cola las búsquedas reservadas para que las corra el latido. */
export async function encolarReserva(reserva: string): Promise<void> {
  const { error } = await cambiarReserva(reserva, { status: "pendiente", started_at: null, result: null });
  if (!error) return;
  await cancelarReserva(reserva, "No se pudo poner en cola");
  throw new FallaDeBase("poner en cola las búsquedas", error);
}

/**
 * Búsqueda simple: cierra la reserva. `total` son los negocios que se pagaron. Con un error sin `result` queda la marca
 * de que se estaba buscando y `reservadosBarrido` decide si pudo cobrarse.
 */
export async function cerrarReserva(reserva: string, fin: { result: Record<string, unknown> & { total: number } } | { result?: undefined; error: string }): Promise<void> {
  await anotar(
    cambiarReserva(reserva, { finished_at: ahora(), ...(fin.result ? { status: "listo", result: fin.result } : { status: "error", error: fin.error.slice(0, 500) }) }),
    "cerrar una búsqueda simple"
  );
}
