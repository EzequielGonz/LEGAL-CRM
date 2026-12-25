/**
 * Reserva de órdenes y candado del latido, lado servidor (25/12, etapa 2).
 *
 *  - `tomarLatido`: un latido a la vez, y uno solo por media hora del reloj aunque llamen dos (0722). Sin la tabla, el
 *    latido corre igual y lo que evita repetir es la reserva de cada orden.
 *  - `reservarOrden`: la fila de `cerebro_ordenes` (clave única, 0711) se toma ANTES de cumplir. Si no se puede
 *    reservar, la orden no se cumple. Una reserva que quedó a medias no se repite sola en el día.
 */
import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { anotar } from "@/lib/base/resultado";
import { esTablaFaltante } from "@/lib/base/falta-tabla";
import type { Orden } from "@/lib/cerebro/orquestador";
import { esEnvio, franjaDe, MINUTOS_LATIDO_COLGADO, TIPOS_DE_ENVIO } from "./reserva";

const db = () => createAdminClient() as any;

const REPETIDA = "23505";
/** Con esto empieza el resultado de una orden reservada que todavía no terminó. */
export const MARCA_RESERVA = "Reservada:";

export type TurnoDeLatido = { ok: true; id: string | null } | { ok: false; motivo: string };

export async function tomarLatido(origen: "cron" | "panel", ahora: Date): Promise<TurnoDeLatido> {
  const colgado = new Date(ahora.getTime() - MINUTOS_LATIDO_COLGADO * 60_000).toISOString();
  const cierre = await db().from("cerebro_latidos").update({ fin_at: ahora.toISOString(), nota: "Quedó colgado: se cerró solo." }).is("fin_at", null).lt("inicio_at", colgado);
  if (cierre.error) {
    if (esTablaFaltante(cierre.error)) return { ok: true, id: null };
    console.error("[cerebro/latido] no se pudo tomar el turno:", cierre.error.message);
    return { ok: false, motivo: "No se pudo comprobar si hay otro latido en marcha: por las dudas este no corre." };
  }
  const { data, error } = await db().from("cerebro_latidos").insert({ franja: origen === "cron" ? franjaDe(ahora) : `panel:${randomUUID()}`, origen, inicio_at: ahora.toISOString() }).select("id").single();
  if (!error && data?.id) return { ok: true, id: data.id };
  if (error?.code === REPETIDA) {
    return { ok: false, motivo: /franja/.test(String(error.message ?? "")) ? "El latido de esta media hora ya corrió." : "Ya hay un latido en marcha." };
  }
  console.error("[cerebro/latido] no se pudo tomar el turno:", error?.message);
  return { ok: false, motivo: "No se pudo comprobar si hay otro latido en marcha: por las dudas este no corre." };
}

export async function soltarLatido(id: string | null, nota: string): Promise<void> {
  if (!id) return;
  await anotar(db().from("cerebro_latidos").update({ fin_at: new Date().toISOString(), nota: nota.slice(0, 300) }).eq("id", id), "cerrar el latido");
}

export type Reserva = { ok: true; id: string } | { ok: false; motivo: string };

/** Columnas de una orden para guardar. */
export function filaDeOrden(o: Orden, quien: "cerebro" | "directorio", estado: string, resultado: string, referencia: string | null = null) {
  return {
    clave: o.clave.slice(0, 200),
    tipo: o.tipo,
    organo: o.organo,
    rubro: o.rubro,
    rango: Math.max(0, Math.min(9, o.rango)),
    gravedad: o.gravedad,
    titulo: o.titulo.slice(0, 200),
    motivo: o.motivo.slice(0, 1500),
    costo_ia_usd: Math.max(0, Number(o.costo.iaUsd.toFixed(4))),
    envios: Math.max(0, o.costo.envios),
    necesita_directorio: o.necesitaDirectorio,
    quien,
    estado,
    resultado: resultado.slice(0, 1500),
    referencia: referencia?.slice(0, 200) ?? null,
    updated_at: new Date().toISOString(),
  };
}

/**
 * Toma la orden para cumplirla. Solo se puede tomar una orden nueva o una que se había frenado: si otro latido ya la
 * tiene, o ya se cumplió, devuelve que no. En los envíos, además, no puede haber otro envío del mismo rubro a medio
 * hacer (los dos salen del mismo cupo del día).
 */
export async function reservarOrden(o: Orden, quien: "cerebro" | "directorio", ahora: Date): Promise<Reserva> {
  const sinReserva = "No se pudo reservar la orden: por las dudas no se cumple.";
  try {
    const fila = filaDeOrden(o, quien, "aprobada", `${MARCA_RESERVA} se está cumpliendo.`);
    let id: string | null = null;
    const alta = await db().from("cerebro_ordenes").insert(fila).select("id").single();
    if (!alta.error) id = alta.data?.id ?? null;
    else if (alta.error.code === REPETIDA) {
      const toma = await db().from("cerebro_ordenes").update(fila).eq("clave", fila.clave).eq("estado", "rechazada").select("id");
      if (toma.error) return { ok: false, motivo: sinReserva };
      id = toma.data?.[0]?.id ?? null;
      if (!id) return { ok: false, motivo: "Otro latido ya tomó esta orden: no se repite." };
    }
    if (!id) return { ok: false, motivo: sinReserva };
    if (esEnvio(o) && o.rubro) {
      const desde = new Date(ahora.getTime() - 2 * MINUTOS_LATIDO_COLGADO * 60_000).toISOString();
      const otras = await db().from("cerebro_ordenes").select("id").eq("rubro", o.rubro).in("tipo", TIPOS_DE_ENVIO as string[]).eq("estado", "aprobada").gte("updated_at", desde).neq("id", id).limit(1);
      if (otras.error || (otras.data ?? []).length) {
        const motivo = otras.error ? sinReserva : "Hay otro envío de este rubro a medio hacer: se vuelve a decidir en el próximo latido.";
        await cerrarOrden(id, "rechazada", motivo);
        return { ok: false, motivo };
      }
    }
    return { ok: true, id };
  } catch (e) {
    console.error("[cerebro/latido] reserva:", (e as Error)?.message ?? e);
    return { ok: false, motivo: sinReserva };
  }
}

/** Escribe cómo terminó una orden reservada. Si falla, queda reservada: no se repite sola. */
export async function cerrarOrden(id: string, estado: string, resultado: string, referencia: string | null = null): Promise<boolean> {
  return anotar(
    db().from("cerebro_ordenes").update({ estado, resultado: resultado.slice(0, 1500), referencia: referencia?.slice(0, 200) ?? null, updated_at: new Date().toISOString() }).eq("id", id).eq("estado", "aprobada"),
    "cerrar la orden reservada"
  );
}

/** Reservas de hoy que quedaron sin terminar: alguien las tiene que mirar. null = no se pudo leer. */
export async function reservasAMedias(inicioDia: string, ahora: Date): Promise<{ titulo: string }[] | null> {
  const viejas = new Date(ahora.getTime() - 2 * MINUTOS_LATIDO_COLGADO * 60_000).toISOString();
  const { data, error } = await db().from("cerebro_ordenes").select("titulo").eq("estado", "aprobada").like("resultado", `${MARCA_RESERVA}%`).gte("created_at", inicioDia).lt("updated_at", viejas).limit(20);
  if (error) return null;
  return (data ?? []) as { titulo: string }[];
}
