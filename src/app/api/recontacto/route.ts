import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { confirmPin } from "@/lib/acceso/confirmar-pin";
import { esSlugPerfil } from "@/lib/marca";
import { guardarConfigRecontacto, leerConfigRecontacto, procesarRecontactos } from "@/lib/recontacto/motor";
import { respuestaErrorInterno } from "@/lib/error-publico";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";
import { perfilQuePide, rechazoDeOtroPerfil, TEXTO_DE_OTRO_PERFIL } from "@/lib/separacion-perfiles";
import { perfilDeReferente } from "@/lib/perfil-ruta";

export const dynamic = "force-dynamic";

/**
 * Recontacto del bot dentro de las 24 h (24/10).
 * GET ?perfil=…           → si está encendido y qué haría ahora (vista previa: no llama al modelo ni envía).
 * POST { perfil, encendido, pin? } → encenderlo pide el PIN (hace salir mensajes); apagarlo no.
 */
export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const pedido = new URL(request.url).searchParams.get("perfil");
  if (pedido && !esSlugPerfil(pedido)) return NextResponse.json({ error: "Perfil no válido." }, { status: 400 });
  // 25/12: cada rubro separado. Si la página de origen dice su perfil, tiene que ser el que se pide.
  const deLaPagina = perfilDeReferente(request.headers.get("referer"), new URL(request.url).origin);
  if (pedido && deLaPagina && deLaPagina !== pedido) return NextResponse.json({ error: TEXTO_DE_OTRO_PERFIL }, { status: 403 });
  // Sin ?perfil= vale el de la página de origen.
  const perfil = perfilQuePide(request) ?? undefined;
  const [todos, vista] = await Promise.all([leerConfigRecontacto(), procesarRecontactos({ enviar: false, perfil, presupuestoMs: 20_000 })]);
  const config = perfil ? { [perfil]: todos[perfil] } : todos;
  return NextResponse.json({ config, vista });
}

export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => ({}));
  if (!esSlugPerfil(body?.perfil)) return NextResponse.json({ error: "Perfil no válido." }, { status: 400 });
  if (typeof body?.encendido !== "boolean") return NextResponse.json({ error: "Falta encendido." }, { status: 400 });
  // Sin página de origen (una tarea) vale el perfil que viene en el pedido.
  const rechazo = rechazoDeOtroPerfil(request, { perfil: body.perfil }, request.headers.get("referer") ? undefined : body);
  if (rechazo) return rechazo;
  if (body.encendido) {
    const freno = respuestaDiferidoFrenado("encender el recontacto automático");
    if (freno) return freno;
    const pin = await confirmPin(request, body?.pin, "seguimiento_automatico", { perfil: body.perfil, recontacto_24h: true });
    if (!pin.ok) return NextResponse.json({ error: pin.error }, { status: pin.status });
  }
  try {
    const config = await guardarConfigRecontacto(body.perfil, body.encendido);
    return NextResponse.json({ ok: true, config: { [body.perfil]: config[body.perfil] } });
  } catch (err: any) {
    return respuestaErrorInterno(err, "recontacto", 500);
  }
}
