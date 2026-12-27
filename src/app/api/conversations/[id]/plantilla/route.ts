import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { mensajeVisible } from "@/lib/error-publico";
import { leerPedidoReapertura } from "@/lib/chat/reapertura";
import { chatDelPerfil } from "@/lib/chat/chat-del-perfil";
import { ReaperturaError, contextoDeReapertura, enviarReapertura } from "@/lib/chat/reapertura-servidor";
import { conOlvido } from "@/lib/cifras/servidor";
import { rechazoPorFila } from "@/lib/separacion-personas";

export const dynamic = "force-dynamic";
/** Si la persona contesta mientras sale la plantilla, en este mismo pedido le responde el asistente. */
export const maxDuration = 60;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Reabrir con plantilla (05/12 · plan 27/11, A8). GET: si el chat necesita plantilla, por qué línea sale y qué
 * plantillas del rubro hay, con las variables propuestas, y si puede seguir el asistente. POST: manda la elegida, con
 * «confirmar: true» y quién sigue. En los dos, `perfil` es el negocio del chat (25/12): si es de otro, 404.
 * El servidor vuelve a comprobar todo (ventana, línea, rubro, plantilla y detención): la pantalla no decide.
 */
export async function GET(request: Request, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  if (!UUID.test(id)) return NextResponse.json({ error: "Conversación inválida." }, { status: 400 });
  // Cada rubro separado: el chat de otro perfil no se lee desde acá.
  const ajeno = await rechazoPorFila(request, "conversations", id);
  if (ajeno) return ajeno;
  const delNegocio = await chatDelPerfil(id, new URL(request.url).searchParams.get("perfil"));
  if (!delNegocio.ok) return NextResponse.json({ error: delNegocio.error }, { status: delNegocio.status });
  try {
    const ctx = await contextoDeReapertura(id);
    if (!ctx) return NextResponse.json({ error: "No se encontró la conversación." }, { status: 404 });
    return NextResponse.json({
      modo: ctx.decision.modo,
      motivo: ctx.decision.motivo,
      cierraEn: ctx.decision.cierraEn?.toISOString() ?? null,
      linea: ctx.linea,
      bloqueo: ctx.bloqueo,
      fueraDeHorario: ctx.fueraDeHorario,
      plantillas: ctx.plantillas,
      asistente: ctx.asistente,
      sinConfirmar: ctx.sinConfirmar,
      enCurso: ctx.enCurso,
    });
  } catch (err) {
    return NextResponse.json({ error: mensajeVisible(err, "conversations/[id]/plantilla") }, { status: 500 });
  }
}

async function postSinOlvido(request: Request, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  if (!UUID.test(id)) return NextResponse.json({ error: "Conversación inválida." }, { status: 400 });
  const cuerpo = await request.json().catch(() => null);
  // Cada rubro separado: en el chat de otro perfil no se manda nada.
  const ajeno = await rechazoPorFila(request, "conversations", id, cuerpo);
  if (ajeno) return ajeno;
  const leido = leerPedidoReapertura(cuerpo);
  if (!leido.ok) return NextResponse.json({ error: leido.error }, { status: 400 });
  const delNegocio = await chatDelPerfil(id, cuerpo.perfil);
  if (!delNegocio.ok) return NextResponse.json({ error: delNegocio.error }, { status: delNegocio.status });
  try {
    const r = await enviarReapertura(id, leido.pedido);
    return NextResponse.json({ ok: true, ...r });
  } catch (err) {
    if (err instanceof ReaperturaError) return NextResponse.json({ error: err.message, incierto: err.incierto, releer: err.releer }, { status: err.status });
    return NextResponse.json({ error: mensajeVisible(err, "conversations/[id]/plantilla"), incierto: true }, { status: 502 });
  }
}

// 06/12 (revisión de Ingeniería): si sale bien, las cifras de «Esperan respuesta» (y Perfiles) se vuelven a leer.
export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  return conOlvido(postSinOlvido)(request, props);
}
