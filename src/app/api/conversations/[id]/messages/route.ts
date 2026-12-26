import { NextResponse } from "next/server";
import { AdjuntoSinCanalError, CanalSinEnvioError, MensajeEnviadoSinRegistroError, sendOutboundMessage } from "@/lib/messaging";
import { manualContactCheck } from "@/lib/detention";
import { exigir } from "@/lib/base/resultado";
import { chatDelPerfil } from "@/lib/chat/chat-del-perfil";
import { esClaveDeEnvio, TEXTO_DUDOSO, TEXTO_EN_CURSO, TEXTO_YA_ENVIADO } from "@/lib/chat/envio-unico";
import { cerrarReserva, estadoDeLaFalla, reservarClave, type Reserva } from "@/lib/chat/envio-unico-servidor";
import { profileIdForArea } from "@/lib/profiles";
import type { Area } from "@/lib/supabase/database.types";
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
  // 25/12 (rubros separados): el hilo dice de qué negocio es. Va junto con lo demás para no demorar cada consulta.
  const [esDelPerfil, { data, error }, { data: cambios, error: errorCambios }, bot, revision] = await Promise.all([
    chatDelPerfil(params.id, searchParams.get("perfil")),
    query,
    qCambios,
    conBot ? supabase.from("conversations").select("ai_enabled").eq("id", params.id).maybeSingle() : Promise.resolve(null),
    conVentana ? revisarTextoLibre(params.id).catch(() => null) : Promise.resolve(null),
  ]);
  if (!esDelPerfil.ok) return NextResponse.json({ error: esDelPerfil.error }, { status: esDelPerfil.status });
  const { estados, audios } = repartirCambios(errorCambios ? null : cambios, cambiosDesde);
  if (error) return respuestaErrorInterno(error, "conversations/[id]/messages");
  const aiEnabled = bot && !bot.error && bot.data ? (bot.data as { ai_enabled: boolean | null }).ai_enabled : undefined;
  const ventana = revision && !revision.aviso ? { cerrada: !!revision.bloqueo, aviso: revision.bloqueo?.motivo ?? null, porLineaArchivada: revision.bloqueo?.code === "linea_archivada" } : undefined;
  return NextResponse.json({ messages: data ?? [], estados, audios, parcial: !!errorCambios, ...(typeof aiEnabled === "boolean" ? { ai_enabled: aiEnabled } : {}), ...(ventana ? { ventana } : {}) });
}

/** Antes de reservar o de enviar: seguro que no salió. */
const noSalio = (error: string, status: number) => NextResponse.json({ error, code: "no_salio" }, { status });
const SIN_PREPARAR = "No se mandó: no se pudo preparar el envío. Probá de nuevo en un momento.";

/**
 * El admin responde manualmente desde el Inbox. El chat pasa a atención
 * humana ANTES de enviar (dentro de sendOutboundMessage), así una
 * respuesta de la IA que se estuviera generando ya no puede salir encima.
 *
 * 25/12 (plano 04 · 3.7): el editor manda una `clave` por intento y con la misma clave sale uno solo. Primero se
 * valida todo y recién después se reserva, para que un rechazo no la deje trabada. Un pedido sin clave (una pestaña
 * abierta desde antes) sigue como siempre.
 */
