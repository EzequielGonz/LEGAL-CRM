import { createHash, randomUUID } from "node:crypto";
import { debeGuardarSinFirma, limitarCuerpoSinFirma } from "@/lib/webhooks/cuerpo-limitado";
import { createAdminClient } from "@/lib/supabase/admin";
import { handleInboundMessage } from "@/lib/inbound";
import { applyDeliveryStatus } from "@/lib/delivery-status";
import { findOrCreateContact, findOrCreateConversation } from "@/lib/contacts";
import { insertMessageRow } from "@/lib/messaging";
import { getAdminPhones } from "@/lib/notify";
import { supabaseAttachmentStore } from "@/lib/adjuntos/guardar";
import { ATTACHMENTS_BUCKET, baseMime, downloadDeadline, extensionFor, storageContentType, storagePathFor, type AttachmentKind } from "@/lib/adjuntos/modelo";
import { descifrar } from "@/lib/wasender/cifrado";
import { anotarArchivoPendiente, ArchivoMuyPesado, bajarArchivo, TOPE_REINTENTO_MS } from "@/lib/wasender/archivo";
import { elegirEco, type PendienteEco, VENTANA_ECO_MS } from "@/lib/wasender/eco";
import { estadoComoMeta, firmaValida, traducirEvento, type ArchivoWasender, type EventoWasender } from "@/lib/wasender/eventos";
import { requiereRevincular } from "@/lib/wasender/reglas";
import { lineaInterna } from "@/lib/wasender/lineas";
import { wasenderHabilitado } from "@/lib/wasender/envio";
import { antesDeProcesar, cambiosDevolver, cambiosTomar, despuesDeProcesar } from "@/lib/wasender/prueba";
import type { Area } from "@/lib/supabase/database.types";
import { esCorteTemporal, EVENTO_CORTE, puedeRetomarTrasCorte, sigueTomadoPorElCorte, tomaEnVuelo, loPuedeContestarElBot } from "@/lib/wasender/corte";
import { COLUMNAS_DE_ESPERA, salioSoloElPresupuesto, sinContenido, type MensajeDelChat } from "@/lib/ai-agent/espera";
import { compuertaDelRescate } from "@/lib/ai-agent/rescate";
import { DETALLE_SIN_NUMERO, DETALLE_SIN_SECRETO, DETALLE_FIRMA_DISTINTA, retenidoSinNumero } from "@/lib/wasender/retenidos";
import { DEVUELTO_AL_ASISTENTE } from "@/lib/atencion/chat";
import { cuandoSePerdio } from "@/lib/opportunities";
import { esperaAUnaPersona, INCIDENCIAS_DE_UNA_PERSONA } from "@/lib/atencion/espera-persona";
import { contactBlockReason, detencionSinVerificar } from "@/lib/detention";
import { puedePedirBaja } from "@/lib/hoy/baja";
import { descarteDe, diceAhoraNo } from "@/lib/hoy/descartes";
import { esEnojoConNosotros } from "@/lib/agentes/crisis-y-enojo";
import { anotar, contar, exigir, FallaDeBase } from "@/lib/base/resultado";

/**
 * Entrada de Wasender (10/11): lo que llega por el webhook de una línea.
 *
 * - Mensaje de una persona → mismo camino que Meta (`handleInboundMessage`,
 *   sin cambios): contacto, oportunidad, chat y bot con su conocimiento.
 * - Estados de entrega → la misma función que usa Meta (`applyDeliveryStatus`).
 * - Eco de lo que mandó el panel → se empareja con su envío (no se duplica).
 * - Mensaje escrito desde el celular → aparece en el chat y el chat queda
 *   tomado por una persona, como «Tomar el chat».
 * - Modo prueba → el chat queda en atención humana entre mensaje y mensaje.
 *
 * Nada de esto toca a Meta. Lo que no se puede procesar queda retenido en
 * `wasender_eventos` con el motivo.
 */

type Db = ReturnType<typeof createAdminClient>;

const TIPO_ADJUNTO: Record<string, AttachmentKind> = { image: "imagen", video: "video", audio: "audio", document: "documento", sticker: "sticker" };

/** Espera antes de volver a buscar el envío del panel (el eco puede llegar antes de que se guarde). */
export const ESPERA_ECO_MS = 4_000;

async function registrarEvento(
  supabase: Db,
  fila: { linea_id: string | null; evento: string | null; resultado: "procesado" | "ignorado" | "retenido" | "error"; detalle?: string | null; payload?: unknown }
) {
  // 19/12 (tanda T3): Supabase no lanza; antes el error de esta bitácora se perdía en silencio.
  await anotar(
    (supabase.from("wasender_eventos" as any) as any).insert({
      linea_id: fila.linea_id,
      evento: fila.evento ? String(fila.evento).slice(0, 100) : null,
      resultado: fila.resultado,
      detalle: fila.detalle ? String(fila.detalle).slice(0, 1000) : null,
      payload: fila.payload ?? null,
    }),
    "registrar evento de wasender"
  );
}

/** Retenidos sin firma de la última hora (null si no se pudo contar). */
async function retenidosUltimaHora(supabase: Db): Promise<number | null> {
  try {
    const { count, error } = await (supabase.from("wasender_eventos" as any) as any)
      .select("id", { count: "exact", head: true })
      .eq("resultado", "retenido")
      .gte("created_at", new Date(Date.now() - 3_600_000).toISOString());
    return error ? null : Number(count ?? 0);
  } catch {
    return null;
  }
}

/** 11/12 noche: sin firma, se guarda recortado y como máximo unos pocos por hora. */
async function registrarSinFirma(supabase: Db, fila: { linea_id: string | null; evento: string | null; detalle: string; payload: unknown }) {
  if (!debeGuardarSinFirma(await retenidosUltimaHora(supabase))) {
    console.warn("[wasender] Demasiados eventos sin firma en la última hora: no se guarda el cuerpo.", { evento: fila.evento });
    return;
  }
  await registrarEvento(supabase, { ...fila, resultado: "retenido", payload: limitarCuerpoSinFirma(fila.payload) });
}

