import { createAdminClient } from "@/lib/supabase/admin";
import { sendWhatsAppText, sendWhatsAppMedia, whatsappCredentials } from "@/lib/whatsapp/client";
import { sendMetaMessage } from "@/lib/meta/client";
import { contactBlockReason, detencionSinVerificar, manualContactCheck } from "@/lib/detention";
import type { Area, ChannelType, MessageSenderType } from "@/lib/supabase/database.types";
import { getAutomationPause } from "@/lib/automation-pause";
import { loadContactCalendar } from "@/lib/contacto/calendario";
import { isContactAllowed } from "@/lib/contacto/reglas";
import { politicaPorOrigen, type OrigenTarea } from "@/lib/contacto/origen";
import { salidaDeConversacion, type Salida } from "@/lib/wasender/proveedor";
import { enviarPorWasender, LineaWasenderNoDisponible } from "@/lib/wasender/envio";
import { exigirSalida, frenarSalida } from "@/lib/entorno/salidas";
import { reaplicarEstadosGuardados } from "@/lib/delivery-status";
import { frenaPorTopeVerificado, ORIGENES_CON_TOPE } from "@/lib/contacto/tope";
import { esFallaDeBase } from "@/lib/base/resultado";
import { claveDeEnvio, lineaSinAgenteDelChat } from "@/lib/linea-de-envio";

/**
 * Una salida automática no se hizo porque, al revalidar inmediatamente antes
 * de enviar, ya no correspondía (pausa general, chat tomado por una persona,
 * acuse no autorizado). No es una falla: el mensaje simplemente no sale.
 */
/**
 * La conversación llegó por un canal que no puede enviar (formulario de la web o base importada sin
 * WhatsApp). 4/12: antes el mensaje escrito a mano quedaba guardado como saliente y la pantalla decía «enviado».
 */
export class CanalSinEnvioError extends Error {
  constructor() {
    super("Esta conversación llegó por el formulario de la web y no tiene WhatsApp: el mensaje no se envió. Escribile desde su chat de WhatsApp o derivala.");
    this.name = "CanalSinEnvioError";
  }
}

/** Una foto o un archivo en un canal que no es WhatsApp. 25/12: se avisa antes de tomar el chat. */
export class AdjuntoSinCanalError extends Error {
  constructor() {
    super("Por ahora las fotos y los videos se mandan solo por WhatsApp.");
    this.name = "AdjuntoSinCanalError";
  }
}

/**
 * 19/12: el mensaje ya salió por el canal (lleva el id externo, si lo hay) pero no se pudo guardar en el historial
 * ni al segundo intento. Quien lo recibe lo trata como «salió, a revisar»: nunca se vuelve a mandar.
 */
export class MensajeEnviadoSinRegistroError extends Error {
  externalId: string | null;
  /** El detalle de la base queda acá y en el registro del servidor, no en el texto que puede ver una persona. */
  causa: string;
  constructor(externalId: string | null, causa: string, salio = true) {
    super(
      salio
        ? `El mensaje salió${externalId ? ` (id externo ${externalId})` : ""} pero no se pudo guardar en el historial: queda a revisar y no se reenvía.`
        : "No se pudo guardar el mensaje en el historial."
    );
    this.name = "MensajeEnviadoSinRegistroError";
    this.externalId = externalId;
    this.causa = causa;
  }
}

/** ¿Hay por dónde mandar un mensaje en este canal? Pura. */
export function puedeEnviarElCanal(tipo: string | null | undefined): boolean {
  return tipo === "whatsapp" || tipo === "instagram" || tipo === "facebook";
}

/**
 * 25/12: motivo propio para cuando falló una lectura de la base (detención, tope, línea). No dice nada de la persona:
 * quien llama no lo toma como «detenida» ni «tope» y lo deja para reintentar.
 */
export const BLOQUEO_SIN_VERIFICAR = "sin_verificar";

/** ¿El envío automático se frenó porque la base o la línea no respondieron (y no porque no correspondía)? Seguro no salió. Pura. */
export function bloqueoReintentable(err: unknown): boolean {
  return err instanceof AutomaticSendBlockedError && [BLOQUEO_SIN_VERIFICAR, "error_compuerta", "linea_no_disponible"].includes(err.reason);
}

