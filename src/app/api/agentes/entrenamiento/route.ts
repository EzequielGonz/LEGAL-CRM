import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { confirmPin } from "@/lib/acceso/confirmar-pin";
import { aprobarPropuesta, correrEntrenamientoSemanal, descartarPropuesta, entrenamientoApagado, ultimasCorridas } from "@/lib/agentes/entrenamiento-servidor";
import { esUuid } from "@/lib/rutas/comprobar";
import { faltaColumna, soloDelPerfil } from "../_comun";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * 05/12 · Entrenamiento semanal del bot del perfil (pestaña «Entrenamiento» de Bot IA).
 * GET ?perfil=                                  → últimas corridas del rubro.
 * POST { perfil, accion: "correr" }             → corre ahora (casos reales anonimizados, simulador).
 * POST { perfil, accion: "aprobar", id, pin }   → aplica la propuesta (historial y vuelta atrás).
 * POST { perfil, accion: "descartar", id }      → la deja descartada. Nada se borra.
 * Nunca cambia el bot sin la aprobación con PIN.
 */
function fallo(err: any, donde: string) {
  if (faltaColumna(err) || /bot_entrenamiento_semanal/.test(String(err?.message ?? ""))) {
    return NextResponse.json({ error: "Falta aplicar la migración 0675 para el entrenamiento semanal." }, { status: 409 });
  }
  const status = typeof err?.status === "number" ? err.status : 500;
  if (status === 500) console.error(`[agentes/entrenamiento] ${donde}:`, err);
  return NextResponse.json({ error: status === 500 ? "No se pudo completar. Probá de nuevo en un momento." : err.message }, { status });
}

export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const sp = soloDelPerfil(request);
  if (!sp.ok) return sp.response;
  try {
    return NextResponse.json({ apagado: entrenamientoApagado(), corridas: await ultimasCorridas(sp.p.perfil) }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return fallo(err, "GET");
  }
}

export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => ({}));
  const sp = soloDelPerfil(request, body);
  if (!sp.ok) return sp.response;
  const accion = body?.accion;
  const freno = accion === "aprobar" || accion === "correr" ? respuestaDiferidoFrenado("aplicar la revisión semanal") : null;
  if (freno) return freno;
  try {
    if (accion === "correr") return NextResponse.json({ ok: true, ...(await correrEntrenamientoSemanal(sp.p.perfil, { forzar: true, actor: "operador" })) });
    if (!esUuid(body?.id)) return NextResponse.json({ error: "Propuesta no válida." }, { status: 400 });
    if (accion === "aprobar") {
      const pin = await confirmPin(request, body?.pin, "biblioteca_agentes", { accion: "aprobar_revision_semanal", perfil: sp.p.perfil, id: body.id });
      if (!pin.ok) return NextResponse.json({ error: pin.error }, { status: pin.status });
      return NextResponse.json(await aprobarPropuesta(sp.p.perfil, body.id, "operador"));
    }
    if (accion === "descartar") return NextResponse.json(await descartarPropuesta(sp.p.perfil, body.id, "operador"));
    return NextResponse.json({ error: "Acción no válida." }, { status: 400 });
  } catch (err) {
    return fallo(err, String(accion));
  }
}
