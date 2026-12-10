import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { confirmPin } from "@/lib/acceso/confirmar-pin";
import { crearAgente } from "@/lib/agentes/servicio";
import { puedeTocarAgente } from "@/lib/agentes/rubro";
import { createAdminClient } from "@/lib/supabase/admin";
import { responderError, soloDelPerfil } from "../_comun";

export const dynamic = "force-dynamic";

/**
 * POST { perfil, clave, nombre, desde?, objetivo?, pin } → crea un derivado del perfil (copia solo configuración).
 * 05/12: el rubro sale del perfil; «desde» puede ser el principal o un bot del mismo perfil.
 */
export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => ({}));
  const sp = soloDelPerfil(request, body);
  if (!sp.ok) return sp.response;
  if (body?.rubroId && body.rubroId !== sp.p.rubroId) return NextResponse.json({ error: "No se cruzan perfiles." }, { status: 403 });
  const desde = typeof body?.desde === "string" && body.desde !== "principal" ? body.desde : undefined;
  if (desde) {
    const { data } = await createAdminClient().from("agent_library").select("clave, rol, rubro_id").eq("clave", desde).maybeSingle();
    if (!puedeTocarAgente(data as any, sp.p.rubroId)) return NextResponse.json({ error: "Solo se copia de la base común o de un bot de este perfil." }, { status: 403 });
  }
  const pin = await confirmPin(request, body?.pin, "biblioteca_agentes", { accion: "crear", perfil: sp.p.perfil, clave: body?.clave });
  if (!pin.ok) return NextResponse.json({ error: pin.error }, { status: pin.status });
  try {
    const agente = await crearAgente({ clave: String(body?.clave ?? ""), nombre: String(body?.nombre ?? ""), rubroId: sp.p.rubroId, desde, objetivo: typeof body?.objetivo === "string" ? body.objetivo : undefined });
    return NextResponse.json({ ok: true, agente });
  } catch (err) {
    return responderError(err);
  }
}
