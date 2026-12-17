import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { correrEvaluacion } from "@/lib/agentes/servicio";
import { UMBRALES_PROPUESTOS } from "@/lib/agentes/evaluacion";
import { clavesDelRubro, filasDeClaves } from "@/lib/agentes/rubro";
import { createAdminClient } from "@/lib/supabase/admin";
import { agenteDelPerfil, faltaColumna, responderError, soloDelPerfil } from "../_comun";

export const dynamic = "force-dynamic";

/**
 * «Ver resultados»: corre los casos de control DEL PERFIL sobre un bot del
 * perfil y guarda el resumen. GET ?perfil= → últimos resultados y
 * comparaciones del rubro, y umbrales fijos. POST { perfil, clave, variante?, proveedor?, soloReservados? }.
 */
export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const sp = soloDelPerfil(request);
  if (!sp.ok) return sp.response;
  const s = createAdminClient();
  const [{ data: agentes }, { data: resultados }, comp] = await Promise.all([
    s.from("agent_library").select("clave, rol, rubro_id"),
    s.from("eval_results").select("id, agente_clave, version, variante, caso_id:case_id, modelo_identificador, comercial, naturalidad, fallos_criticos, created_at").order("created_at", { ascending: false }).limit(300),
    s.from("model_comparisons").select("*").eq("rubro_id", sp.p.rubroId).order("created_at", { ascending: false }).limit(10),
  ]);
  const claves = clavesDelRubro((agentes ?? []) as any[], sp.p.rubroId);
  // Sin la migración 0675 no hay columna rubro_id: no se muestran comparaciones antes que mostrar las de otro rubro.
  const comparaciones = comp.error && faltaColumna(comp.error) ? [] : comp.data ?? [];
  return NextResponse.json({ umbrales: UMBRALES_PROPUESTOS, resultados: filasDeClaves((resultados ?? []) as any[], claves).slice(0, 100), comparaciones });
}

export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => ({}));
  const sp = soloDelPerfil(request, body);
  if (!sp.ok) return sp.response;
  const ag = await agenteDelPerfil(body?.clave, sp.p.rubroId);
  if (!ag.ok) return ag.response;
  try {
    const r = await correrEvaluacion({ clave: ag.agente.clave, soloRubro: sp.p.perfil, variante: body?.variante, proveedor: body?.proveedor === "simulado" ? "simulado" : undefined, soloReservados: body?.soloReservados === true });
    return NextResponse.json({ ok: true, ...r });
  } catch (err) {
    return responderError(err);
  }
}