async function canalWhatsApp(supabase: Db, area: Area): Promise<string | null> {
  const { data } = await supabase.from("channels").select("id").eq("area", area).eq("type", "whatsapp").maybeSingle();
  return (data as any)?.id ?? null;
}

/** Contacto y conversación de ese número en el área (los mismos que usaría Meta). */
async function conversacionDe(supabase: Db, area: Area, telefono: string, nombre: string | null) {
  const channelId = await canalWhatsApp(supabase, area);
  if (!channelId) throw new Error(`No existe el canal de WhatsApp del área ${area}.`);
  const { contact } = await findOrCreateContact({ area, channelType: "whatsapp", externalUserId: telefono, phone: telefono, fullName: nombre, source: "organico_whatsapp", channelId });
  const conversation = await findOrCreateConversation({ contactId: contact.id, channelId, area });
  return { contact, conversation };
}

async function yaGuardado(supabase: Db, claveId: string): Promise<boolean> {
  // 19/12 (tanda T3): si la lectura falla, se lanza; no se toma una entrega repetida (o un eco) como mensaje nuevo.
  const data = exigir(await supabase.from("messages").select("id").eq("external_message_id", claveId).is("duplicate_of", null).limit(1).maybeSingle(), "buscar si el mensaje ya estaba guardado");
  return !!data;
}

/** Apaga el bot del chat. Si la base falla, lanza: el webhook lo registra como error y el bot no sigue contestando a ciegas. */
async function tomarSiSigueConIa(supabase: Db, conversationId: string, ahora: Date) {
  exigir(await (supabase.from("conversations") as any).update(cambiosTomar(ahora)).eq("id", conversationId).eq("ai_enabled", true), "tomar el chat de la IA");
}

/**
 * 26/12: toma por un corte temporal. Primero se anota y después se apaga el bot: al revés, si la anotación fallaba, el
 * chat quedaba apagado para siempre. Si no llega a tomarlo, la anotación no coincide con nada.
 */
async function tomarPorCorte(supabase: Db, linea: any, conversationId: string) {
  const ahora = new Date();
  exigir(
    await (supabase.from("wasender_eventos" as any) as any).insert({
      linea_id: linea.id,
      evento: EVENTO_CORTE,
      resultado: "recibido",
      detalle: "La línea estaba sin conexión: el bot retoma el chat cuando vuelva.",
      payload: { conversationId, toma: ahora.toISOString() },
    }),
    "anotar el chat que espera a la línea"
  );
  await tomarSiSigueConIa(supabase, conversationId, ahora);
  // La línea pudo volver mientras se tomaba el chat: ese aviso ya pasó y no se repite. Con el chat ya tomado se relee.
  const actual = await lineaInterna(linea.id, supabase);
  if (actual) await retomarTrasCorte(supabase, actual, conversationId);
}

/** Con cuántos chats se trabaja en una vuelta y cuánto puede tardar: lo que falte lo sigue el latido. */
const TANDA_CORTE = 200;
const PRESUPUESTO_CORTE_MS = 20_000;

/**
 * Anotación: `recibido` = pendiente de devolver (aviso de reconexión y latido); `ignorado` = ya no se devuelve sola
 * porque nadie contestaría lo que quedó, pero sí con el próximo mensaje; `procesado` = resuelta.
 */
type Devolucion = "procesado" | "ignorado" | "recibido";

/**
 * Una pasada por los chats que esperan. El rescate contesta uno por latido y con su compuerta (horario, agente, pausa):
 * se devuelve de a uno y solo si ahora puede contestar. `sinLugar`: los demás siguen a la vista hasta la próxima.
 */
interface PasadaCorte { sinLugar: boolean; botContesta: () => Promise<boolean> }

/** Hasta qué edad del mensaje se devuelve un chat: deja un cuarto de hora de la franja del rescate para que llegue su turno. */
const ESPERA_MAX_CORTE_MIN = 45;

/**
 * 26/12: la línea volvió. Devuelve al bot los chats que tomó el sistema por el corte; nunca los que tomó una persona,
 * los que esperan a una ni los de quien está detenido o dio a entender que no quiere seguir. Con `conversationId` hay un
 * mensaje nuevo que se va a contestar. Lo que no se puede leer queda pendiente, no frena a los demás y se lanza al final.
 */
async function retomarTrasCorte(supabase: Db, linea: any, conversationId?: string, presupuestoMs = PRESUPUESTO_CORTE_MS): Promise<void> {
  if (!puedeRetomarTrasCorte(linea, wasenderHabilitado())) return;
  const inicio = Date.now();
  let consulta = (supabase.from("wasender_eventos" as any) as any).select("id, payload, resultado").eq("linea_id", linea.id).eq("evento", EVENTO_CORTE).in("resultado", conversationId ? ["recibido", "ignorado"] : ["recibido"]);
  if (conversationId) consulta = consulta.eq("payload->>conversationId", conversationId);
  const pendientes = (exigir(await consulta.order("created_at", { ascending: true }).limit(TANDA_CORTE), "leer los chats que esperan a la línea") ?? []) as { id: string; resultado: string; payload: { conversationId: string; toma: string } }[];
  let falla: unknown = null;
  let compuerta: Promise<boolean> | null = null;
  const pasada: PasadaCorte = {
    sinLugar: false,
    botContesta: () => (compuerta ??= compuertaDelRescate(linea.area as Area, linea.rubro_id, new Date()).then((d) => d.responder)),
  };
  for (const p of pendientes) {
    if (pasada.sinLugar || Date.now() - inicio >= presupuestoMs) break;
    try {
      const resultado = await devolverTrasCorte(supabase, linea, p.payload.conversationId, p.payload.toma, conversationId ? null : pasada);
      if (resultado !== p.resultado) await anotar((supabase.from("wasender_eventos" as any) as any).update({ resultado }).eq("id", p.id), "cerrar la espera de la línea");
    } catch (err) {
      console.error(`[wasender] No se pudo devolver el chat ${p.payload.conversationId} tras el corte:`, (err as Error)?.message ?? err);
      falla ??= err;
    }
  }
  if (falla) throw falla;
}

