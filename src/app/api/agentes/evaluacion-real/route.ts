import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { correrTandaReal } from "@/lib/agentes/evaluacion-real";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";
import { agenteDelPerfil, responderError, soloDelPerfil } from "../_comun";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * 25/12 · «Evaluar con el modelo real»: una tanda por pedido; la pantalla pide la siguiente.
 * POST { perfil, clave, version, confirmado: true, corrida? }. Gasta IA y el resultado habilita publicar:
 * pide confirmación y no corre en la preview.
 */
export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const freno = respuestaDiferidoFrenado("evaluar el bot con el modelo real");
  if (freno) return freno;
  const body = await request.json().catch(() => ({}));
  const sp = soloDelPerfil(request, body);
  if (!sp.ok) return sp.response;
  const ag = await agenteDelPerfil(body?.clave, sp.p.rubroId);
  if (!ag.ok) return ag.response;
  if (body?.confirmado !== true) return NextResponse.json({ error: "Confirmá que querés gastar IA en esta evaluación." }, { status: 400 });
  const corrida = typeof body?.corrida === "string" ? body.corrida : null;
  try {
    const r = await correrTandaReal({ clave: ag.agente.clave, rubro: sp.p.perfil, version: Number(body?.version ?? 0), corrida });
    return NextResponse.json({ ok: true, ...r });
  } catch (err) {
    return responderError(err);
  }
}
