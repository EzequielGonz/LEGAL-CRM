import { motivoSinTurno, primeraRespuestaACampana } from "@/lib/atencion/no-compatible";
import { sumarMetadataMensaje } from "@/lib/mensajes-metadata";
import { reclamoEnMensaje } from "@/lib/atencion/reclamos";
import { perfilDeArea } from "@/lib/navegacion";
import { atenderRespuestaLlamada, frenarAvisosDeLlamada } from "@/lib/citas/llamada";
import { desisteDeLaLlamada } from "@/lib/citas/captado-desiste";
import { atenderCrisis } from "@/lib/atencion/crisis";
import { esCrisis, esEnojoConNosotros, TEXTO_DISCULPA_AMENAZA, TEXTO_DISCULPA_ENOJO } from "@/lib/agentes/crisis-y-enojo";
import { createAdminClient } from "@/lib/supabase/admin";
import { anotar, exigir } from "@/lib/base/resultado";
import { findOrCreateContact, findOrCreateConversation } from "@/lib/contacts";
import { runAgentTurn } from "@/lib/ai-agent/agent";
import type { TurnoPendiente } from "@/lib/webhooks/lote-retenidos";
import { errorDeBase, leerAntesDeGuardar, turnoTrasGuardar } from "@/lib/webhooks/recepcion";
import { onMarketingInbound } from "@/lib/marketing/leads";
import { entregarPresupuestoPendiente, retenerPresupuestoPorRechazo } from "@/lib/marketing/presupuestos";
import { puedePedirBaja } from "@/lib/hoy/baja";
import { descarteDe, diceAhoraNo } from "@/lib/hoy/descartes";
import { getAutomationPause } from "@/lib/automation-pause";
import { contactBlockReason } from "@/lib/detention";
import { ensureOpportunity, logOpportunityEvent, setOpportunityState } from "@/lib/opportunities";
import { registerMessageAttachments, saveInboundAttachments } from "@/lib/adjuntos/guardar";
import type { Area, ChannelType, SourceType } from "@/lib/supabase/database.types";
import { decidirRespuestaEntrante, type DecisionEntrante } from "@/lib/contacto/origen";
import { loadContactCalendar } from "@/lib/contacto/calendario";
import { registrarDetencion, rubroSlugDe, solicitarAtencion } from "@/lib/captacion";
import { pideOrigenOBajaDeDatos, TEXTO_DISCULPA_DATOS } from "@/lib/agentes/automaticos";
import { agentReadiness } from "@/lib/profiles";
import { AREA_TO_RUBRO_ID } from "@/lib/rubros";
import { fechaAR } from "@/lib/fecha-ar";
import { decidirLineaArchivada } from "@/lib/juridico/linea-unica";
import { TEXTO_PEDIDO_TEXTO, correspondePedidoTexto, detectarFuente, identificadoresValidos } from "@/lib/fuente";
import { atenderLineaSinAgente } from "@/lib/atencion/linea-sin-agente";
import { AutomaticSendBlockedError, bloqueoReintentable, sendOutboundMessage } from "@/lib/messaging";
import { audioDeAdjunto, transcribirEntrante, type AudioCrudo } from "@/lib/audios/transcribir";

export interface InboundResult {
  status: "guardado" | "duplicado";
  /** Qué decidió la compuerta de respuesta entrante (solo si se guardó). */
  respuesta?: DecisionEntrante;
  messageId?: string;
  conversationId?: string;
  contactId?: string;
}

/**
 * Punto único de entrada para CUALQUIER mensaje entrante (WhatsApp,
 * Instagram, Facebook): deduplica por id del proveedor, guarda el mensaje
 * (de cualquier tipo) y recién después actualiza estados y, si corresponde,
 * le pasa el turno al agente IA.
 *
 * El mensaje se guarda SIEMPRE, aunque la IA o los envíos estén en pausa:
 * así queda visible en el Inbox para atención manual.
 */