/** El latido sigue lo que quedó pendiente: el aviso de reconexión llega una sola vez y puede no alcanzar o fallar. */
export async function retomarCortesPendientes({ presupuestoMs = 5_000 } = {}, supabase: Db = createAdminClient()): Promise<void> {
  const inicio = Date.now();
  const filas = (exigir(
    await (supabase.from("wasender_eventos" as any) as any).select("linea_id").eq("evento", EVENTO_CORTE).eq("resultado", "recibido").order("created_at", { ascending: false }).limit(1000),
    "leer las líneas con chats que esperan"
  ) ?? []) as { linea_id: string | null }[];
  let falla: unknown = null;
  for (const id of new Set(filas.map((f) => f.linea_id))) {
    const resta = presupuestoMs - (Date.now() - inicio);
    if (resta <= 0) break;
    if (!id) continue;
    try {
      const linea = await lineaInterna(id, supabase);
      if (linea) await retomarTrasCorte(supabase, linea, undefined, resta);
    } catch (err) {
      falla ??= err;
    }
  }
  if (falla) throw falla;
}

/** `pasada`: `null` cuando hay un mensaje nuevo que se va a contestar ahora mismo. */
async function devolverTrasCorte(supabase: Db, linea: any, conversationId: string, toma: string, pasada: PasadaCorte | null): Promise<Devolucion> {
  const chat = exigir(
    await supabase.from("conversations").select("contact_id, ai_enabled, human_takeover_at, wasender_toma_automatica_at").eq("id", conversationId).maybeSingle(),
    "leer el chat que esperaba a la línea"
  ) as any;
  // Recién anotada y con el bot todavía encendido: el pedido del mensaje está por apagarlo.
  if (chat && tomaEnVuelo(chat, toma, new Date())) return "recibido";
  if (!chat || !sigueTomadoPorElCorte(chat, toma)) return "procesado";

  const bloqueo = await contactBlockReason(chat.contact_id);
  if (bloqueo) return detencionSinVerificar(bloqueo) ? "recibido" : "procesado";

  const [opps, incidencias, mensajes] = await Promise.all([
    supabase.from("opportunities").select("id, attention_state, capture_state").eq("contact_id", chat.contact_id).eq("rubro_id", linea.rubro_id),
    (supabase.from("incidences") as any).select("id").eq("contact_id", chat.contact_id).eq("status", "abierta").in("kind", [...INCIDENCIAS_DE_UNA_PERSONA]).limit(1),
    supabase.from("messages").select(`${COLUMNAS_DE_ESPERA}, audio_texto`).eq("conversation_id", conversationId).gte("created_at", toma).order("created_at", { ascending: false }).limit(200),
  ]);
  const oportunidades = (exigir(opps, "leer la atención") ?? []) as { id: string; attention_state: string | null; capture_state: string | null }[];
  const desdeElCorte = (exigir(mensajes, "leer lo que se escribió durante el corte") ?? []) as unknown as (MensajeDelChat & { audio_texto: string | null })[];
  // También lo que dijo en un audio o escribió junto a una foto.
  const escribio = desdeElCorte.filter((m) => m.direction === "entrante").flatMap((m) => [m.body ?? null, m.audio_texto, m.epigrafe ?? null]);
  const esperaPersona = esperaAUnaPersona({
    atenciones: oportunidades.map((o) => o.attention_state),
    captado: oportunidades.some((o) => o.capture_state === "captado"),
    incidenciaAbierta: ((exigir(incidencias, "leer las incidencias") ?? []) as unknown[]).length > 0,
    escribio,
  });
  const leContestaron = desdeElCorte.some((m) => m.sender_type === "admin" && !salioSoloElPresupuesto(m));
  const noQuiereSeguir = escribio.some((t) => !!t && (!!descarteDe(t) || puedePedirBaja(t) || diceAhoraNo(t) || esEnojoConNosotros(t)));
  if (esperaPersona || leContestaron || noQuiereSeguir) return "procesado";
  // Sin un mensaje nuevo, lo que quedó lo contesta el rescate. Si no puede, el chat sigue a la vista para una persona.
  const sinContestar = desdeElCorte.find((m) => m.direction === "entrante" && !sinContenido(m));
  // Se cerró como perdido después de lo que escribió: no se le escribe. Si vuelve a escribir, lo atiende el bot (regla del 24/10).
  if (pasada && oportunidades.length && oportunidades.every((o) => o.capture_state === "perdido")) {
    const cierre = await cuandoSePerdio(oportunidades.map((o) => o.id));
    if (!cierre || !sinContestar || Date.parse(cierre) >= Date.parse(sinContestar.created_at)) return "ignorado";
  }
  if (pasada && sinContestar) {
    if (!loPuedeContestarElBot(sinContestar, new Date(), ESPERA_MAX_CORTE_MIN)) return "ignorado";
    pasada.sinLugar = true;
    if (!(await pasada.botContesta())) return "recibido";
  }

  // Con las dos horas en la condición: si alguien lo tomó en este instante, no se pisa.
  const devueltos = exigir(
    await (supabase.from("conversations") as any)
      .update(DEVUELTO_AL_ASISTENTE)
      .eq("id", conversationId)
      .eq("ai_enabled", false)
      .eq("human_takeover_at", toma)
      .eq("wasender_toma_automatica_at", toma)
      .select("id"),
    "devolver el chat al bot tras el corte"
  ) as { id: string }[] | null;
  if (devueltos?.length) {
    exigir(await supabase.from("conversations").update({ status: "en_conversacion" }).eq("id", conversationId).eq("status", "requiere_atencion_humana"), "sacar el chat de «espera a una persona»");
  }
  return "procesado";
}

