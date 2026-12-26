/**
 * Ficha del pedido, lado servidor (25/12, migración 0721). Nunca lanza ni demora la respuesta: sin la tabla, Jarvis
 * anda igual y para seguir un pedido usa lo que manda el navegador, comprobado contra las propuestas guardadas.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { esTablaFaltante } from "@/lib/base/falta-tabla";
import { taparClaves, taparClavesProfundo } from "@/lib/seguridad/claves";
import type { PropuestaVista } from "@/lib/asistente/motor";
import { cerrarFicha, hechasAlSeguir, type FichaLeida, type PedidoDeSeguir } from "@/lib/jarvis/ficha";
import type { LoGuardado } from "@/lib/jarvis/relevo";
import { leerRestricciones, type Restriccion } from "@/lib/jarvis/restricciones";
import { conLimite } from "@/lib/jarvis/sin-ia";
import { LIMITE_TURNO_USD } from "@/lib/ia/gasto-turno";

const PLAZO_MS = 2_000;

function avisar(que: string, error: unknown) {
  if (!esTablaFaltante(error)) console.error(`[jarvis/ficha] No se pudo ${que}:`, (error as { message?: string } | null)?.message ?? error);
}

const tabla = () => createAdminClient().from("jarvis_pedidos" as any) as any;

/** Abre la ficha (o reabre la que se sigue, si es del mismo alcance). Devuelve si quedó guardada. */
export async function abrirFicha(o: { id: string; rubroId: string | null; objetivo: string; restricciones: Restriccion[]; sigue: boolean }): Promise<boolean> {
  const correr = async () => {
    const fila = { objetivo: taparClaves(o.objetivo).slice(0, 4000), restricciones: taparClavesProfundo(o.restricciones.map((r) => r.texto)), estado: "en_curso", limite_usd: LIMITE_TURNO_USD.claude, updated_at: new Date().toISOString() };
    if (o.sigue) {
      // El objetivo original no se pisa.
      let q = tabla().update({ restricciones: fila.restricciones, estado: "en_curso", updated_at: fila.updated_at }).eq("id", o.id);
      q = o.rubroId === null ? q.is("rubro_id", null) : q.eq("rubro_id", o.rubroId);
      const { data, error } = await q.select("id").maybeSingle();
      if (error) avisar("reabrir la ficha", error);
      if (data) return true;
      if (error) return false;
    }
    const { error } = await tabla().insert({ id: o.id, rubro_id: o.rubroId, ...fila });
    if (error) avisar("guardar la ficha", error);
    return !error;
  };
  return conLimite(correr(), PLAZO_MS, false);
}

/** Deja en la ficha en qué quedó el pedido. */
export async function guardarCierre(id: string, cierre: ReturnType<typeof cerrarFicha>): Promise<void> {
  const correr = async () => {
    const { error } = await tabla().update({ ...cierre, updated_at: new Date().toISOString() }).eq("id", id);
    if (error) avisar("cerrar la ficha", error);
  };
  await conLimite(correr(), PLAZO_MS, undefined);
}

async function leerFicha(id: string, rubroId: string | null): Promise<FichaLeida | null> {
  let q = tabla().select("objetivo, estado, restricciones, referencias").eq("id", id);
  // Rubros separados: la ficha de otro perfil no se abre desde acá.
  q = rubroId === null ? q.is("rubro_id", null) : q.eq("rubro_id", rubroId);
  const { data, error } = await q.maybeSingle();
  if (error) avisar("leer la ficha", error);
  if (!data) return null;
  const ref = data.referencias ?? {};
  const textos = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  return { objetivo: String(data.objetivo ?? ""), estado: data.estado, restricciones: leerRestricciones(data.restricciones), hechas: textos(ref.hechas), inciertas: textos(ref.inciertas), propuestas: textos(ref.propuestas), pedidos: Number(ref.pedidos) || 0, pedidosIds: textos(ref.pedidosIds) };
}

/** Lo que ya quedó hecho de un pedido que se sigue. Solo propuestas del mismo alcance (perfil o los cuatro). */
export async function cargarLoHecho<B>(s: PedidoDeSeguir, rubroId: string | null): Promise<{ guardado: LoGuardado<PropuestaVista, B>; restricciones: Restriccion[] }> {
  const ficha = await conLimite(leerFicha(s.id, rubroId), PLAZO_MS, null);
  const ids = [...new Set([...(ficha?.propuestas ?? []), ...s.propuestas])];
  let propuestas: PropuestaVista[] = [];
  if (ids.length > 0) {
    let q = (createAdminClient().from("asistente_acciones" as any) as any).select("id, tipo, titulo, resumen, estado, payload, rubro_id").in("id", ids);
    if (rubroId !== null) q = q.eq("rubro_id", rubroId);
    const { data, error } = await q;
    // Sin saber qué quedó hecho no se sigue: podría duplicarse.
    if (error) throw new Error("No pude leer lo que ya estaba guardado de este pedido.");
    propuestas = ((data ?? []) as any[]).map((p) => ({ id: p.id, tipo: p.tipo, titulo: p.titulo, resumen: p.resumen, estado: p.estado, detalle: p.payload, rubroId: p.rubro_id }));
  }
  return {
    guardado: { propuestas, enlaces: [], borradores: [], pedidos: Math.max(ficha?.pedidos ?? 0, s.pedidos), pedidosIds: ficha?.pedidosIds ?? [], hechas: hechasAlSeguir(ficha?.hechas ?? [], ficha?.inciertas ?? [], s.hechas), inciertas: [] },
    restricciones: ficha?.restricciones ?? [],
  };
}
