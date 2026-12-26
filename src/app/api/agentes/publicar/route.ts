import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { confirmPin } from "@/lib/acceso/confirmar-pin";
import { publicarVersion } from "@/lib/agentes/servicio";
import { agenteDelPerfil, responderError, soloDelPerfil } from "../_comun";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";

export const dynamic = "force-dynamic";

/**
 * POST { perfil, clave, version, publicacion: publicado|pausado|preparado|ajustado, pin }.
 * Publicar exige evaluación aprobada. 05/12: solo un bot del perfil (el principal no se publica desde un perfil).
 */
export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const freno = respuestaDiferidoFrenado("publicar una versión del bot");
  if (freno) return freno;
  const body = await request.json().catch(() => ({}));
  const sp = soloDelPerfil(request, body);
  if (!sp.ok) return sp.response;
  if (!["publicado", "pausado", "preparado", "ajustado"].includes(body?.publicacion)) return NextResponse.json({ error: "Estado de publicación no válido." }, { status: 400 });
  const ag = await agenteDelPerfil(body?.clave, sp.p.rubroId);
  if (!ag.ok) return ag.response;
  const pin = await confirmPin(request, body?.pin, "biblioteca_agentes", { accion: "publicacion", perfil: sp.p.perfil, clave: body?.clave, publicacion: body?.publicacion });
  if (!pin.ok) return NextResponse.json({ error: pin.error }, { status: pin.status });
  try {
    await publicarVersion({ clave: ag.agente.clave, version: Number(body?.version ?? 0), publicacion: body.publicacion });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return responderError(err);
  }
}