/** Mensaje de una persona por una línea de Wasender. */
async function procesarEntrante(supabase: Db, linea: any, ev: Extract<EventoWasender, { tipo: "mensaje" }>): Promise<string> {
  if (!ev.telefono) {
    // 26/12: se guarda lo que dijo (la firma ya se comprobó). Con `exigir`: si no queda guardado, el webhook responde
    // 5xx para que Wasender lo reintente.
    exigir(
      await (supabase.from("wasender_eventos" as any) as any).insert({ linea_id: linea.id, evento: "mensaje", resultado: "retenido", detalle: DETALLE_SIN_NUMERO, payload: retenidoSinNumero(ev) }),
      "guardar el mensaje sin número"
    );
    return "retenido";
  }
  if (await yaGuardado(supabase, ev.claveId)) return "duplicado";

  const area = linea.area as Area;
  const { conversation } = await conversacionDe(supabase, area, ev.telefono, ev.nombre);
  const puedeResponder =
    wasenderHabilitado() && linea.habilitada && linea.responde_con_bot && !linea.archivada_at && linea.estado === "connected";

  // 26/12: si el aviso de reconexión no llegó (o falló), el chat se devuelve con este mensaje.
  if (puedeResponder && !conversation.ai_enabled) {
    await retomarTrasCorte(supabase, linea, conversation.id);
    const actual = exigir(await supabase.from("conversations").select("ai_enabled, human_takeover_at, wasender_toma_automatica_at").eq("id", conversation.id).maybeSingle(), "releer el chat");
    if (actual) Object.assign(conversation, actual);
  }

  // Antes: en modo prueba se devuelve a la IA si el chat lo tomó el modo prueba;
  // si la línea no puede responder, el chat queda para una persona.
  const estadoChat = {
    aiEnabled: !!conversation.ai_enabled,
    humanTakeoverAt: (conversation as any).human_takeover_at ?? null,
    tomaAutomaticaAt: (conversation as any).wasender_toma_automatica_at ?? null,
  };
  if (puedeResponder && antesDeProcesar(estadoChat, !!linea.modo_prueba) === "devolver_a_ia") {
    exigir(await (supabase.from("conversations") as any).update(cambiosDevolver()).eq("id", conversation.id), "devolver el chat a la IA");
  } else if (!puedeResponder && conversation.ai_enabled) {
    if (esCorteTemporal(linea, wasenderHabilitado())) await tomarPorCorte(supabase, linea, conversation.id);
    else await tomarSiSigueConIa(supabase, conversation.id, new Date());
  }

  // 13/11 · El archivo se baja una sola vez: lo usan el guardado y la transcripción del audio. 25/12: si falla, no queda
  // la falla guardada (la transcripción vuelve a intentar en vez de heredarla), salvo que ya haya tardado demasiado: el
  // turno del bot viene después y la función tiene 60 s.
  let bajada: Promise<Uint8Array> | null = null;
  const inicioBajada = Date.now();
  const bajar = () =>
    (bajada ??= bajarArchivo(linea, ev.claveId, ev.archivo!.contenido).catch((err) => {
      if (Date.now() - inicioBajada < TOPE_REINTENTO_MS) bajada = null;
      throw err;
    }));

  const entrante: Parameters<typeof handleInboundMessage>[0] = {
    area,
    channelType: "whatsapp",
    externalUserId: ev.telefono,
    phone: ev.telefono,
    fullName: ev.nombre,
    body: ev.cuerpo,
    isButtonClick: ev.esBoton,
    externalMessageId: ev.claveId,
    messageType: ev.tipoMensaje,
    metadata: { ...ev.metadata, wasender_line_id: linea.id },
    aiReadable: ev.legible,
    // La línea de Meta de la conversación no se toca.
    lineId: null,
    audio: ev.tipoMensaje === "audio" && ev.archivo ? async () => ({ bytes: await bajar(), mime: ev.archivo!.mimeType }) : undefined,
    // 25/12: va antes del turno del bot. Antes, si el bot fallaba, no quedaba ni la marca del archivo.
    alGuardar: ev.archivo ? (ids: IdsDeMensaje) => guardarArchivo(supabase, linea, { claveId: ev.claveId, tipoMensaje: ev.tipoMensaje, archivo: ev.archivo! }, ids, bajar) : undefined,
  };
  let r: Awaited<ReturnType<typeof handleInboundMessage>>;
  try {
    r = await handleInboundMessage(entrante);
  } catch (err) {
    // En modo prueba el chat queda tomado aunque el turno haya fallado: si no, la línea seguiría contestando sola.
    if (despuesDeProcesar(!!linea.modo_prueba) === "tomar") await tomarSiSigueConIa(supabase, conversation.id, new Date());
    throw err;
  }

  if (r.conversationId) {
    await (supabase.from("conversations") as any).update({ wasender_line_id: linea.id }).eq("id", r.conversationId);
    // Después: en modo prueba el chat queda en atención humana (producción no le escribe).
    // 12/11: Wasender entrega cada mensaje dos veces. La entrega repetida no toma el chat:
    // si lo hiciera, apagaría la IA mientras la primera entrega todavía está respondiendo.
    // 19/12 (tanda T3): va antes del archivo; si guardar el archivo falla, el chat igual queda tomado.
    if (r.status !== "duplicado" && despuesDeProcesar(!!linea.modo_prueba) === "tomar") await tomarSiSigueConIa(supabase, r.conversationId, new Date());
  }
  // 25/12: lo que no se reconoce se guarda como llegó, para poder recuperarlo.
  if (r.status === "guardado" && ev.original) {
    await registrarEvento(supabase, { linea_id: linea.id, evento: "mensaje_no_compatible", resultado: "procesado", detalle: "Tipo de mensaje no reconocido: se guarda como llegó.", payload: { claveId: ev.claveId, mensaje: ev.original } });
  }
  return r.status;
}

