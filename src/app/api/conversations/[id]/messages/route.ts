import { NextResponse } from "next/server";
import { CanalSinEnvioError, sendOutboundMessage } from "@/lib/messaging";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireSession } from "@/lib/acceso/autorizacion";
import { enlaceFirmado, tipoAdjunto } from "@/lib/adjuntos/salientes";
import { COLUMNAS_HILO } from "@/lib/chat-mensajes";
import { mensajeVisible, respuestaErrorInterno } from "@/lib/error-publico";
import { conOlvido } from "@/lib/cifras/servidor";
import { bloqueoTextoLibre } from "@/lib/chat/reapertura-servidor";

/**
 * 15/11: en cada consulta periódica (con ?after) los audios pasados a texto se
 * piden solo si se escribieron desde un poco antes del último mensaje que ya
 * tiene el hilo (margen de 2 minutos por diferencias de reloj); lo anterior ya
 * llegó en consultas previas. Los estados de entrega NO se filtran así: su
 * fecha es la que informa Meta, no la de escritura, y un aviso que llega tarde
 * quedaría afuera.
 */
const MARGEN_CAMBIOS_MS = 2 * 60_000;

export const dynamic = "force-dynamic";

/**
 * Mensajes de una conversación (lectura del lado del servidor). Con
 * ?after=<fecha ISO> devuelve solo los posteriores: el Inbox lo consulta
 * cada pocos segundos para mostrar lo que va entrando. Además devuelve el
 * estado de entrega actual de los mensajes salientes recientes, para que
 * el Inbox actualice "Enviado → Entregado → Leído" en los que ya muestra.
 */
export async function GET(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const { searchParams } = new URL(request.url);
  const after = searchParams.get("after");
  const supabase = createAdminClient();

  let query = supabase
    .from("messages")
    .select(COLUMNAS_HILO)
    .eq("conversation_id", params.id)
    .order("created_at", { ascending: true })
    .limit(500);
  const conAfter = !!after && !Number.isNaN(Date.parse(after));
  if (conAfter) query = query.gt("created_at", after!);
  const cambiosDesde = conAfter ? new Date(Date.parse(after!) - MARGEN_CAMBIOS_MS).toISOString() : null;

  const qEstados: any = supabase
    .from("messages")
    .select("id, delivery_status, delivery_status_at, delivery_error")
    .eq("conversation_id", params.id)
    .eq("direction", "saliente")
    .not("delivery_status", "is", null);
  // 13/11: audios que se pasaron a texto (el texto puede llegar después que el mensaje).
  let qAudios: any = (supabase.from("messages") as any)
    .select("id, audio_texto, audio_texto_estado, audio_texto_detalle")
    .eq("conversation_id", params.id)
    .eq("message_type", "audio")
    .not("audio_texto_estado", "is", null);
  // audio_texto_at se escribe junto con el estado (guardarTranscripcion); sin fecha, se sigue mandando.
  if (cambiosDesde) qAudios = qAudios.or(`audio_texto_at.gte.${cambiosDesde},audio_texto_at.is.null`);

  // 10/12 (revisión de chats): con ?bot=1 también dice si el bot está encendido (después de un envío dudoso, el
  // hilo vuelve a leer el estado real en vez de suponerlo).
  const conBot = searchParams.get("bot") === "1";
  const [{ data, error }, { data: estados }, { data: audios }, bot] = await Promise.all([
    query,
    qEstados.order("created_at", { ascending: false }).limit(200),
    qAudios.order("created_at", { ascending: false }).limit(50),
    conBot ? supabase.from("conversations").select("ai_enabled").eq("id", params.id).maybeSingle() : Promise.resolve(null),
  ]);
  if (error) return respuestaErrorInterno(error, "conversations/[id]/messages");
  const aiEnabled = bot && !bot.error && bot.data ? (bot.data as { ai_enabled: boolean | null }).ai_enabled : undefined;
  return NextResponse.json({ messages: data ?? [], estados: estados ?? [], audios: audios ?? [], ...(typeof aiEnabled === "boolean" ? { ai_enabled: aiEnabled } : {}) });
}

/**
 * El admin responde manualmente desde el Inbox. El chat pasa a atención
 * humana ANTES de enviar (dentro de sendOutboundMessage), así una
 * respuesta de la IA que se estuviera generando ya no puede salir encima.
 */
async function postSinOlvido(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const { body, adjunto } = await request.json().catch(() => ({ body: null, adjunto: null }));
  const texto = typeof body === "string" ? body : "";

  // Foto, video o PDF (22/10; PDF 01/11): { path, nombre } subido antes con /subida.
  let media: { kind: "image" | "video" | "document"; link: string; path: string; filename?: string } | null = null;
  if (adjunto && typeof adjunto?.path === "string") {
    const kind = tipoAdjunto(String(adjunto.path));
    if (!kind || !adjunto.path.startsWith(`${params.id}/`)) return NextResponse.json({ error: "Adjunto inválido." }, { status: 400 });
    try {
      media = { kind, link: await enlaceFirmado(adjunto.path), path: adjunto.path, filename: typeof adjunto.nombre === "string" ? adjunto.nombre.slice(0, 200) : undefined };
    } catch (err: any) {
      return NextResponse.json({ error: mensajeVisible(err, "conversations/[id]/messages") }, { status: 400 });
    }
  }

  if (!texto.trim() && !media) {
    return NextResponse.json({ error: "Falta el mensaje o el adjunto." }, { status: 400 });
  }

  // 06/12 (revisión de Ingeniería): si la persona le escribió al línea de Penal (sin uso en Meta), el texto libre saldría
  // por Civil sin ventana abierta: Meta lo rechaza o le llega desde un número que no conoce. No se manda.
  const bloqueo = await bloqueoTextoLibre(params.id).catch(() => null);
  if (bloqueo) return NextResponse.json({ error: bloqueo, code: "linea_archivada" }, { status: 409 });

  try {
    await sendOutboundMessage({
      conversationId: params.id,
      senderType: "admin",
      body: texto,
      media,
    });
  } catch (err: any) {
    // 4/12: canal sin envío (formulario de la web): no es una falla del proveedor, es un pedido que no corresponde.
    if (err instanceof CanalSinEnvioError) return NextResponse.json({ error: err.message, code: "canal_sin_envio" }, { status: 409 });
    return NextResponse.json({ error: mensajeVisible(err, "conversations/[id]/messages") }, { status: 502 });
  }

  return NextResponse.json({ ok: true });
}

// 06/12 (revisión de Ingeniería): si sale bien, las cifras de «Esperan respuesta» (y Perfiles) se vuelven a leer.
export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  return conOlvido(postSinOlvido)(request, props);
}
