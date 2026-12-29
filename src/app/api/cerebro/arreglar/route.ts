import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { esRubroSlug } from "@/lib/cerebro/salud-cerebro";
import { reintentarFallidos } from "@/lib/cerebro/vivo-servidor";
import { respuestaErrorInterno } from "@/lib/error-publico";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Botones de arreglo de la Salud del Cerebro (06/12).
 * body: { accion: "reintentar_seguimientos", perfil, confirmado: true }
 * Reintenta los seguimientos fallidos de ESE rubro (máximo 25 por vez) con la
 * misma revisión de la pantalla de seguimientos: el motor repite todos sus
 * controles antes de enviar. La pantalla pide confirmación antes de llamar.
 */
export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const freno = respuestaDiferidoFrenado("reintentar seguimientos");
  if (freno) return freno;
  const body = await request.json().catch(() => ({}));
  if (body?.accion !== "reintentar_seguimientos") return NextResponse.json({ error: "Arreglo no válido." }, { status: 400 });
  if (!esRubroSlug(body?.perfil)) return NextResponse.json({ error: "Elegí el perfil." }, { status: 400 });
  // 11/12 (Dirección): la confirmación también la exige el servidor, no solo la pantalla.
  if (body?.confirmado !== true) return NextResponse.json({ error: "Confirmá primero: esto vuelve a mandar seguimientos a personas reales." }, { status: 409 });
  try {
    const r = await reintentarFallidos(body.perfil);
    return NextResponse.json({ ok: true, ...r });
  } catch (e) {
    return respuestaErrorInterno(e, "cerebro/arreglar");
  }
}
