import { NextResponse } from "next/server";
import { AdjuntoSinCanalError, CanalSinEnvioError, MensajeEnviadoSinRegistroError, sendOutboundMessage } from "@/lib/messaging";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireSession } from "@/lib/acceso/autorizacion";
import { enlaceFirmado, tipoAdjunto } from "@/lib/adjuntos/salientes";
import { COLUMNAS_HILO } from "@/lib/chat-mensajes";
import { mensajeVisible, respuestaErrorInterno } from "@/lib/error-publico";
import { conOlvido } from "@/lib/cifras/servidor";
import { revisarTextoLibre } from "@/lib/chat/reapertura-servidor";
import { AVISO_SALIO_SIN_COMPROBAR } from "@/lib/inbox/ventana-24h";
import { CAMBIOS_RECIENTES, COLUMNAS_CAMBIOS, repartirCambios, type FilaCambio } from "@/lib/inbox/cambios-hilo";
import { rechazoPorFila } from "@/lib/separacion-personas";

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
  // Cada rubro separado: el chat de otro perfil no se lee desde acá.
  const ajeno = await rechazoPorFila(request, "conversations", params.id);
  if (ajeno) return ajeno;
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

  // 11/12 noche (auditoría C8): estados de entrega y audios pasados a texto salen de UNA lectura de los últimos
  // CAMBIOS_RECIENTES mensajes que tienen alguno de los dos (antes: dos lecturas, hasta 200 estados y 50 audios,
  // en cada consulta de cada 5 s). Al abrir el chat (sin ?after) no se leen: los mensajes ya traen esas columnas.
  const qCambios = conAfter
    ? supabase.from("messages")
        .select(COLUMNAS_CAMBIOS)
        .eq("conversation_id", params.id)
        .or("delivery_status.not.is.null,audio_texto_estado.not.is.null")
        .order("created_at", { ascending: false })
        .limit(CAMBIOS_RECIENTES).returns<FilaCambio[]>()
    : Promise.resolve({ data: [], error: null });

  // 10/12 (revisión de chats): con ?bot=1 también dice si el bot está encendido. 25/12: el hilo lo pide siempre, para
  // enterarse si el bot derivó o si otra persona tomó el chat.
  const conBot = searchParams.get("bot") === "1";
  // 25/12: con ?ventana=1 dice si se puede escribir, con la misma regla que frena el envío (sabe si el chat sale por
  // una línea por QR y no depende del reloj de la computadora). Si no lo pudo comprobar, no dice nada.
  const conVentana = searchParams.get("ventana") === "1";
  const [{ data, error }, { data: cambios, error: errorCambios }, bot, revision] = await Promise.all([
    query,
    qCambios,
    conBot ? supabase.from("conversations").select("ai_enabled").eq("id", params.id).maybeSingle() : Promise.resolve(null),
    conVentana ? revisarTextoLibre(params.id).catch(() => null) : Promise.resolve(null),
  ]);
  const { estados, audios } = repartirCambios(errorCambios ? null : cambios, cambiosDesde);
  if (error) return respuestaErrorInterno(error, "conversations/[id]/messages");
  const aiEnabled = bot && !bot.error && bot.data ? (bot.data as { ai_enabled: boolean | null }).ai_enabled : undefined;
  const ventana = revision && !revision.aviso ? { cerrada: !!revision.bloqueo, aviso: revision.bloqueo?.motivo ?? null, porLineaArchivada: revision.bloqueo?.code === "linea_archivada" } : undefined;
  return NextResponse.json({ messages: data ?? [], estados, audios, parcial: !!errorCambios, ...(typeof aiEnabled === "boolean" ? { ai_enabled: aiEnabled } : {}), ...(ventana ? { ventana } : {}) });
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
  const cuerpo = await request.json().catch(() => ({ body: null, adjunto: null }));
  // Cada rubro separado: en el chat de otro perfil no se escribe ni se toma nada.
  const ajeno = await rechazoPorFila(request, "conversations", params.id, cuerpo);
  if (ajeno) return ajeno;
  const { body, adjunto } = cuerpo;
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
  // 25/12: lo mismo con la ventana de 24 h cerrada en la línea oficial. Va antes de tomar el chat: si no sale, el agente
  // sigue como estaba. Es solo de este envío manual: los bots y las campañas no pasan por esta ruta.
  const { bloqueo, aviso } = await revisarTextoLibre(params.id).catch(() => ({ bloqueo: null, aviso: AVISO_SALIO_SIN_COMPROBAR }));
  if (bloqueo) return NextResponse.json({ error: `No se mandó. ${bloqueo.motivo}`, aviso: bloqueo.motivo, code: bloqueo.code }, { status: 409 });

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
    if (err instanceof AdjuntoSinCanalError) return NextResponse.json({ error: err.message, code: "adjunto_sin_canal" }, { status: 409 });
    // 19/12: salió pero no quedó en el historial. El envío se hizo: se responde 200 para que el compositor limpie el
    // borrador (con 502 lo dejaba en el cuadro y un clic más lo mandaba duplicado) y se agrega el aviso para mostrarlo.
    if (err instanceof MensajeEnviadoSinRegistroError) {
      return NextResponse.json({ ok: true, code: "enviado_sin_registro", aviso: "El mensaje salió, pero no se pudo guardar en el historial: no lo vuelvas a mandar. Queda a revisar." });
    }
    return NextResponse.json({ error: mensajeVisible(err, "conversations/[id]/messages") }, { status: 502 });
  }

  return NextResponse.json({ ok: true, ...(aviso ? { aviso } : {}) });
}

// 06/12 (revisión de Ingeniería): si sale bien, las cifras de «Esperan respuesta» (y Perfiles) se vuelven a leer.
export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  return conOlvido(postSinOlvido)(request, props);
}