export class AutomaticSendBlockedError extends Error {
  reason: string;
  constructor(reason: string, detail?: string) {
    super(
      reason === "pausa_general"
        ? "Pausa general de respuestas de la IA activa: no se envió."
        : reason === "pausa_envios"
        ? "Pausa general de envíos automáticos activa: no se envió."
        : reason === "fuera_de_horario"
        ? "Fuera de la franja de lunes a sábado de 8 a 21: no se envió."
        : reason === "chat_pausado"
        ? "El chat está tomado por una persona: la respuesta de la IA no se envió."
        : reason === "contacto_detenido"
        ? `Contacto detenido: no se envió${detail ? ` (${detail})` : ""}.`
        : reason === "tope_por_contacto"
        ? "La persona ya recibió 3 mensajes automáticos sin contestar: no se envió."
        : reason === "linea_no_disponible"
        ? detail ?? "No hay una línea activa por la que enviar."
        : reason === "linea_sin_agente"
        ? `La línea${detail ? ` «${detail}»` : ""} tiene destildado «Agente»: el bot no contesta por ahí.`
        : reason === "entorno_de_prueba"
        ? detail ?? "No salió: este entorno es de prueba."
        : reason === BLOQUEO_SIN_VERIFICAR
        ? `No se pudo comprobar si correspondía enviar${detail ? ` (${detail})` : ""}: no se envió y se puede reintentar.`
        : reason === "acuse_no_autorizado"
        ? "El acuse final no tiene un permiso vigente: no se envió."
        : `Salida automática bloqueada (${reason})${detail ? `: ${detail}` : ""}.`
    );
    this.name = "AutomaticSendBlockedError";
    this.reason = reason;
  }
}

/**
 * Guarda un mensaje con su origen. Si la base todavía no tiene la columna
 * `origin` (migración 0203 sin aplicar), lo guarda igual sin ella: el
 * historial nunca se pierde por el orden de publicación.
 */
export async function insertMessageRow(
  supabase: ReturnType<typeof createAdminClient>,
  row: Record<string, unknown>,
  opts: { select?: string } = {}
): Promise<{ data: any; error: any }> {
  const run = (r: Record<string, unknown>) => {
    const q: any = supabase.from("messages").insert(r);
    return opts.select ? q.select(opts.select).maybeSingle() : q;
  };
  let res = await run(row);
  if (res.error && "origin" in row && isMissingColumn(res.error, "origin")) {
    const { origin: _omit, ...rest } = row;
    res = await run(rest);
  }
  // 25/12: el aviso de entrega pudo llegar antes que esta fila (23505: ya estaba guardada). Vale para todo envío que
  // se registra acá. Nunca lanza ni envía. El id provisorio de Wasender no tiene avisos: se repasan al emparejar el eco.
  const id = row.direction === "saliente" ? row.external_message_id : null;
  if (typeof id === "string" && id && !id.startsWith("wasender:") && (!res.error || res.error.code === "23505")) await reaplicarEstadosGuardados(id, supabase);
  return res;
}

export function isMissingColumn(error: { code?: string; message?: string } | null | undefined, column: string): boolean {
  if (!error) return false;
  const msg = String(error.message ?? "");
  return (error.code === "PGRST204" || error.code === "42703") && msg.includes(column);
}

/**
 * Punto único de salida de mensajes: envía por el canal real (WhatsApp/IG/FB)
 * y deja registro en `messages`. Lo usan tanto el admin (respuesta manual)
 * como el agente IA.
 *
 * - Envío manual (admin): el chat pasa a atención humana ANTES de enviar
 *   (claim_manual_send), así una respuesta de la IA en curso ya no puede
 *   salir encima.
 * - Salida automática (IA): inmediatamente antes de enviar se revalida en
 *   la base, con la fila de la conversación bloqueada, la pausa general y
 *   que el chat no esté tomado por una persona (claim_ai_send). El acuse
 *   final después de derivar a una persona solo sale con el permiso de un
 *   solo uso que otorga grant_ai_final_ack (finalAckToken).
 */