async function pendientesDe(supabase: Db, conversationId: string): Promise<PendienteEco[]> {
  // 19/12 (tanda T3): si una lectura falla se lanza; con lista vacía el eco del panel se tomaba por mensaje del celular
  // (se duplicaba y se apagaba el bot sin motivo).
  const data = exigir(
    await supabase
      .from("messages")
      .select("id, body, message_type, created_at, metadata")
      .eq("conversation_id", conversationId)
      .eq("direction", "saliente")
      .is("external_message_id", null)
      .order("created_at", { ascending: false })
      .limit(20),
    "leer los envíos pendientes del eco"
  );
  const sinId = (data ?? []) as PendienteEco[];
  const conId = exigir(
    await supabase
      .from("messages")
      .select("id, body, message_type, created_at, metadata")
      .eq("conversation_id", conversationId)
      .eq("direction", "saliente")
      .like("external_message_id", "wasender:%")
      .order("created_at", { ascending: false })
      .limit(20),
    "leer los envíos con id provisorio del eco"
  );
  return [...sinId, ...((conId ?? []) as PendienteEco[])];
}

/** Empareja el eco con el envío del panel. Devuelve true si lo encontró. */
async function emparejar(supabase: Db, linea: any, conversationId: string, claveId: string, eco: { cuerpo: string | null; tipoMensaje: string | null; esArchivo: boolean }): Promise<boolean> {
  const id = elegirEco(await pendientesDe(supabase, conversationId), { ...eco, lineaId: linea.id }, new Date());
  if (!id) return false;
  // 19/12 (tanda T3): si la lectura falla, se lanza antes de escribir (si no, la metadata del mensaje se pisaba).
  const fila = exigir(await supabase.from("messages").select("metadata, external_message_id").eq("id", id).maybeSingle(), "leer el mensaje del eco");
  const metadata = { ...((fila as any)?.metadata ?? {}), wasender_pendiente: false, wasender_clave_id: claveId };
  // Puede lanzar: el reintento vuelve a emparejar, porque el mensaje todavía tiene el id provisorio.
  exigir(await (supabase.from("messages") as any).update({ external_message_id: claveId, metadata }).eq("id", id), "emparejar el eco con el envío");
  // Campañas por Wasender (bloque 3): el destinatario guarda el mismo id, así entregado y leído llegan a la campaña.
  const anterior = (fila as any)?.external_message_id;
  if (typeof anterior === "string" && anterior.startsWith("wasender:")) {
    await pasarIdACampana(supabase, linea, anterior, claveId);
  }
  await reaplicarEstados(supabase, claveId);
  return true;
}

/**
 * 19/12 (tanda T3): el mensaje ya salió y quedó emparejado, así que acá no se lanza: un reintento del webhook
 * daría «duplicado» y la campaña nunca se arreglaría. Se reintenta una vez; si sigue fallando, queda en el
 * registro del servidor y como evento con error de la línea, con los dos ids, para arreglarlo a mano.
 */
async function pasarIdACampana(supabase: Db, linea: any, anterior: string, claveId: string) {
  const pasar = async () => (await supabase.from("campaign_contacts").update({ message_id: claveId }).eq("message_id", anterior)).error;
  let error = await pasar();
  if (error) error = await pasar();
  if (!error) return;
  const detalle = `No se pudo pasar el id del eco a la campaña (${anterior} → ${claveId}): ${error.message ?? "error de la base"}`;
  console.error(`[wasender] ${detalle}`);
  await registrarEvento(supabase, { linea_id: linea.id, evento: "eco_campana", resultado: "error", detalle });
}

/**
 * 12/11: el aviso de entrega puede llegar antes que el eco. En ese momento el mensaje
 * todavía tiene el id provisorio y el estado no encuentra a quién aplicarse (así se
 * perdieron fallos del 10/11). Al emparejar, se vuelven a aplicar los estados guardados.
 */
async function reaplicarEstados(supabase: Db, claveId: string) {
  try {
    const data = exigir(
      await supabase.from("message_status_events").select("raw, status_at").eq("external_message_id", claveId).order("status_at", { ascending: true }).limit(10),
      "leer los estados guardados"
    );
    const vistos = new Set<string>();
    for (const fila of (data ?? []) as any[]) {
      const estado = String(fila?.raw?.status ?? "");
      if (!estado || vistos.has(estado)) continue;
      vistos.add(estado);
      await applyDeliveryStatus(fila.raw);
    }
    if (vistos.size) await textoDeFallaWasender(supabase, claveId);
  } catch (err) {
    // El reintento del webhook no los recupera (el eco ya da «duplicado»): queda el id para revisarlo a mano.
    console.error(`[wasender] No se pudieron reaplicar los estados de ${claveId}:`, err);
  }
}

/** El texto de la falla nombra a Wasender (el genérico dice «Meta informó»). */
async function textoDeFallaWasender(supabase: Db, claveId: string) {
  await supabase
    .from("campaign_contacts")
    .update({ error: "Wasender informó que no se pudo entregar: el número puede no tener WhatsApp." })
    .eq("message_id", claveId)
    .eq("status", "fallo")
    .like("error", "Meta informó%");
}