export async function handleInboundMessage({
  area,
  channelType,
  externalUserId,
  phone,
  fullName,
  body,
  isButtonClick,
  externalMessageId,
  messageType = "text",
  metadata = {},
  aiReadable = true,
  lineId = null,
  now,
  audio,
  alGuardar,
  recibidoAt,
  decidirDespues,
}: {
  area: Area;
  channelType: ChannelType;
  externalUserId: string;
  phone?: string | null;
  fullName?: string | null;
  body: string;
  /** true si vino de un botón de respuesta rápida de plantilla (no de texto libre). */
  isButtonClick?: boolean;
  externalMessageId?: string;
  /** text | button | interactive | image | audio | document | location | ... */
  messageType?: string;
  metadata?: Record<string, unknown>;
  /** false para tipos que el agente no puede leer (audio, imagen, etc.). */
  aiReadable?: boolean;
  /** Línea registrada por la que llegó (para responder por la misma). */
  lineId?: string | null;
  /** Solo pruebas: hora con la que se decide la política de respuesta. */
  now?: Date;
  /** Cómo traer el audio cuando no viene de Meta (Wasender lo baja por su cuenta). */
  audio?: () => Promise<AudioCrudo | null>;
  /** Se corre apenas se guarda el mensaje, antes del bot (Wasender guarda acá su archivo). Una falla no frena lo demás. */
  alGuardar?: (ids: { messageId: string; conversationId: string; contactId: string }) => Promise<void>;
  /** Cuándo llegó de verdad, si se guarda más tarde (un retenido): queda en su lugar en el chat y no como recién llegado. */
  recibidoAt?: string;
  /** Lotes de retenidos: guarda el mensaje y deja para después, una vez por persona, lo que se hace con él. */
  decidirDespues?: (t: TurnoPendiente) => void;
}): Promise<InboundResult> {
  const supabase = createAdminClient();

  // 1) Deduplicación: Meta puede reenviar el mismo mensaje. Si ya está, no
  //    se repite nada (ni el guardado, ni los cambios de estado, ni la IA).
  if (externalMessageId) {
    const { data: existing, error: errorDuplicado } = await leerAntesDeGuardar(() => supabase
      .from("messages")
      .select("id, conversation_id")
      .eq("external_message_id", externalMessageId)
      .is("duplicate_of", null)
      .limit(1)
      .maybeSingle(), channelType);
    // Sin esta respuesta no se sigue, en ningún canal: podría entrar dos veces.
    if (errorDuplicado) throw errorDeBase("No se pudo verificar si el mensaje ya estaba guardado", errorDuplicado);
    if (existing) {
      return { status: "duplicado", messageId: existing.id, conversationId: existing.conversation_id };
    }
  }

  const { data: channel, error: errorCanal } = await leerAntesDeGuardar(() => supabase
    .from("channels")
    .select("*")
    .eq("area", area)
    .eq("type", channelType)
    .single(), channelType);

  // PGRST116 = la consulta anduvo y no hay ninguna fila: ese canal no existe.
  if (errorCanal && errorCanal.code !== "PGRST116") throw errorDeBase(`No se pudo consultar el canal ${channelType}`, errorCanal);
  if (!channel) throw new Error(`No existe el canal ${channelType} para el área ${area}`);

  const source: SourceType =
    channelType === "whatsapp"
      ? "organico_whatsapp"
      : channelType === "instagram"
      ? "organico_instagram"
      : "organico_facebook";

  const { contact } = await findOrCreateContact({
    area,
    channelType,
    externalUserId,
    phone: phone ?? (channelType === "whatsapp" ? externalUserId : null),
    fullName,
    source,
    channelId: channel.id,
  });

  const conversation = await findOrCreateConversation({
    contactId: contact.id,
    channelId: channel.id,
    area,
  });

  // 2) Guardar el mensaje. Si otra entrega simultánea del mismo mensaje
  //    llegó primero, el índice único lo rechaza y se corta acá.
  const { data: inserted, error: insertError } = await supabase
    .from("messages")
    .insert({
      conversation_id: conversation.id,
      sender_type: "prospecto",
      direction: "entrante",
      body,
      external_message_id: externalMessageId ?? null,
      message_type: messageType,
      metadata,
      ...(recibidoAt ? { created_at: recibidoAt } : {}),
    })
    .select("id")
    .single();

  if (insertError) {
    if ((insertError as any).code === "23505") {
      return { status: "duplicado", conversationId: conversation.id, contactId: contact.id };
    }
    throw errorDeBase("No se pudo guardar el mensaje entrante", insertError);
  }

  // Originales de audios, fotos, videos y documentos: se registran ahora y
  // se guardan en el almacenamiento privado al final (con tope de tiempo y
  // tamaño; lo que no entra se guarda al abrirlo). Nunca frena el guardado
  // del mensaje. Fotos, videos y documentos: sin lectura ni respuesta automática.
  let attachmentIds: string[] = [];
  if (inserted?.id) {
    try {
      attachmentIds = await registerMessageAttachments({
        messageId: inserted.id,
        conversationId: conversation.id,
        contactId: contact.id,
        area,
        channelType,
        messageType,
        metadata,
        lineId: lineId ?? conversation.line_id ?? null,
        rubroId: (contact as any).rubro_id ?? null,
      });
    } catch (err) {
      console.error("[adjuntos] No se pudo registrar el adjunto:", err);
    }
  }

  if (inserted?.id && alGuardar) {
    await alGuardar({ messageId: inserted.id, conversationId: conversation.id, contactId: contact.id }).catch((err) => console.error("[adjuntos] No se pudo guardar el archivo al recibirlo:", (err as Error)?.message ?? err));
  }

  // 13/11 · Audios: si el perfil lo tiene encendido, el audio se pasa a texto
  // antes de decidir nada. Con el texto, el mensaje vale como uno escrito para
  // todo lo que sigue (no contacto, baja, reclamo, respuesta del agente). Si
  // no se pudo (apagado, largo, no se entiende, error), sigue como siempre.
  // 25/12: con el texto que acompaña a una foto, un video o un documento pasa lo mismo: es lo que escribió la persona.
  const epigrafe = typeof metadata.epigrafe === "string" ? metadata.epigrafe.trim() : "";
  let legible = aiReadable || !!epigrafe;
  let dicho = epigrafe || body;
  if (inserted?.id && messageType === "audio") {
    const traer = audio ?? (attachmentIds[0] ? () => audioDeAdjunto(supabase, attachmentIds[0]) : null);
    if (traer) {
      let perfil: string | null = null;
      try {
        perfil = rubroSlugDe({ rubro_id: (contact as any).rubro_id ?? null, area });
      } catch {
        perfil = null;
      }
      const t = perfil ? await transcribirEntrante({ supabase, messageId: inserted.id, perfil, obtener: traer }) : null;
      if (t?.estado === "hecha") {
        legible = true;
        dicho = t.texto;
      }
    }
  }

  const seguir = () =>
    afterInboundSaved({
      supabase,
      area,
      contact,
      conversation,
      insertedId: inserted?.id,
      lineId,
      aiReadable: legible,
      now,
      channelType,
      metadata,
      body: dicho,
      recibidoAt,
    });
  try {
    if (!decidirDespues) return await seguir();
    decidirDespues({
      area,
      contactId: contact.id,
      conversationId: conversation.id,
      texto: dicho,
      legible,
      recibidoAt: recibidoAt ?? new Date().toISOString(),
      anotar: () => anotarEntrante({ supabase, area, contact, conversation, insertedId: inserted?.id, lineId, metadata }),
      decidir: seguir,
    });
    return { status: "guardado", messageId: inserted?.id, conversationId: conversation.id, contactId: contact.id };
  } finally {
    if (attachmentIds.length) await saveInboundAttachments(attachmentIds);
  }
}

