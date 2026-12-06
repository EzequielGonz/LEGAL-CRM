import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { confirmPin } from "@/lib/acceso/confirmar-pin";
import { asignarAgente } from "@/lib/agentes/servicio";
import { createAdminClient } from "@/lib/supabase/admin";
import { agenteDelPerfil, responderError, soloDelPerfil } from "../_comun";

export const dynamic = "force-dynamic";

/**
 * Asignaciones: qué derivado/versión responde en cada perfil y área.
 * GET ?perfil= → las del perfil. POST { perfil, area, clave, version, estado, motivo?, pin }.
 * 05/12: el rubro sale del perfil (no del cuerpo), el área tiene que ser del perfil
 * y el bot, un derivado del mismo rubro.
 * Activar exige versión publicada y PIN (queda en access_events como asignacion_agente).
 * Mientras la pausa general siga, una asignación activa tampoco envía nada.
 */
export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const sp = soloDelPerfil(request);
  if (!sp.ok) return sp.response;
  const { data } = await createAdminClient().from("agent_assignments").select("*").eq("rubro_id", sp.p.rubroId).order("area");
  return NextResponse.json({ asignaciones: data ?? [] });
}

export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => ({}));
  const sp = soloDelPerfil(request, body);
  if (!sp.ok) return sp.response;
  if (body?.rubroId && body.rubroId !== sp.p.rubroId) return NextResponse.json({ error: "No se cruzan perfiles." }, { status: 403 });
  if (!sp.p.areas.includes(body?.area)) return NextResponse.json({ error: "Esa área no es de este perfil." }, { status: 403 });
  const estado = body?.estado;
  if (!["apagada", "activa", "pausada"].includes(estado)) return NextResponse.json({ error: "Estado no válido." }, { status: 400 });
  const ag = await agenteDelPerfil(body?.clave, sp.p.rubroId);
  if (!ag.ok) return ag.response;
  const pin = await confirmPin(request, body?.pin, "asignacion_agente", { perfil: sp.p.perfil, area: body?.area, clave: body?.clave, version: body?.version, estado });
  if (!pin.ok) return NextResponse.json({ error: pin.error }, { status: pin.status });
  try {
    const asignacion = await asignarAgente({ rubroId: sp.p.rubroId, area: body.area, clave: ag.agente.clave, version: Number(body?.version ?? 0), estado, motivo: typeof body?.motivo === "string" ? body.motivo.slice(0, 300) : undefined });
    return NextResponse.json({ ok: true, asignacion });
  } catch (err) {
    return responderError(err);
  }
}
