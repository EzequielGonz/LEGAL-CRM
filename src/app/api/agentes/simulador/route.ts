import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { correrSimulacion } from "@/lib/agentes/servicio";
import { CASOS } from "@/lib/agentes/casos";
import { casosDelPerfil } from "@/lib/agentes/rubro";
import { createAdminClient } from "@/lib/supabase/admin";
import { agenteDelPerfil, responderError, soloDelPerfil } from "../_comun";

export const dynamic = "force-dynamic";

/**
 * «Probar conversación»: corre una simulación con datos sintéticos y
 * herramientas simuladas. No escribe mensajes ni toca prospectos.
 * GET ?perfil= → casos de control y últimas corridas DEL PERFIL.
 * POST { perfil, clave, casoId? | mensajes[], area?, modo?, proveedor?, fallar? }.
 * 05/12: la clave tiene que ser un bot del perfil y el caso, del mismo rubro.
 * Sin clave de proveedor configurada se usa el generador simulado y se informa.
 */
export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const sp = soloDelPerfil(request);
  if (!sp.ok) return sp.response;
  const { data: corridas } = await createAdminClient()
    .from("simulation_runs")
    .select("id, agente_clave, version, caso_id, variante, modelo_proveedor, modelo_identificador, resultado, created_at")
    .eq("rubro_id", sp.p.rubroId)
    .order("created_at", { ascending: false })
    .limit(30);
  const casos = casosDelPerfil(CASOS, sp.p.perfil).map((c) => ({ id: c.id, familia: c.familia, rubro: c.rubro, area: c.area, modo: c.modo, titulo: c.titulo, regla: c.regla }));
  return NextResponse.json({ casos, corridas: corridas ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => ({}));
  const sp = soloDelPerfil(request, body);
  if (!sp.ok) return sp.response;
  const ag = await agenteDelPerfil(body?.clave, sp.p.rubroId);
  if (!ag.ok) return ag.response;
  const mensajes = Array.isArray(body?.mensajes) ? body.mensajes.filter((m: unknown) => typeof m === "string" && m.trim()).slice(0, 12) : undefined;
  if (!body?.casoId && !mensajes?.length) return NextResponse.json({ error: "Elegí un caso de control o escribí al menos un mensaje." }, { status: 400 });
  const casoId = typeof body?.casoId === "string" ? body.casoId : undefined;
  if (casoId && !casosDelPerfil(CASOS, sp.p.perfil).some((c) => c.id === casoId)) return NextResponse.json({ error: "Ese caso es de otro perfil." }, { status: 403 });
  const area = sp.p.areas.includes(body?.area) ? body.area : sp.p.areas[0];
  try {
    const r = await correrSimulacion({
      clave: ag.agente.clave,
      casoId,
      mensajes,
      area,
      modo: body?.modo,
      proveedor: body?.proveedor === "simulado" ? "simulado" : undefined,
      fallar: Array.isArray(body?.fallar) ? body.fallar : undefined,
    });
    return NextResponse.json({ ok: true, ...r });
  } catch (err) {
    return responderError(err);
  }
}