async function conversacionExistente(supabase: Db, area: Area, telefono: string): Promise<any | null> {
  const channelId = await canalWhatsApp(supabase, area);
  if (!channelId) return null;
  // 19/12 (tanda T3): con error se lanza; antes parecía que no había contacto y se podía crear otro.
  const contacto = exigir(await supabase.from("contacts").select("id").eq("area", area).eq("phone", telefono).maybeSingle(), "buscar el contacto");
  if (!contacto) return null;
  const conv = exigir(
    await supabase.from("conversations").select("*").eq("contact_id", (contacto as any).id).eq("channel_id", channelId).maybeSingle(),
    "buscar la conversación"
  );
  return conv ?? null;
}

/** ¿Es un teléfono del equipo que recibe los avisos internos? Sin chat previo, su eco se ignora. */
async function esTelefonoDelEquipo(telefono: string): Promise<boolean> {
  try {
    const telefonos = await getAdminPhones();
    const digitos = telefono.replace(/\D/g, "");
    return telefonos.some((t) => t.replace(/\D/g, "") === digitos);
  } catch {
    return false;
  }
}

/** ¿Le salió una campaña a este número en los últimos minutos? */
async function campanaRecienEnviada(supabase: Db, area: Area, telefono: string): Promise<boolean> {
  // 19/12 (tanda T3): una falla de la base lanza (el webhook la registra); antes se leía como «sin campaña»
  // y el eco de una campaña podía pasar el chat a atención humana.
  const contacto = exigir(await supabase.from("contacts").select("id").eq("area", area).eq("phone", telefono).maybeSingle(), "buscar el contacto de la campaña");
  if (!contacto) return false;
  const desde = new Date(Date.now() - VENTANA_ECO_MS).toISOString();
  const recientes = contar(
    await supabase
      .from("campaign_contacts")
      .select("id", { count: "exact", head: true })
      .eq("contact_id", (contacto as any).id)
      .in("status", ["enviando", "enviado"])
      .or(`sent_at.gte.${desde},status.eq.enviando`),
    "contar campañas recientes"
  );
  return recientes > 0;
}

/** Mensaje propio: eco de un envío del panel o mensaje escrito desde el celular. */
async function procesarPropio(
  supabase: Db,
  linea: any,
  ev: { claveId: string; telefono: string | null; cuerpo: string | null; tipoMensaje: string | null; esArchivo: boolean; archivo?: ArchivoWasender | null; metadata?: Record<string, unknown> },
  opciones: { soloEco: boolean; esperar?: (ms: number) => Promise<void> }
): Promise<string> {
  if (!ev.telefono) return "sin_numero";
  if (await yaGuardado(supabase, ev.claveId)) return "duplicado";
  const area = linea.area as Area;
  const existente = await conversacionExistente(supabase, area, ev.telefono);
  if (existente && (await emparejar(supabase, linea, existente.id, ev.claveId, ev))) return "eco";

  // Puede que el envío del panel todavía no se haya guardado: se espera un poco y se vuelve a buscar.
  const esperar = opciones.esperar ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  await esperar(ESPERA_ECO_MS);
  if (await yaGuardado(supabase, ev.claveId)) return "duplicado";
  if (existente && (await emparejar(supabase, linea, existente.id, ev.claveId, ev))) return "eco";
  // «message.sent» solo confirma envíos: si no hay envío del panel, no se inventa un mensaje.
  if (opciones.soloEco) return "eco_sin_envio";
  // Campañas (bloque 3): si a este número le salió una campaña hace instantes, es su eco
  // aunque el mensaje todavía no esté guardado. Se espera una vez más y, si no aparece,
  // no se toma como escrito desde el celular (el chat no pasa a atención humana).
  if (await campanaRecienEnviada(supabase, area, ev.telefono)) {
    await esperar(ESPERA_ECO_MS);
    const otra = existente ?? (await conversacionExistente(supabase, area, ev.telefono));
    if (otra && (await emparejar(supabase, linea, otra.id, ev.claveId, ev))) return "eco";
    return "eco_campana";
  }

  // Avisos internos al equipo (bloque 2): su eco no es un chat con un prospecto.
  if (await esTelefonoDelEquipo(ev.telefono)) return "aviso_interno";
  // Lo escribió una persona desde el celular: queda en el chat y el chat pasa a atención humana.
  const { conversation } = existente ? { conversation: existente } : await conversacionDe(supabase, area, ev.telefono, null);
  const ahora = new Date().toISOString();
  // 19/12 (tanda T3): primero se apaga el bot y después se guarda el mensaje. Si apagarlo falla, se lanza antes
  // de guardar: el webhook responde 5xx (ver `reintentar`) para que, si Wasender reintenta, el mensaje no caiga en
  // «duplicado» y vuelva a pasar por acá (con el orden de antes, el bot seguía contestando mientras escribía una
  // persona desde el celular).
  exigir(
    await (supabase.from("conversations") as any)
      .update({
        ai_enabled: false,
        status: "requiere_atencion_humana",
        ai_ack_token: null,
        ai_ack_expires_at: null,
        human_takeover_at: ahora,
        last_message_at: ahora,
        wasender_line_id: linea.id,
      })
      .eq("id", conversation.id),
    "pasar el chat al equipo"
  );
  const guardado = await insertMessageRow(
    supabase,
    {
      conversation_id: conversation.id,
      sender_type: "admin",
      direction: "saliente",
      body: ev.cuerpo ?? "[Mensaje enviado desde el celular]",
      ...(ev.tipoMensaje && ev.tipoMensaje !== "text" ? { message_type: ev.tipoMensaje } : {}),
      metadata: { ...(ev.metadata ?? {}), proveedor: "wasender", wasender_line_id: linea.id, desde_celular: true, ...(ev.archivo ? { con_archivo: true } : {}) },
      external_message_id: ev.claveId,
      delivery_status: "enviado",
      delivery_status_at: ahora,
      origin: "atencion_humana",
    },
    { select: "id" }
  );
  // 25/12: si no se guardó se lanza (la ruta responde 5xx y el reintento lo trae). Antes se perdía del historial sin aviso.
  if (guardado.error?.code === "23505") return "duplicado";
  const messageId = (exigir(guardado, "guardar el mensaje escrito desde el celular") as { id: string } | null)?.id;
  if (messageId && ev.archivo && ev.tipoMensaje) {
    await guardarArchivo(supabase, linea, { claveId: ev.claveId, tipoMensaje: ev.tipoMensaje, archivo: ev.archivo }, { messageId, conversationId: conversation.id, contactId: conversation.contact_id });
  }
  return "desde_celular";
}