/** Cuándo lo mandó la persona, según el proveedor (segundos). null si no lo dice. */
function horaDelProveedor(metadata: unknown): number | null {
  const s = Number((metadata as { provider_timestamp?: unknown } | null | undefined)?.provider_timestamp);
  return Number.isFinite(s) && s > 0 ? s * 1000 : null;
}

/**
 * ¿Este entrante es posterior a los ya guardados en el chat? Se compara la hora del proveedor y, si falta, la de
 * guardado. Si no se puede leer, responde que no: el chat se queda en la línea que tenía.
 */
async function esElEntranteMasNuevo(supabase: ReturnType<typeof createAdminClient>, conversationId: string, insertedId: string | undefined, metadata: unknown): Promise<boolean> {
  const este = horaDelProveedor(metadata);
  if (este === null) return true; // sin hora del proveedor no hay con qué decir que es viejo
  const { data, error } = await supabase
    .from("messages")
    .select("id, created_at, metadata")
    .eq("conversation_id", conversationId)
    .eq("direction", "entrante")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) {
    console.error(`[inbound] no se pudo comparar la hora de los entrantes del chat ${conversationId}:`, error.message);
    return false;
  }
  return !(data ?? []).some((m: any) => m.id !== insertedId && (horaDelProveedor(m.metadata) ?? Date.parse(m.created_at)) >= este);
}

type Entrante = {
  supabase: ReturnType<typeof createAdminClient>;
  area: Area;
  contact: any;
  conversation: any;
  insertedId: string | undefined;
  lineId: string | null;
  metadata?: Record<string, unknown>;
};

/** Las marcas de «escribió», conteste o no el bot: chat, campaña y, en Marketing, el recorrido de venta. */
async function anotarEntrante({ supabase, area, contact, conversation, insertedId, lineId, metadata }: Entrante): Promise<void> {
  // Sale de "nuevo" y también de "esperando_respuesta_prospecto" (estado en el
  // que queda una conversación recién iniciada por una campaña).
  // 19/12 (tanda T3): estas dos marcas no deciden si el bot contesta; si fallan quedan en el registro del
  // servidor y se sigue (lanzar acá dejaría a la persona sin respuesta: el reintento ya da «duplicado»).
  // 25/12: se responde por la línea por la que la persona escribió por última vez (antes quedaba la primera y la
  // respuesta a una campaña mandada por otra línea salía por la vieja). El cambio queda anotado. Un mensaje viejo que
  // se reprocesa desde retenidos no devuelve el chat a una línea anterior.
  const cambiaDeLinea =
    !!lineId && lineId !== conversation.line_id && (!conversation.line_id || (await esElEntranteMasNuevo(supabase, conversation.id, insertedId, metadata)));
  const cambio = await anotar(
    supabase
      .from("conversations")
      .update({
        last_message_at: new Date().toISOString(),
        status: ["nuevo", "esperando_respuesta_prospecto"].includes(conversation.status)
          ? "en_conversacion"
          : conversation.status,
        ...(cambiaDeLinea ? { line_id: lineId } : {}),
      })
      .eq("id", conversation.id),
    "entrante: actualizar la conversación"
  );
  if (cambio && cambiaDeLinea && conversation.line_id) {
    await anotar(
      (supabase.from("ops_change_log" as any) as any).insert({
        actor: "sistema",
        action: "cambio_de_linea",
        target: `conversations:${conversation.id}`,
        before: { linea: conversation.line_id },
        after: { linea: lineId },
      }),
      `entrante: anotar el cambio de línea del chat ${conversation.id}`
    );
  }

  // Si este contacto venía de una campaña y todavía no había respondido, lo
  // marcamos (se busca por contact_id: un contacto llegado vía Bases puede
  // tener una fila en campaign_contacts sin campaign_id en el contacto).
  // También los que estaban "a revisar" (no se sabía si Meta había aceptado
  // el envío): que la persona responda confirma que el mensaje llegó.
  await anotar(
    supabase
      .from("campaign_contacts")
      .update({ status: "respondio", responded_at: new Date().toISOString() })
      .eq("contact_id", contact.id)
      // «A revisar» solo cuenta si se llegó a llamar al proveedor: quien quedó en conflicto o sin verificar nunca recibió esa campaña.
      .or("status.in.(enviado,entregado,leido),and(status.eq.revisar,send_started_at.not.is.null)"),
    "entrante: marcar la respuesta a la campaña"
  );

  // Marketing: registra la respuesta en el pipeline de prospección. Nunca
  // debe frenar el guardado del mensaje.
  if (area === "marketing") {
    try {
      await onMarketingInbound({ id: contact.id, source: contact.source });
    } catch (err) {
      console.error("[marketing] No se pudo registrar el mensaje entrante en el pipeline:", err);
    }
  }
}