async function postSinOlvido(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const cuerpo = ((await request.json().catch(() => null)) ?? {}) as Record<string, any>;
  // Cada rubro separado: en el chat de otro perfil no se escribe ni se toma nada.
  const ajeno = await rechazoPorFila(request, "conversations", params.id, cuerpo);
  if (ajeno) return ajeno;
  const { body, adjunto, perfil, clave } = cuerpo;
  const texto = typeof body === "string" ? body : "";
  if (clave !== undefined && !esClaveDeEnvio(clave)) return noSalio("No se mandó: el pedido no es válido. Recargá la página y probá de nuevo.", 400);
  const esDelPerfil = await chatDelPerfil(params.id, perfil);
  if (!esDelPerfil.ok) return noSalio(esDelPerfil.error, esDelPerfil.status);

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

  let reserva: Reserva;
  try {
    const chat = exigir(
      await createAdminClient().from("conversations").select("area, contact_id, channels(type)").eq("id", params.id).maybeSingle(),
      "envío a mano: leer el chat"
    ) as { area: Area; contact_id: string; channels: { type: string } | null } | null;
    if (!chat) return noSalio("No se mandó: ese chat no existe.", 404);
    // `sendOutboundMessage` lo rechaza igual, pero ya con el chat tomado.
    if (media && chat.channels?.type !== "whatsapp") return noSalio("No se mandó: las fotos, los videos y los PDF salen solo por WhatsApp. Por acá podés mandar texto.", 409);
    // `sendOutboundMessage` lo vuelve a mirar, pero después de tomar el chat.
    const contacto = await manualContactCheck(chat.contact_id, params.id);
    if (!contacto.allowed) return noSalio(contacto.reason ?? "Contacto detenido.", 409);
    const rubroId = profileIdForArea(chat.area);
    if (clave && !rubroId) return noSalio(SIN_PREPARAR, 500);
    reserva = clave ? await reservarClave({ rubroId: rubroId!, conversationId: params.id, clave }) : { tomada: true, id: null };
  } catch (err) {
    console.error("[chat] No se pudo preparar el envío a mano:", err);
    return noSalio(SIN_PREPARAR, 503);
  }
  if (!reserva.tomada) {
    if (reserva.motivo === "ya_enviado") return NextResponse.json({ ok: true, code: "ya_enviado", aviso: TEXTO_YA_ENVIADO });
    if (reserva.motivo === "en_curso") return NextResponse.json({ error: TEXTO_EN_CURSO, code: "en_curso" }, { status: 409 });
    return NextResponse.json({ error: TEXTO_DUDOSO, code: "envio_dudoso" }, { status: 409 });
  }

  let llamado = false;
  try {
    const { messageId } = await sendOutboundMessage({
      conversationId: params.id,
      senderType: "admin",
      body: texto,
      media,
      alLlamarProveedor: () => (llamado = true),
    });
    await cerrarReserva(reserva.id, "enviado", messageId);
  } catch (err: any) {
    // Si falló antes de llamar al proveedor, seguro que no salió, sea cual sea el error.
    const estado = llamado ? estadoDeLaFalla(err) : "no_salio";
    await cerrarReserva(reserva.id, estado);
    // 4/12: canal sin envío (formulario de la web): no es una falla del proveedor, es un pedido que no corresponde.
    if (err instanceof CanalSinEnvioError) return NextResponse.json({ error: err.message, code: "canal_sin_envio" }, { status: 409 });
    if (err instanceof AdjuntoSinCanalError) return NextResponse.json({ error: err.message, code: "adjunto_sin_canal" }, { status: 409 });
    // 19/12: salió pero no quedó en el historial. El envío se hizo: se responde 200 para que el compositor limpie el
    // borrador (con 502 lo dejaba en el cuadro y un clic más lo mandaba duplicado) y se agrega el aviso para mostrarlo.
    if (err instanceof MensajeEnviadoSinRegistroError) {
      return NextResponse.json({ ok: true, code: "enviado_sin_registro", aviso: "El mensaje salió, pero no se pudo guardar en el historial: no lo vuelvas a mandar. Queda a revisar." });
    }
    // La pantalla distingue «seguro que no salió» de «no se sabe» por el código. De un corte solo hay un texto técnico.
    const corte = err instanceof TypeError || err instanceof DOMException;
    return NextResponse.json({ error: corte ? TEXTO_DUDOSO : mensajeVisible(err, "conversations/[id]/messages"), code: estado === "no_salio" ? "no_salio" : "envio_dudoso" }, { status: 502 });
  }

  return NextResponse.json({ ok: true, ...(aviso ? { aviso } : {}) });
}

// 06/12 (revisión de Ingeniería): si sale bien, las cifras de «Esperan respuesta» (y Perfiles) se vuelven a leer.
export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  return conOlvido(postSinOlvido)(request, props);
}