type IdsDeMensaje = { messageId: string; conversationId: string; contactId: string };

/**
 * Guarda el archivo de un mensaje en el almacenamiento privado (lo baja si todavía no se bajó). No lanza: el mensaje ya
 * está guardado y un reintento del webhook daría «duplicado». Lo que falla queda como evento con error de la línea.
 */
async function guardarArchivo(
  supabase: Db,
  linea: any,
  ev: { claveId: string; tipoMensaje: string; archivo: ArchivoWasender },
  ids: IdsDeMensaje,
  bajar: () => Promise<Uint8Array> = () => bajarArchivo(linea, ev.claveId, ev.archivo.contenido)
): Promise<void> {
  try {
    await guardarArchivoOLanzar(supabase, linea, ev, ids, bajar);
  } catch (err) {
    console.error("[wasender] No se pudo registrar el archivo:", (err as Error)?.message ?? err);
    await registrarEvento(supabase, { linea_id: linea.id, evento: "archivo", resultado: "error", detalle: `No se pudo registrar el archivo del mensaje ${ids.messageId}: ${(err as Error)?.message ?? err}` });
  }
}

async function guardarArchivoOLanzar(supabase: Db, linea: any, ev: { claveId: string; tipoMensaje: string; archivo: ArchivoWasender }, ids: IdsDeMensaje, bajar: () => Promise<Uint8Array>) {
  const archivo = ev.archivo;
  const kind = TIPO_ADJUNTO[ev.tipoMensaje] ?? "documento";
  const attachmentId = randomUUID();
  const mime = baseMime(archivo.mimeType);
  const base = {
    id: attachmentId,
    message_id: ids.messageId,
    position: 0,
    conversation_id: ids.conversationId,
    contact_id: ids.contactId,
    rubro_id: linea.rubro_id,
    line_id: null,
    area: linea.area,
    channel_type: "whatsapp",
    kind,
    provider_media_id: null,
    source_url: null,
    mime_type: mime,
    file_name: archivo.nombre,
    received_at: new Date().toISOString(),
    expires_at: downloadDeadline("whatsapp", new Date())?.toISOString() ?? null,
  };
  let bytes: Uint8Array;
  let path: string;
  try {
    bytes = await bajar();
    const ext = extensionFor(mime, archivo.nombre);
    path = storagePathFor({ area: linea.area, conversationId: ids.conversationId, attachmentId, ext });
    await supabaseAttachmentStore(supabase).put(path, bytes, storageContentType(mime));
  } catch (err: any) {
    // 25/12: queda «error», que se puede reintentar, con lo necesario para bajarlo guardado aparte. Sin eso, «vencido».
    const muyPesado = err instanceof ArchivoMuyPesado;
    const recuperable = !muyPesado && (await anotarArchivoPendiente(supabase, linea, ev.claveId, archivo.contenido));
    exigir(
      await (supabase.from("message_attachments") as any).insert({
        ...base,
        status: muyPesado ? "demasiado_grande" : recuperable ? "error" : "vencido",
        attempts: 1,
        last_attempt_at: new Date().toISOString(),
        last_error: `No se pudo traer el archivo de Wasender: ${String(err?.message ?? err)}`.slice(0, 500),
      }),
      "marcar el adjunto que no se pudo traer"
    );
    return;
  }
  exigir(
    await (supabase.from("message_attachments") as any).insert({
      ...base,
      size_bytes: bytes.byteLength,
      sha256: createHash("sha256").update(bytes).digest("hex"),
      storage_bucket: ATTACHMENTS_BUCKET,
      storage_path: path,
      status: "guardado",
      attempts: 1,
      last_attempt_at: new Date().toISOString(),
      saved_at: new Date().toISOString(),
    }),
    "registrar el adjunto guardado"
  );
}

export interface ResultadoWebhook {
  ok: boolean;
  motivo?: string;
  resultados: string[];
  /** 19/12 (tanda T3): hubo una falla de la base que cortó un evento antes de guardar; la ruta responde 5xx. */
  reintentar?: boolean;
}

