import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { createAdminClient } from "@/lib/supabase/admin";
import { bibliotecaRoles } from "@/lib/laboratorio/servicio";
import { pedidoEsDelRubro, nombresViejosDelPerfil } from "@/lib/agentes/rubro";
import { soloDelPerfil } from "../_comun";

export const dynamic = "force-dynamic";

/**
 * 05/12 · Cifras reales del bot de un perfil para el tablero del Laboratorio (sin texto fijo):
 * quién responde hoy, roles y cuántos están en uso, pedidos de mejora abiertos, última revisión
 * semanal y último cambio de instrucciones. GET ?perfil=. Solo lectura.
 */
export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const sp = soloDelPerfil(request);
  if (!sp.ok) return sp.response;
  const s = createAdminClient();
  const [asig, agentes, pedidos, semanal, historial, roles] = await Promise.all([
    s.from("agent_assignments").select("area, agente_clave, version, estado").eq("rubro_id", sp.p.rubroId).eq("estado", "activa"),
    s.from("ai_agents").select("area, active, updated_at").in("area", sp.p.areas as any),
    s.from("agent_requests").select("*").in("estado", ["pendiente", "en_curso"]).order("created_at", { ascending: false }).limit(400),
    s.from("bot_entrenamiento_semanal" as any).select("semana, estado, created_at").eq("rubro_id", sp.p.rubroId).order("created_at", { ascending: false }).limit(1),
    s.from("ai_agent_prompt_history").select("captured_at").in("area", sp.p.areas as any).order("captured_at", { ascending: false }).limit(1),
    bibliotecaRoles(sp.p.perfil).catch(() => null),
  ]);
  const activa = ((asig.data ?? []) as any[])[0] ?? null;
  const bots = (agentes.data ?? []) as any[];
  const cambios = [((historial.data ?? []) as any[])[0]?.captured_at, ...bots.map((b) => b.updated_at)].filter(Boolean).sort();
  return NextResponse.json(
    {
      responde: activa ? { tipo: "biblioteca", clave: activa.agente_clave, version: activa.version } : { tipo: "base", encendido: bots.some((b) => b.active) },
      roles: roles ? { total: roles.roles.length, enUso: roles.roles.filter((r: any) => r.usos > 0).length } : null,
      pedidosAbiertos: ((pedidos.data ?? []) as any[]).filter((p) => pedidoEsDelRubro(p, sp.p.rubroId, nombresViejosDelPerfil(sp.p.perfil))).length,
      semanal: semanal.error ? null : (((semanal.data ?? []) as any[])[0] ?? null),
      ultimoCambio: cambios.pop() ?? null,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