export async function sendOutboundMessage({
  conversationId,
  senderType,
  body,
  finalAckToken = null,
  origin,
  clock = () => new Date(),
  media = null,
  alLlamarProveedor,
  aunSinAgente = false,
}: {
  conversationId: string;
  senderType: MessageSenderType;
  body: string;
  /** Foto o video adjunto (solo WhatsApp, 22/10): enlace firmado que Meta descarga. */
  media?: { kind: "image" | "video" | "document"; link: string; path: string; filename?: string } | null;
  /** permiso de un solo uso para el acuse final de la IA tras derivar a una persona */
  finalAckToken?: string | null;
  /**
   * Origen de la salida (parche 2.0, 6.3). Por defecto: atención humana si
   * escribe una persona y respuesta a un entrante si escribe la IA. Las
   * salidas iniciadas por la empresa (inicio de cita, reagendamiento…)
   * revalidan acá la pausa de envíos y la franja lunes a sábado 8–21.
   */
  origin?: OrigenTarea;
  clock?: () => Date;
  /** Avisa justo antes de llamar al proveedor: si algo falla antes, seguro no salió nada. */
  alLlamarProveedor?: () => void;
  /** 26/12: sale aunque la línea tenga destildado «Agente». Solo las líneas de ayuda ante una crisis. */
  aunSinAgente?: boolean;
}) {
  // 25/12: fuera de producción no sale. Va primero, antes de tomar el chat o gastar un permiso: la base es la misma
  // que usa producción y el bot quedaría pausado por un mensaje que nunca salió.
  if (senderType === "admin") exigirSalida("whatsapp", conversationId);
  else {
    const freno = frenarSalida("whatsapp", conversationId);
    if (freno) throw new AutomaticSendBlockedError("entorno_de_prueba", freno.mensaje);
  }
  const supabase = createAdminClient();
  const origen: OrigenTarea = origin ?? (senderType === "admin" ? "atencion_humana" : "respuesta_entrante");
  if (senderType === "admin" && origen !== "atencion_humana") {
    throw new Error("Un envío manual siempre tiene origen «atención humana».");
  }
  if (senderType !== "admin" && origen === "atencion_humana") {
    throw new AutomaticSendBlockedError("origen_no_automatico");
  }
  if (politicaPorOrigen(origen) === "salida_empresa") {
    const pause = await getAutomationPause();
    if (pause.outboundPaused) throw new AutomaticSendBlockedError("pausa_envios");
    const { calendar } = await loadContactCalendar(clock());
    if (!isContactAllowed(clock(), calendar)) throw new AutomaticSendBlockedError("fuera_de_horario");
  }

  const { data: conversation, error } = await supabase
    .from("conversations")
    .select("id, area, contact_id, line_id, contacts(phone, contact_identities(*)), channels(type), profile_lines(credential_key, active)")
    .eq("id", conversationId)
    .single();

  if (error || !conversation) {
    throw new Error(`No se encontró la conversación ${conversationId}: ${error?.message}`);
  }

  const area = conversation.area as Area;
  const channelType = (conversation as any).channels?.type as ChannelType;
  const contact = (conversation as any).contacts;
  const contactId = (conversation as any).contact_id as string;

  // 25/12: lo que se puede saber antes va antes de tomar el chat o gastar el permiso del acuse: que el canal lleve el
  // adjunto y por qué línea sale. Si no se pudo leer la línea no se envía por otra.
  if (senderType === "admin") {
    // 4/12 · auditoría: si el canal no puede enviar (formulario de la web, base importada), se avisa acá. Antes el
    // mensaje quedaba guardado como saliente y la pantalla decía «enviado».
    if (!puedeEnviarElCanal(channelType)) throw new CanalSinEnvioError();
  }
  if (media && channelType !== "whatsapp") throw new AdjuntoSinCanalError();
  let salida: Salida | null = null;
  if (channelType === "whatsapp") {
    try {
      salida = await salidaDeConversacion(conversationId);
    } catch (err) {
      if (!esFallaDeBase(err)) throw err;
      if (senderType !== "admin") throw new AutomaticSendBlockedError(BLOQUEO_SIN_VERIFICAR, "la línea del chat");
      throw new Error("No se pudo comprobar por qué línea habla este chat: el mensaje no se envió. Probá de nuevo en un momento.");
    }
  }

  /** Solo automáticos por Meta: con qué clave salen y cómo pasar el chat a esa línea. */
  let destino: Awaited<ReturnType<typeof claveDeEnvio>> | null = null;
  // Detención persistente: nada automático a un contacto detenido; a mano,
  // todo salvo un pedido de no contacto o el número de una menor (en esos
  // casos solo si la persona volvió a escribir).
  if (senderType === "admin") {
    // La persona toma el chat antes de enviar (y se anula cualquier acuse
    // pendiente de la IA).
    const { error: takeoverError } = await supabase.rpc("claim_manual_send", { p_conversation: conversationId });
    if (takeoverError) throw new Error(`No se pudo pausar el chat antes de enviar: ${takeoverError.message}`);
    const check = await manualContactCheck(contactId, conversationId);
    if (!check.allowed) throw new Error(check.reason ?? "Contacto detenido.");
  } else {
    // 23/10: si el contacto quedó detenido mientras la IA armaba la respuesta
    // (p. ej. dos mensajes seguidos y el primero registró la detención), no
    // sale nada y se registra como bloqueado, no como error del sistema.
    // 24/10: la respuesta a un mensaje de la persona sí sale aunque esté
    // detenida (la detención frena lo que inicia la empresa), salvo el
    // número de una menor o si no se pudo verificar la detención.
    if (origen !== "respuesta_entrante" && (ORIGENES_CON_TOPE as readonly string[]).includes(origen)) {
      // 15/11: tope único de 3 automáticos sin respuesta por persona.
      const frena = await frenaPorTopeVerificado(contactId, supabase).catch((err) => {
        if (esFallaDeBase(err)) throw new AutomaticSendBlockedError(BLOQUEO_SIN_VERIFICAR, "los mensajes sin respuesta");
        throw err;
      });
      if (frena) throw new AutomaticSendBlockedError("tope_por_contacto");
    }
    const b = await contactBlockReason(contactId);
    if (detencionSinVerificar(b)) throw new AutomaticSendBlockedError(BLOQUEO_SIN_VERIFICAR, "si el contacto está detenido");
    if (b && (b.minorReported || origen !== "respuesta_entrante")) throw new AutomaticSendBlockedError("contacto_detenido", b.label);
    // 25/12, orden del dueño: con la línea del chat apagada sale por la nueva activa o no sale. Se mira antes de
    // gastar el permiso del acuse. Contestar a un chat sin línea sigue por la conexión de siempre.
    if (channelType === "whatsapp" && salida?.proveedor !== "wasender") {
      try {
        destino = await claveDeEnvio(conversation as any, supabase, { conexionDeSiempre: origen !== "recuperacion" });
      } catch (err) {
        if (!esFallaDeBase(err)) throw err;
        throw new AutomaticSendBlockedError(BLOQUEO_SIN_VERIFICAR, "la línea del chat");
      }
      if (!destino.ok) throw new AutomaticSendBlockedError("linea_no_disponible", destino.motivo);
    }
    // 26/12 (lineas-06): ninguna respuesta automática (tampoco las de texto fijo) sale por una línea con «Agente»
    // destildado. Lo que inicia la empresa (campañas, seguimientos, recordatorios) no cambia.
    if (channelType === "whatsapp" && origen === "respuesta_entrante" && salida?.proveedor !== "wasender" && !aunSinAgente) {
      let sinAgente: Awaited<ReturnType<typeof lineaSinAgenteDelChat>>;
      try {
        sinAgente = await lineaSinAgenteDelChat(conversation as any, supabase);
      } catch (err) {
        if (!esFallaDeBase(err)) throw err;
        throw new AutomaticSendBlockedError(BLOQUEO_SIN_VERIFICAR, "la línea del chat");
      }
      if (sinAgente) throw new AutomaticSendBlockedError("linea_sin_agente", sinAgente.label);
    }
    // Revalidación atómica inmediatamente antes de enviar. El recordatorio de la
    // llamada (05/12) sale aunque el chat quedó en pausa al captar: esa pausa es
    // para la gestión comercial de la IA, no para avisarle el día del llamado.
    // La pausa general de envíos y la detención ya se revisaron arriba.
    const { data: gate, error: gateError } = origen === "recordatorio_cita" ? { data: "ok", error: null } : await supabase.rpc("claim_ai_send", {
      p_conversation: conversationId,
      p_ack_token: finalAckToken,
    });
    if (gateError) throw new AutomaticSendBlockedError("error_compuerta", gateError.message);
    if (gate !== "ok") throw new AutomaticSendBlockedError(String(gate));
  }

  // Identidad externa del contacto en el canal de esta conversación
  const identities: any[] = (contact?.contact_identities as any[]) ?? [];
  const identity = identities.find((i) => i.channel_type === channelType);

  // Id que devuelve el proveedor: permite guardar después si se entregó y se leyó.
  let externalId: string | null = null;
  // 26/12: el mensaje queda con la hora en que salió. Con la de guardado, lo que la persona escribía mientras tanto
  // quedaba antes que el nuestro y parecía contestado.
  let salioA: string | null = null;
  const porSalir = () => {
    alLlamarProveedor?.();
    salioA = new Date().toISOString();
  };
  // Wasender (10/11): si la persona escribió por última vez por una línea de
  // Wasender, se responde por esa línea. Si no, sigue exactamente igual que
  // siempre, por Meta (bloque siguiente, sin cambios).
  let metadataWasender: Record<string, unknown> | null = null;
  if (salida?.proveedor === "wasender") {
    const to = contact?.phone ?? identity?.external_user_id;
    if (!to) throw new Error("El contacto no tiene teléfono para WhatsApp.");
    porSalir();
    try {
      const r = await enviarPorWasender({ lineaId: salida.lineaId, to, body, media });
      externalId = r.externalId;
      metadataWasender = r.metadata;
    } catch (err) {
      if (err instanceof LineaWasenderNoDisponible && senderType !== "admin") throw new AutomaticSendBlockedError("wasender_no_disponible", err.message);
      throw err;
    }
  } else if (channelType === "whatsapp") {
    const to = contact?.phone ?? identity?.external_user_id;
    if (!to) throw new Error("El contacto no tiene teléfono para WhatsApp.");
    // Se responde por la misma línea de la conversación (si se conoce y está activa). A mano, si no, por la
    // conexión de siempre del área; lo automático ya la resolvió arriba.
    const line = (conversation as any).profile_lines;
    const credentialKey = destino?.ok ? destino.clave : line && line.active ? (line.credential_key as string) : null;
    // Si faltan las variables, falla antes de dar el aviso y de cambiar la línea del chat.
    if (alLlamarProveedor || destino) whatsappCredentials(area, credentialKey);
    if (destino?.ok) {
      try {
        await destino.pasar();
      } catch (err) {
        if (!esFallaDeBase(err)) throw err;
        throw new AutomaticSendBlockedError(BLOQUEO_SIN_VERIFICAR, "la línea del chat");
      }
    }
    porSalir();
    const result: any = media
      ? await sendWhatsAppMedia(area, to, { kind: media.kind, link: media.link, caption: body || undefined, filename: media.filename }, { credentialKey })
      : await sendWhatsAppText(area, to, body, { credentialKey });
    externalId = result?.messages?.[0]?.id ?? null;
  } else if (channelType === "instagram" || channelType === "facebook") {
    if (!identity) throw new Error(`El contacto no tiene identidad de ${channelType}.`);
    porSalir();
    const result: any = await sendMetaMessage(area, channelType, identity.external_user_id, body);
    externalId = result?.message_id ?? null;
  } else {
    // landing / database_import: sin canal de mensajería directo todavía.
    // Lo automático se deja registrado igual para que quede en el historial. Lo escrito a mano ya se
    // rechazó arriba (4/12): no se guarda como «enviado» algo que no sale por ningún lado.
  }

  const sentAt = new Date().toISOString();
  const fila: Record<string, unknown> = {
    conversation_id: conversationId,
    sender_type: senderType,
    direction: "saliente",
    body: media ? `[${media.kind === "image" ? "Foto" : media.kind === "video" ? "Video" : "Archivo"}${media.filename ? `: ${media.filename}` : ""}]${body ? ` ${body}` : ""}` : body,
    ...(media ? { message_type: media.kind, metadata: { saliente_path: media.path, saliente_bucket: "chat-salientes" } } : {}),
    ...(metadataWasender ? { metadata: { ...(media ? { saliente_path: media.path, saliente_bucket: "chat-salientes" } : {}), ...metadataWasender } } : {}),
    external_message_id: externalId,
    delivery_status: externalId ? "enviado" : null,
    delivery_status_at: externalId ? sentAt : null,
    origin: origen,
    ...(salioA ? { created_at: salioA } : {}),
  };
  // 19/12: el mensaje ya salió; si el historial no se guarda se reintenta una vez y, si sigue fallando, se avisa
  // con el id externo (antes la falla se perdía en silencio y el envío no quedaba en ningún lado).
  // 23505 = ya está guardado con ese id externo (por ejemplo, el primer intento llegó y la respuesta se cortó).
  let guardado = await insertMessageRow(supabase, fila, { select: "id, created_at" });
  if (guardado.error && guardado.error.code !== "23505") guardado = await insertMessageRow(supabase, fila, { select: "id, created_at" });
  if (guardado.error && guardado.error.code !== "23505") {
    console.error(`[mensajes] salió ${externalId ?? "sin id externo"} por la conversación ${conversationId} y no se guardó:`, guardado.error.message);
    throw new MensajeEnviadoSinRegistroError(externalId, guardado.error.message ?? "error de la base", puedeEnviarElCanal(channelType));
  }
  const saved = guardado.error ? null : guardado.data;

  await supabase
    .from("conversations")
    .update({ last_message_at: new Date().toISOString() })
    .eq("id", conversationId);
  // La oportunidad pasa a "Contactado" desde la base (disparador de mensajes).
  return { messageId: (saved?.id as string | undefined) ?? null, externalId, sentAt };
}