/** Punto de entrada del webhook de una línea. Siempre registra qué pasó. */
export async function procesarWebhook(
  entrada: { lineaId: string; firma: string | null; payload: any },
  deps: { supabase?: Db; esperar?: (ms: number) => Promise<void> } = {}
): Promise<ResultadoWebhook> {
  const supabase = deps.supabase ?? createAdminClient();
  const evento = typeof entrada.payload?.event === "string" ? entrada.payload.event : null;
  let linea: any = null;
  if (/^[0-9a-f-]{36}$/i.test(entrada.lineaId)) {
    try {
      linea = await lineaInterna(entrada.lineaId, supabase);
    } catch (err) {
      // 20/12: si la base falla al leer la línea, no se pierde el mensaje: la ruta responde 5xx para que Wasender reintente.
      if (err instanceof FallaDeBase) return { ok: false, motivo: "base_no_disponible", resultados: [], reintentar: true };
      throw err;
    }
  }
  if (!linea) {
    // 11/12 (auditoría B, C5): sin línea ni firma lo puede mandar cualquiera: se guarda recortado.
    await registrarSinFirma(supabase, { linea_id: null, evento, detalle: "Llegó para una línea que no existe.", payload: entrada.payload });
    return { ok: false, motivo: "linea_desconocida", resultados: [] };
  }
  const secreto = descifrar(linea.webhook_secret_cifrado);
  if (!firmaValida(entrada.firma, secreto)) {
    await registrarSinFirma(supabase, {
      linea_id: linea.id,
      evento,
      detalle: secreto ? DETALLE_FIRMA_DISTINTA : DETALLE_SIN_SECRETO,
      payload: entrada.payload,
    });
    return { ok: false, motivo: "firma_invalida", resultados: [] };
  }

  const resultados: string[] = [];
  let reintentar = false;
  for (const ev of traducirEvento(entrada.payload)) {
    try {
      if (ev.tipo === "sesion") {
        const sinSesion = requiereRevincular(ev.estado);
        const caida = sinSesion || ev.estado === "disconnected";
        // 12/11: si se vuelve a vincular después de quedar sin sesión, el calentamiento empieza de nuevo.
        const revinculada = ev.estado === "connected" && requiereRevincular(linea.estado);
        // 19/12 (tanda T3): si no se pudo guardar (y deshabilitar la línea sin sesión), el aviso de la caída sale igual
        // (nadie más se enteraría) y después se lanza para que el evento quede con error.
        const guardado = await (supabase.from("wasender_lineas" as any) as any)
            .update({
              estado: ev.estado,
              estado_at: new Date().toISOString(),
              ...(sinSesion ? { habilitada: false } : {}),
              ...(revinculada ? { calentamiento_desde: new Date().toISOString() } : {}),
            })
            .eq("id", linea.id);
        // 15/11: aviso al teléfono cuando una línea que andaba se cae (sin datos de personas).
        if (caida && !requiereRevincular(linea.estado) && (sinSesion || linea.estado !== "disconnected")) {
          try {
            const { sendToDevices } = await import("@/lib/push");
            const { NOMBRE_PERFIL, perfilValido } = await import("@/lib/agentes/rubro");
            const { slugDe } = await import("@/lib/wasender/salud");
            // 25/12: con el negocio de la línea. Sin él, la pantalla abría las líneas del último perfil usado.
            const perfil = perfilValido(slugDe(linea.rubro_id));
            await sendToDevices({
              title: `Se desconectó una línea${perfil ? ` · ${NOMBRE_PERFIL[perfil]}` : ""}`,
              body: `La línea «${linea.nombre ?? "sin nombre"}» quedó sin conexión. ${sinSesion ? "Volvé a vincularla y habilitá los envíos." : "Los envíos esperan la reconexión."}`,
              url: perfil ? `/wasender?perfil=${perfil}` : "/wasender",
              tag: `linea-caida:${linea.id}`,
              kind: "aviso",
              rubroId: linea.rubro_id ?? null,
              eventKey: `linea-caida:${linea.id}:${new Date().toISOString().slice(0, 13)}`,
            });
          } catch (err) {
            console.error("[wasender] No se pudo avisar la caída de la línea:", err);
          }
        }
        exigir(guardado, "actualizar el estado de la línea");
        // Los mensajes que vengan en este mismo aviso ya ven el estado nuevo.
        linea = { ...linea, estado: ev.estado, ...(sinSesion ? { habilitada: false } : {}) };
        await retomarTrasCorte(supabase, linea);
        resultados.push(`sesion:${ev.estado}`);
      } else if (ev.tipo === "mensaje") {
        if (!ev.deMi) {
          resultados.push(`entrante:${await procesarEntrante(supabase, linea, ev)}`);
        } else {
          resultados.push(
            `propio:${await procesarPropio(
              supabase,
              linea,
              { claveId: ev.claveId, telefono: ev.telefono, cuerpo: ev.cuerpo, tipoMensaje: ev.tipoMensaje, esArchivo: !!ev.archivo, archivo: ev.archivo, metadata: ev.metadata },
              { soloEco: false, esperar: deps.esperar }
            )}`
          );
        }
      } else if (ev.tipo === "enviado") {
        resultados.push(
          `enviado:${await procesarPropio(supabase, linea, { claveId: ev.claveId, telefono: ev.telefono, cuerpo: ev.cuerpo, tipoMensaje: null, esArchivo: false }, { soloEco: true, esperar: deps.esperar })}`
        );
      } else if (ev.tipo === "estado") {
        if (ev.deMi) {
          await applyDeliveryStatus({ id: ev.claveId, status: estadoComoMeta(ev.estado), timestamp: String(Math.floor(Date.now() / 1000)), recipient_id: ev.telefono });
          if (ev.estado === "fallido") await textoDeFallaWasender(supabase, ev.claveId);
          resultados.push(`estado:${ev.estado}`);
        } else {
          resultados.push("estado:ajeno");
        }
      } else {
        resultados.push(ev.tipo === "qr" ? "qr" : `ignorado:${ev.motivo}`);
      }
    } catch (err: any) {
      console.error("[wasender] Error procesando un evento:", err);
      await registrarEvento(supabase, { linea_id: linea.id, evento, resultado: "error", detalle: String(err?.message ?? err), payload: entrada.payload });
      resultados.push("error");
      // Una falla de la base se puede reintentar; un error de código no (reintentarlo no lo arregla).
      if (err instanceof FallaDeBase) reintentar = true;
    }
  }
  const todoIgnorado = resultados.every((r) => r.startsWith("ignorado") || r === "qr");
  await registrarEvento(supabase, { linea_id: linea.id, evento, resultado: todoIgnorado ? "ignorado" : "procesado", detalle: resultados.join(", ") });
  return { ok: true, resultados, ...(reintentar ? { reintentar: true } : {}) };
}
