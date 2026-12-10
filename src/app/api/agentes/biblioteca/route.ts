import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { confirmPin } from "@/lib/acceso/confirmar-pin";
import { createAdminClient } from "@/lib/supabase/admin";
import { validarCambioAgente } from "@/lib/agentes/biblioteca";
import { agenteVisibleEnPerfil } from "@/lib/agentes/rubro";
import { agenteDelPerfil, soloDelPerfil } from "../_comun";

export const dynamic = "force-dynamic";

/**
 * Etapa 2 · Bloque 4 — Biblioteca de agentes (solo configuración).
 * GET ?perfil= → la base común (solo lectura) y los bots DEL PERFIL, con su historial reciente.
 * PATCH { perfil, clave, cambios, motivo?, pin } → nueva versión (pide el PIN).
 * 05/12: sin perfil no responde; el PATCH solo acepta un bot del perfil (la base común no se edita desde un perfil).
 * Ningún cambio activa un agente ni toca al que responde hoy.
 */
export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const sp = soloDelPerfil(request);
  if (!sp.ok) return sp.response;
  const supabase = createAdminClient();
  const [{ data: todos, error }, { data: versiones }] = await Promise.all([
    supabase.from("agent_library").select("*").or(`rubro_id.is.null,rubro_id.eq.${sp.p.rubroId}`).order("rol", { ascending: false }).order("clave"),
    supabase.from("agent_library_versions").select("clave, version, motivo, created_by, created_at").order("created_at", { ascending: false }).limit(200),
  ]);
  const agentes = ((todos ?? []) as any[]).filter((a) => agenteVisibleEnPerfil(a, sp.p.rubroId));
  if (error) return NextResponse.json({ error: "No se pudo leer la biblioteca." }, { status: 500 });
  const claves = new Set(agentes.map((a) => a.clave));
  return NextResponse.json({ agentes, versiones: ((versiones ?? []) as any[]).filter((v) => claves.has(v.clave)).slice(0, 50) });
}

export async function PATCH(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => ({}));
  const sp = soloDelPerfil(request, body);
  if (!sp.ok) return sp.response;
  const ag = await agenteDelPerfil(body?.clave, sp.p.rubroId);
  if (!ag.ok) return ag.response;
  const v = validarCambioAgente(body?.cambios ?? {});
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 400 });
  const pin = await confirmPin(request, body?.pin, "biblioteca_agentes", { perfil: sp.p.perfil, agente: body.clave });
  if (!pin.ok) return NextResponse.json({ error: pin.error }, { status: pin.status });

  const supabase = createAdminClient();
  const actual = ag.agente;
  const nueva = (actual.version as number) + 1;
  // Comparación y reemplazo sobre la versión: dos ediciones simultáneas no se pisan.
  const { data: guardado, error } = await supabase
    .from("agent_library")
    .update({ ...v.cambio, version: nueva, updated_at: new Date().toISOString(), updated_by: "operador" })
    .eq("clave", body.clave)
    .eq("version", actual.version)
    .select("*")
    .maybeSingle();
  if (error) return (console.error("[api] agentes/biblioteca:", error.message), NextResponse.json({ error: "No se pudo guardar: probá de nuevo en un momento." }, { status: 500 }));
  if (!guardado) return NextResponse.json({ error: "Otra persona cambió este agente recién. Recargá y volvé a intentar." }, { status: 409 });
  const { id: _id, ...snapshot } = guardado as any;
  await supabase.from("agent_library_versions").insert({
    clave: body.clave,
    version: nueva,
    snapshot,
    motivo: typeof body?.motivo === "string" ? body.motivo.trim().slice(0, 300) || null : null,
    created_by: "operador",
  });
  return NextResponse.json({ ok: true, agente: guardado });
}