/** Lo que sigue a guardar un mensaje entrante: estados, oportunidad y, si corresponde, la IA. */
async function afterInboundSaved({
  supabase,
  area,
  contact,
  conversation,
  insertedId,
  lineId,
  aiReadable,
  now: nowParam,
  channelType,
  metadata,
  body,
  recibidoAt,
}: {
  now?: Date;
  recibidoAt?: string;
  channelType?: ChannelType;
  metadata?: Record<string, unknown>;
  body?: string;
  supabase: ReturnType<typeof createAdminClient>;
  area: Area;
  contact: any;
  conversation: any;
  insertedId: string | undefined;
  lineId: string | null;
  aiReadable: boolean;
}): Promise<InboundResult> {
  await anotarEntrante({ supabase, area, contact, conversation, insertedId, lineId, metadata });

  // 26/12: lo que no abre turno del bot (reacción, sticker, no compatible) deja anotado por qué.
  const sinTurno = aiReadable ? null : motivoSinTurno(body);
  if (sinTurno && insertedId) await sumarMetadataMensaje(supabase, insertedId, { sin_turno: sinTurno });

  const result: InboundResult = {
    status: "guardado",
    messageId: insertedId,
    conversationId: conversation.id,
    contactId: contact.id,
  };

  // La oportunidad ya quedó en "Respondió" desde la base (disparador de
  // mensajes); acá solo se busca para marcar atención humana si hace falta.
  let opportunityId: string | null = null;
  let captado = false;
  try {
    const opp = await ensureOpportunity({ contactId: contact.id, conversationId: conversation.id });
    opportunityId = opp.id;
    captado = opp.row?.capture_state === "captado";
    // Fuente acreditada (2.8): la primera comprobable; nunca se pisa.
    if (opp.row && opp.row.first_source == null && "first_source" in opp.row) {
      const rubroFuente = (contact as any).rubro_id ?? AREA_TO_RUBRO_ID[area] ?? null;
      // 19/12 (tanda T3): la fuente acreditada nunca se pisa; si el perfil no se pudo leer, se lanza antes de
      // escribirla (el catch de abajo lo registra y la fuente queda para el próximo mensaje).
      const rubroCfg = rubroFuente
        ? exigir(await supabase.from("rubros").select("*").eq("id", rubroFuente).maybeSingle(), "entrante: leer el perfil para la fuente")
        : null;
      const f = detectarFuente({
        channelType: channelType ?? "whatsapp",
        metadata,
        body,
        identificadores: identificadoresValidos((rubroCfg as any)?.source_identifiers),
        contactSource: (contact as any).source ?? null,
      });
      await supabase
        .from("opportunities")
        .update({ first_source: f.fuente, first_source_detail: f.detalle, first_source_at: new Date().toISOString() })
        .eq("id", opp.id)
        .is("first_source", null);
    }
  } catch (err) {
    console.error("[oportunidad] No se pudo leer la oportunidad:", err);
  }

  // 15/11 (decisión de la responsable): crisis. Si la persona habla de quitarse
  // la vida o de hacerse daño, recibe las líneas de ayuda aunque esté detenida o
  // ya captada, el bot deja de venderle y aparece el cartel de urgencia del panel.
  if (aiReadable && esCrisis(body)) {
    await atenderCrisis({
      contact,
      conversationId: conversation.id,
      opportunityId,
      rubroId: (contact as any).rubro_id ?? AREA_TO_RUBRO_ID[area] ?? null,
      messageId: insertedId ?? null,
    });
    result.respuesta = { responder: false, motivo: "crisis" } as any;
    return result;
  }

  // 06/12 (revisión de Ingeniería): lo que llega al línea de Penal (sin uso en Meta) se guarda en Civil, pero el bot no
  // contesta: la ventana de 24 h de Meta es por número y desde el de Civil la respuesta no le llegaría. Queda para
  // una persona (cola de atención de «Hoy»). La crisis de arriba se atiende igual.
  const porLineaArchivada = decidirLineaArchivada(metadata);
  if (porLineaArchivada) {
    try {
      await solicitarAtencion({
        opportunityId,
        contactId: contact.id,
        conversationId: conversation.id,
        motivo: "llego_por_linea_archivada",
        actor: "sistema",
        nota: porLineaArchivada.nota,
      });
    } catch (err) {
      console.error("[linea archivada] No se pudo pasar a atención humana:", err);
    }
    // 06/12 (revisión de Ingeniería): ya no se escribe en admin_notifications (ninguna pantalla la lee y quedaba
    // una fila por mensaje, con cara de envío fallido). Lo visible es la cola de atención de «Hoy» con el motivo
    // «Escribió a la línea de Penal» y, en el chat, el cartel que solo ofrece reabrir con plantilla desde Civil.
    result.respuesta = { responder: false, motivo: porLineaArchivada.motivo } as any;
    return result;
  }

  // 24/10 (decisión de la responsable): un contacto detenido que vuelve a
  // escribir SÍ recibe respuesta del agente (por si dice algo relevante); la
  // detención sigue frenando campañas, seguimientos y recontactos. Solo con
  // el número de una menor o si no se pudo verificar la
  // detención, no se responde y queda para una persona.
  const block = await contactBlockReason(contact.id);
  if (block && (block.minorReported || !block.detentionId)) {
    if (opportunityId) {
      try {
        await setOpportunityState({
          opportunityId,
          dimension: "atencion",
          field: "attention_state",
          value: "requiere_humano",
          actor: "sistema",
          reason: `Escribió un contacto detenido (${block.label})`,
        });
      } catch (err) {
        console.error("[oportunidad] No se pudo marcar atención humana:", err);
      }
    }
    return result;
  }

  // 24/10 (decisión de la responsable): «¿de dónde sacaron mi número?» o
  // «borren mis datos» → disculpa automática, sin explicar el origen (el
  // agente es asesor y no tiene ese dato; lo atiende el equipo de
  // marketing), y se detiene el contacto. No pasa a atención humana.
  // Si ya estaba detenido, la disculpa no se repite: responde el agente con la nota de contacto detenido.
  const juridico = perfilDeArea(area) === "juridico";
  const pedidoDatos = aiReadable && !block ? pideOrigenOBajaDeDatos(body) : null;
  if (pedidoDatos) {
    await atenderPedidoDeDatos({ contact, conversation, pedido: pedidoDatos });
    // Revisión 15/11: si además amenaza o denuncia («borren mis datos o los denuncio»), se avisa igual.
    const amenaza = reclamoEnMensaje(body, { captado, juridico });
    if (amenaza?.tipo === "amenaza_legal") {
      try {
        await solicitarAtencion({ opportunityId, contactId: contact.id, conversationId: conversation.id, motivo: "amenaza_legal", actor: "sistema", nota: amenaza.senal.que, chatYaPausado: true });
      } catch (err) {
        console.error("[oportunidad] No se pudo registrar la amenaza:", err);
      }
    }
    result.respuesta = { responder: false, motivo: "detenido" };
    return result;
  }

  // Marketing (16/10): «Pide presupuesto» capta, pero la venta sigue con la IA hasta el cierre.
  const pidioLlamada = captado;
  if (area === "marketing" && captado) {
    const { data: ml } = await supabase.from("marketing_leads").select("sale_stage").eq("contact_id", contact.id).maybeSingle();
    if (["presupuesto_pedido", "presupuesto_enviado"].includes((ml as any)?.sale_stage)) captado = false;
  }

  // 2 bis) Reclamo serio (13/11): una amenaza legal o denuncia contra nosotros, o
  //    la queja de un cliente captado, abre una incidencia del perfil, pasa a una
  //    persona y el bot no contesta. El enojo y el «no me escriban» no entran acá.
  const reclamo = reclamoEnMensaje(body, { captado, juridico });
  // Revisión 15/11: sin oportunidad igual se atiende (solicitarAtencion la busca o la crea por el contacto).
  if (reclamo) {
    // 15/11 (decisión de la responsable): ante una amenaza o denuncia, disculpa
    // breve, se corta y se avisa (la incidencia ya avisa a los dispositivos).
    // La queja de un cliente captado no se corta: la atiende una persona.
    if (reclamo.tipo === "amenaza_legal" && !block) await disculpaYCorte({ contact, conversation, texto: TEXTO_DISCULPA_AMENAZA, nota: `Amenaza o denuncia: ${reclamo.senal.que}. Disculpa breve y corte (regla 15/11).` });
    try {
      await solicitarAtencion({ opportunityId, contactId: contact.id, conversationId: conversation.id, motivo: reclamo.tipo, actor: "sistema", nota: reclamo.senal.que });
    } catch (err) {
      console.error("[oportunidad] No se pudo registrar el reclamo:", err);
    }
    result.respuesta = { responder: false, motivo: "reclamo_serio" };
    return result;
  }

  // Marketing: si hay un presupuesto listo esperando (avisado con la plantilla o programado para más tarde), se envía
  // ahora que la ventana está abierta y la IA retoma la venta en esta misma respuesta (21/10). 25/12: va después del
  // pedido de datos y del reclamo, y no sale si está detenida, si escribió enojada o si contestó que no.
  let salioElPresupuesto = false;
  if (area === "marketing" && !block) {
    try {
      const rechazo = descarteDe(body)?.etiqueta ?? (esEnojoConNosotros(body) ? "Está enojada con el contacto" : puedePedirBaja(body) ? "Puede haber pedido que no le escriban" : diceAhoraNo(body) ? "Dijo que por ahora no" : null);
      if (rechazo) await retenerPresupuestoPorRechazo(contact.id, rechazo);
      else if (await entregarPresupuestoPendiente(conversation.id)) {
        (conversation as any).ai_enabled = true;
        salioElPresupuesto = true;
      }
    } catch (err) {
      console.error("[presupuesto] No se pudo resolver el presupuesto pendiente:", err);
    }
  }

  // 26/12: si un captado pide que no le escriban o que no lo llamen, se frenan los avisos de la llamada. Va antes de leer el
  // día: a un «no me interesa más» le llegaba el menú «¿qué día te queda mejor?». En Marketing con presupuesto la charla y la
  // baja las sigue el bot.
  const desiste = pidioLlamada && aiReadable && typeof body === "string" ? desisteDeLaLlamada(body) : null;
  const notaDesiste = desiste && opportunityId ? await frenarLlamadaDeCaptado({ contactId: contact.id, opportunityId, baja: desiste === "baja" && captado, now: nowParam ?? new Date() }) : undefined;

  // 3) Un captado que vuelve a escribir: su mensaje queda guardado y pasa a
  //    atención humana prioritaria, sin respuesta comercial automática (C12).
  if (captado && opportunityId) {
    // 05/12: si contesta el día del llamado («el martes a la tarde», «3», «no puedo»),
    // se corre la cita y se le confirma; no hace falta una persona para eso.
    // 25/12: «mañana» de un mensaje que llegó otro día no es mañana: lo coordina una persona.
    const otroDia = !!recibidoAt && fechaAR(recibidoAt) !== fechaAR(nowParam ?? new Date()) && /\b(hoy|ma[nñ]ana)\b/i.test(body ?? "");
    if (!desiste && aiReadable && !otroDia && typeof body === "string" && body.trim()) {
      try {
        if (await atenderRespuestaLlamada({ conversationId: conversation.id, body, now: nowParam ?? new Date() })) {
          result.respuesta = { responder: false, motivo: "captado_mensaje_posterior" };
          return result;
        }
      } catch (err) {
        console.error("[llamada] No se pudo atender la respuesta del día:", err);
      }
    }
    try {
      await solicitarAtencion({
        opportunityId,
        conversationId: conversation.id,
        motivo: "mensaje_posterior_captado",
        actor: "sistema",
        nota: notaDesiste,
      });
    } catch (err) {
      console.error("[oportunidad] No se pudo pedir atención humana para el captado:", err);
    }
    result.respuesta = { responder: false, motivo: "captado_mensaje_posterior" };
    return result;
  }

  // 3 bis) Enojo con nosotros (15/11, decisión de la responsable): disculpa breve
  //    y se corta. Si ya estaba detenido, no se repite la disculpa: silencio.
  if (aiReadable && esEnojoConNosotros(body)) {
    if (!block) await disculpaYCorte({ contact, conversation, texto: TEXTO_DISCULPA_ENOJO, nota: "Enojo con el contacto: disculpa breve y corte (regla 15/11)." });
    result.respuesta = { responder: false, motivo: "detenido" };
    return result;
  }

  // 3 ter) 26/12: un «no compatible» que es lo primero que llega después de una campaña queda para una persona.
  if (sinTurno === "no_compatible" && !block && conversation.ai_enabled && insertedId) {
    try {
      const llegoAt = horaDelProveedor(metadata) ?? Date.parse(recibidoAt ?? new Date().toISOString());
      if (await primeraRespuestaACampana(supabase, { contactId: contact.id, conversationId: conversation.id, messageId: insertedId, llegoAt })) {
        await solicitarAtencion({ opportunityId, contactId: contact.id, conversationId: conversation.id, motivo: "mensaje_no_compatible", actor: "sistema", nota: "Fue su primera respuesta a la campaña." });
        result.respuesta = { responder: false, motivo: "no_legible" };
        return result;
      }
    } catch (err) {
      console.error("[no compatible] No se pudo pasar a atención humana:", err);
    }
  }

  // 3 quater) 26/12 (lineas-06): por una línea con «Agente» destildado, una persona. Va antes de la compuerta: fuera de
  //    horario, con el agente apagado, en pausa o con un adjunto el turno no corre y nadie se enteraba.
  if (!sinTurno) {
    try {
      if (await atenderLineaSinAgente(supabase, conversation.id)) {
        result.respuesta = { responder: false, motivo: "linea_sin_agente" };
        return result;
      }
    } catch (err) {
      // Se sigue: el agente lo vuelve a mirar y el envío automático tampoco sale por esa línea.
      console.error("[linea sin agente] No se pudo pasar a atención humana:", err);
    }
  }

  // 4) Respuesta automática según el origen «respuesta a un entrante»: 24 h
  //    si el perfil la habilitó, el agente está activo, no hay pausa y el
  //    chat no está tomado; si no, el horario general (parche 2.0, 6.3).
  const now = nowParam ?? new Date();
  const pause = await getAutomationPause();
  const rubroId = (contact as any).rubro_id ?? AREA_TO_RUBRO_ID[area] ?? null;
  let entrante24h = false;
  if (rubroId) {
    // select("*"): funciona aunque la migración 0203 todavía no esté aplicada (queda apagado).
    const { data: rubro } = await supabase.from("rubros").select("*").eq("id", rubroId).maybeSingle();
    entrante24h = (rubro as any)?.inbound_24h_enabled === true;
  }
  let agenteActivo = false;
  if (conversation.ai_enabled && !pause.aiRepliesPaused) {
    const { data: agentConfig } = await supabase.from("ai_agents").select("active").eq("area", area).maybeSingle();
    agenteActivo = !!agentConfig?.active && (await agentReadiness(area)).ready;
  }
  const { calendar } = await loadContactCalendar(now);
  const decision = decidirRespuestaEntrante(
    {
      entrante24hHabilitado: entrante24h,
      agenteActivo,
      pausaIa: pause.aiRepliesPaused,
      chatTomado: !conversation.ai_enabled,
      legible: aiReadable,
      detenido: false,
      captado: false,
      // Acaba de llegar un mensaje de la persona: la ventana del canal está abierta.
      ventanaAbierta: true,
    },
    now,
    calendar
  );
  result.respuesta = decision;
  if (!decision.responder) {
    // Adjunto que el agente no puede leer (2.6): si la IA podría responder
    // (misma compuerta, como si fuera texto), se pide que lo escriba. Como
    // mucho una vez cada 30 minutos por conversación (24/10). Sin transcripción.
    if (decision.motivo === "no_legible") {
      const comoTexto = decidirRespuestaEntrante(
        { entrante24hHabilitado: entrante24h, agenteActivo, pausaIa: pause.aiRepliesPaused, chatTomado: !conversation.ai_enabled, legible: true, detenido: false, captado: false, ventanaAbierta: true },
        now,
        calendar
      );
      // 13/11: una reacción (👍, ❤️) no es un audio ni un archivo: no se le pide que «lo escriba».
      // Antes, después de un «Equivocado» + ❤️, el bot contestaba que no podía escuchar audios.
      // 14/11: tampoco un sticker ni un «mensaje no compatible» (en los chats de la v2 esos
      // venían siempre de bots de otros negocios: menús y listas interactivas).
      if (comoTexto.responder && !/^\[(?:Reacción|Sticker|Mensaje no compatible)/.test(String(body ?? ""))) await pedirTexto(supabase, conversation.id, now);
    }
    return result;
  }

  // Un turno vacío ya se registró en el agente. El rescate controla el
  // reintento y la derivación humana, sin volver a procesar el entrante.
  // 26/12: mandar el presupuesto tarda. Si mientras salía llegó otro mensaje, contesta el turno de ese. Uno retenido no: los
  // que le siguen ya no van a tener turno.
  await turnoTrasGuardar(channelType, () => runAgentTurn(conversation.id, salioElPresupuesto && !recibidoAt ? { entrante: insertedId } : {}));
  return result;
}

/**
 * Pedido sobre los datos (24/10): disculpa fija (si la IA puede responder en
 * ese chat) y detención «pidió no ser contactado». La disculpa sale antes de
 * detener: con la detención vigente ya no podría salir.
 */
async function atenderPedidoDeDatos({
  contact,
  conversation,
  pedido,
}: {
  contact: any;
  conversation: any;
  pedido: "origen" | "baja";
}) {
  const pause = await getAutomationPause();
  if (conversation.ai_enabled && !pause.aiRepliesPaused) {
    try {
      await sendOutboundMessage({ conversationId: conversation.id, senderType: "agente_ia", body: TEXTO_DISCULPA_DATOS, origin: "respuesta_entrante" });
    } catch (err) {
      if (!(err instanceof AutomaticSendBlockedError)) console.error("[datos] No se pudo enviar la disculpa:", err);
    }
  }
  try {
    await registrarDetencion({
      contactId: contact.id,
      motivo: "no_contacto",
      actor: "ia",
      nota: pedido === "origen" ? "Preguntó de dónde salieron sus datos: disculpa automática (regla 24/10)." : "Pidió la baja o el borrado de sus datos: disculpa automática (regla 24/10).",
      motivoAtencion: pedido === "origen" ? "pregunta_procedencia" : "solicitud_eliminacion",
    });
  } catch (err) {
    console.error("[datos] No se pudo registrar la detención:", err);
  }
  // Con la detención vigente no se le envían campañas, seguimientos ni recontactos; si vuelve a escribir, el agente lo atiende.
}

/**
 * Disculpa breve y corte (15/11): la disculpa sale antes de detener (con la
 * detención vigente ya no podría salir) y solo si la IA puede responder en ese chat.
 */
async function disculpaYCorte({ contact, conversation, texto, nota }: { contact: any; conversation: any; texto: string; nota: string }) {
  const pause = await getAutomationPause();
  // Revisión 15/11: con el agente del área apagado no sale ninguna respuesta automática (solo se detiene).
  let agenteActivo = false;
  try {
    const { data: ag } = await createAdminClient().from("ai_agents").select("active").eq("area", conversation.area).maybeSingle();
    agenteActivo = !!(ag as any)?.active && (await agentReadiness(conversation.area)).ready;
  } catch {
    agenteActivo = false;
  }
  if (conversation.ai_enabled && !pause.aiRepliesPaused && agenteActivo) {
    try {
      await sendOutboundMessage({ conversationId: conversation.id, senderType: "agente_ia", body: texto, origin: "respuesta_entrante" });
    } catch (err) {
      if (!(err instanceof AutomaticSendBlockedError)) console.error("[enojo] No se pudo enviar la disculpa:", err);
    }
  }
  try {
    await registrarDetencion({ contactId: contact.id, motivo: "enojo", actor: "ia", nota, motivoAtencion: "enojo_por_contacto" });
  } catch (err) {
    console.error("[enojo] No se pudo registrar la detención:", err);
  }
}

/**
 * Un captado que ya no quiere la llamada (26/12): registra la baja si la pidió, frena los avisos y devuelve la nota para
 * quien lo atiende. Nunca lanza: lo que no se pudo hacer queda dicho en la nota, y la nota también en la historia de la
 * ficha, porque si ya esperaba a una persona el pedido de atención no se vuelve a anotar.
 */
async function frenarLlamadaDeCaptado({ contactId, opportunityId, baja, now }: { contactId: string; opportunityId: string; baja: boolean; now: Date }): Promise<string> {
  const falta: string[] = [];
  if (baja) {
    try {
      await registrarDetencion({ contactId, motivo: "no_contacto", actor: "ia", nota: "Ya captado, pidió que no le escriban más.", motivoAtencion: "no_quiere_mensajes" });
    } catch (err) {
      console.error("[llamada] No se pudo registrar la baja del captado:", err);
      falta.push("registrar la baja");
    }
  }
  try {
    await frenarAvisosDeLlamada(contactId, baja ? "Pidió que no le escriban más" : "Dijo que no quiere la llamada: lo confirma una persona", now);
  } catch (err) {
    console.error("[llamada] No se pudieron frenar los avisos:", err);
    falta.push("frenar los avisos de la llamada");
  }
  const dijo = baja ? "Pidió que no le escriban más" : "Dijo que no quiere la llamada";
  const nota = falta.length
    ? `${dijo}. NO se pudo ${falta.join(" ni ")}: hacelo a mano.`
    : baja
      ? `${dijo}: quedó dado de baja y se frenaron los avisos de la llamada.`
      : `${dijo}: se frenaron los avisos. Confirmá si se cancela.`;
  await logOpportunityEvent({ opportunityId, actor: "sistema", dimension: "cita", to: "avisos_frenados", reason: nota }).catch((err) => console.error("[llamada] No se pudo anotar en la ficha:", err));
  return nota;
}

/**
 * Reserva del pedido de texto (una vez cada 30 min) con comparación y
 * reemplazo: si dos audios llegan juntos, solo uno cambia la marca y envía.
 * «reintentar»: no salió nada porque la base o la línea no respondieron (se devuelve la marca).
 */
export async function pedirTexto(supabase: ReturnType<typeof createAdminClient>, conversationId: string, now: Date): Promise<"enviado" | "no" | "reintentar"> {
  const { data: actual, error: sinLeer } = await supabase.from("conversations").select("text_request_at").eq("id", conversationId).maybeSingle();
  if (sinLeer) return "reintentar";
  const previo: string | null = (actual as any)?.text_request_at ?? null;
  if (!correspondePedidoTexto(previo ? new Date(previo) : null, now)) return "no";
  let q: any = supabase.from("conversations").update({ text_request_at: now.toISOString() }).eq("id", conversationId);
  q = previo ? q.eq("text_request_at", previo) : q.is("text_request_at", null);
  const { data: reservada, error: sinReservar } = await q.select("id").maybeSingle();
  if (sinReservar) return "reintentar";
  if (!reservada) return "no";
  try {
    await sendOutboundMessage({ conversationId, senderType: "agente_ia", body: TEXTO_PEDIDO_TEXTO, origin: "respuesta_entrante" });
    return "enviado";
  } catch (err) {
    if (!(err instanceof AutomaticSendBlockedError)) console.error("[adjuntos] No se pudo pedir el texto:", err);
    else if (bloqueoReintentable(err)) {
      await anotar(supabase.from("conversations").update({ text_request_at: previo }).eq("id", conversationId), "adjuntos: devolver la marca del pedido de texto");
      return "reintentar";
    }
    return "no";
  }
}
