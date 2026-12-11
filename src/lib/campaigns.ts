import { insertMessageRow } from "@/lib/messaging";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendWhatsAppTemplate } from "@/lib/whatsapp/client";
import { findOrCreateConversation } from "@/lib/contacts";
import { AUTO_CAMPAIGN_NAME, pickNextMarketingContact } from "@/lib/marketing/outreach";
import { propuestaParaLead } from "@/lib/marketing/propuesta/servicio";
import { markLeadContacted } from "@/lib/marketing/leads";
import { assertOutboundAllowed, getAutomationPause } from "@/lib/automation-pause";
import { contactBlockReason } from "@/lib/detention";
import { campaignReadiness, getProfile } from "@/lib/profiles";
import { buildBodyParameters } from "@/lib/plantillas/catalogo";
import { confirmTemplateLive, recordTemplateSendError } from "@/lib/plantillas";
import { classifySendFailure, failureNote, MAX_TRANSIENT_ATTEMPTS } from "@/lib/envios/errores";
import { randomUUID } from "node:crypto";
import { effectiveSendHours, getSendWindow, startOfArgentinaDay } from "@/lib/horario";
import { loadContactCalendar } from "@/lib/contacto/calendario";
import { clasificarFallaWasender, completarTextoDeCampana, cupoDeLinea, enviosRecientesDeLinea, frenoDeLinea, notaFallaWasender, numeroConWhatsApp, preparacionWasender, proveedorDe } from "@/lib/wasender/campanas";
import { desfaseEnElMinuto, esperaIrregular } from "@/lib/wasender/ritmo";
import { mapConTope } from "@/lib/concurrencia";
import { cortarTanda, elegirTextoAlAzar, esperaParaRepartir, estadoDelPlan, fechaArgentina, instanteDelDia, minutosArgentina, pausaEntreTandas, planDelDia } from "@/lib/wasender/ritmo-humano";
import { enviarPorWasender } from "@/lib/wasender/envio";
import { frenaPorTope, TEXTO_TOPE } from "@/lib/contacto/tope";
import { taparTelefono, taparTelefonosEnObjeto } from "@/lib/privacidad/registros";
import { frenoRespuestaSalteado, PREFIJO_FRENO_RESPUESTA } from "@/lib/wasender/ritmo";
import { FRENO_131049, desdeFreno131049, evaluarFreno131049 } from "@/lib/envios/freno-131049";
import { reordenarPendientesPorGravedad } from "@/lib/campaign-recipients";

// El horario vive en src/lib/horario.ts (sin dependencias, se prueba solo); se
// sigue exportando desde acá para quien ya lo importaba de este archivo.
export { effectiveSendHours, getSendWindow, startOfArgentinaDay };

/**
 * Motor de envío de campañas — modelo "a pasos" (tick-based).
 *
 * Por qué no es un loop síncrono: las funciones serverless de Vercel tienen
 * un tiempo máximo de ejecución (10-60s en plan Hobby, hasta 300s en Pro).
 * El ritmo que necesitamos para no generar bloqueos de WhatsApp — 1 mensaje
 * nuevo cada tanto (un número al azar entre `min_send_delay_seconds` y
 * `max_send_delay_seconds`, para que no sea siempre el mismo intervalo
 * exacto y así se parezca más a una persona mandando mensajes a mano), en
 * lotes de 10, con una pausa de 5 minutos entre lote y lote — implica que
 * una campaña real puede tardar horas en terminar. Ninguna función
 * serverless puede quedarse "despierta" tanto tiempo dentro de una sola
 * request.
 *
 * En cambio: cada invocación de `tickCampaign` manda COMO MÁXIMO un mensaje
 * (o ninguno, si todavía no le toca por el ritmo configurado) y guarda en la
 * fila de `campaigns` el estado necesario para saber cuándo le toca el
 * próximo (`last_sent_at`, `sent_in_batch`, `batch_paused_until`). Algo
 * externo (un cron gratuito que pega a `/api/campaigns/tick` cada 1 minuto,
 * ver docs/SETUP.md) es quien "hace latir" el envío. Así cada request dura
 * milisegundos, sin importar cuántas horas tarde la campaña completa.
 */

// La plantilla sale del catálogo (pregunta 22): nombre, idioma y variables
// tal como los informa Meta. Cada variable se completa con la fuente que se
// eligió al asignarla a la línea (nombre del contacto, nombre de
// presentación o nombre del perfil o marca, cargados a mano en el perfil).
// Si falta un dato, ese envío no sale: nunca se manda una variable vacía.

/**
 * Devuelve un entero al azar entre min y max (ambos inclusive). Se usa para
 * que el tiempo entre mensajes no sea siempre el mismo número exacto — así
 * el envío se parece más al ritmo irregular de una persona mandando
 * mensajes a mano, en vez de un número fijo repetido cientos de veces
 * seguidas (un patrón fácil de detectar).
 */
export function randomInt(min: number, max: number): number {
  const lo = Math.min(min, max);
  const hi = Math.max(min, max);
  return Math.floor(Math.random() * (hi - lo + 1)) + lo;
}

export class CampaignNotReadyError extends Error {
  missing: string[];
  constructor(missing: string[]) {
    super(`Falta configurar antes de lanzar: ${missing.join("; ")}.`);
    this.name = "CampaignNotReadyError";
    this.missing = missing;
  }
}

export interface TickResult {
  campaignId: string;
  action:
    | "sent"
    | "failed_send"
    | "waiting_interval"
    | "batch_pause"
    | "daily_limit_reached"
    | "outside_send_window"
    | "finished"
    | "not_running"
    /** otra ejecución está procesando esta campaña (no se hizo nada) */
    | "busy";
  detail?: string;
}

/** Vigencia del bloqueo por campaña (segundos): vence solo si la ejecución se corta. */
export const TICK_LOCK_SECONDS = 120;
/** 22/11: campañas que se procesan a la vez en el latido, tiempo máximo por campaña y tiempo para empezar nuevas. */
export const CAMPANAS_EN_PARALELO = 5;
export const TIEMPO_MAXIMO_POR_GRUPO_MS = 30_000;
export const PRESUPUESTO_CAMPANAS_MS = 35_000;
/** Una reserva más vieja que esto se considera cortada (segundos). */
export const CLAIM_LEASE_SECONDS = 600;

interface ClaimedRecipient {
  id: string;
  contact_id: string;
  full_name: string | null;
  phone: string | null;
  attempts: number;
}

type FinishStatus = "enviado" | "fallo" | "opt_out" | "pendiente" | "revisar";

/**
 * Cierra la reserva de un destinatario con su resultado. Solo quien tiene
 * la reserva (token) puede cerrarla. Reintenta ante fallas al guardar; si
 * igual no se puede, la fila queda reservada y la recuperación la pasa a
 * revisión (si ya se había llamado a Meta) o de vuelta a la cola (si no).
 */
export async function finishClaim(
  supabase: ReturnType<typeof createAdminClient>,
  claimId: string,
  token: string,
  status: FinishStatus,
  opts: { messageId?: string | null; error?: string | null; uncertain?: boolean } = {},
  retries = 3
): Promise<boolean> {
  for (let attempt = 1; attempt <= retries; attempt++) {
    const { data, error } = await supabase.rpc("campaign_finish_send", {
      p_campaign_contact: claimId,
      p_token: token,
      p_status: status,
      p_message_id: opts.messageId ?? null,
      p_error: opts.error ?? null,
      p_uncertain: opts.uncertain ?? false,
    });
    if (!error) return data === true;
    console.error(`[campaigns] No se pudo guardar el resultado (${status}) del destinatario ${claimId}, intento ${attempt}:`, error.message);
    if (attempt < retries) await new Promise((r) => setTimeout(r, 200 * attempt * attempt));
  }
  return false;
}

/**
 * Intenta avanzar UNA campaña un paso: manda un mensaje si ya le toca según
 * el ritmo configurado, o no hace nada y explica por qué en `detail`.
 * Nunca bloquea esperando — siempre vuelve casi al instante.
 *
 * Concurrencia: una sola ejecución por campaña (bloqueo con vencimiento) y
 * una sola por destinatario (reserva atómica en la base). Dos ticks
 * simultáneos nunca le envían dos veces a la misma persona.
 */
export async function tickCampaign(
  campaignId: string,
  /** `now`: hora de referencia para horario, días y ritmo (solo pruebas; por defecto, la actual). */
  opts: { now?: Date } = {}
): Promise<TickResult> {
  const supabase = createAdminClient();
  const token = randomUUID();
  const { data: locked, error: lockError } = await supabase.rpc("campaign_tick_lock", {
    p_campaign: campaignId,
    p_token: token,
    p_seconds: TICK_LOCK_SECONDS,
  });
  if (lockError) {
    return { campaignId, action: "not_running", detail: `No se pudo tomar el bloqueo de la campaña: ${lockError.message}` };
  }
  if (locked !== true) {
    return { campaignId, action: "busy", detail: "Otra ejecución está procesando esta campaña." };
  }
  try {
    // Reservas que quedaron de una ejecución cortada: sin marca de inicio
    // vuelven a la cola; con marca, a revisión (no se reenvían solas).
    await supabase.rpc("campaign_recover_stale", { p_campaign: campaignId, p_lease_seconds: CLAIM_LEASE_SECONDS });
    return await tickLocked(supabase, campaignId, token, opts.now ?? new Date());
  } finally {
    await supabase.rpc("campaign_tick_unlock", { p_campaign: campaignId, p_token: token });
  }
}

async function tickLocked(
  supabase: ReturnType<typeof createAdminClient>,
  campaignId: string,
  token: string,
  now: Date
): Promise<TickResult> {
  const { data: campaign, error: campaignError } = await supabase
    .from("campaigns")
    .select("*")
    .eq("id", campaignId)
    .single();

  if (campaignError || !campaign) {
    return { campaignId, action: "not_running", detail: "Campaña no encontrada" };
  }

  if (campaign.status !== "en_curso") {
    return { campaignId, action: "not_running", detail: `Estado actual: ${campaign.status}` };
  }

  // Pausa general (Configuración → Pausa general): no sale ningún envío
  // automático. La campaña conserva su cola, su ritmo y sus contadores.
  const pause = await getAutomationPause();
  if (pause.outboundPaused) {
    return { campaignId, action: "not_running", detail: "Pausa general de envíos automáticos activa" };
  }
  if (campaign.archived_at) {
    return { campaignId, action: "not_running", detail: "Campaña archivada" };
  }
  // Días de ejecución (1 = lunes … 6 = sábado, hora Argentina; los domingos no se envía).
  if (Array.isArray(campaign.run_days) && campaign.run_days.length > 0) {
    const artDay = new Date(now.getTime() - 3 * 60 * 60 * 1000).getUTCDay(); // 0 = domingo
    const isoDay = artDay === 0 ? 7 : artDay;
    if (!campaign.run_days.includes(isoDay)) {
      return { campaignId, action: "outside_send_window", detail: "Hoy no es un día de ejecución de esta campaña." };
    }
  }
  // Configuración del perfil, línea asignada (bloque 1.4) y plantilla del
  // catálogo (pregunta 22): si falta algo, no envía y el envío queda pendiente.
  // 10/11: una campaña puede enviar por Wasender. El motor y el ritmo son los
  // mismos; cambian la preparación (línea y plantilla propias), el envío y el
  // registro en el chat.
  const porWasender = proveedorDe(campaign) === "wasender";
  const wa = porWasender ? await preparacionWasender(campaign as any, supabase) : null;
  if (wa && (!wa.ready || !wa.linea || !wa.plantilla)) {
    // 12/11: antes la campaña seguía «en curso» sin enviar y retomaba sola al volver la línea.
    // Ahora se pausa con el motivo y solo se reanuda a mano.
    const motivo = `Se pausó sola: ${wa.missing.join("; ")}. Revisalo y reanudala a mano.`.slice(0, 500);
    await (supabase.from("campaigns") as any).update({ status: "pausada", pause_reason: motivo, paused_at: new Date().toISOString() }).eq("id", campaignId).eq("status", "en_curso");
    return { campaignId, action: "not_running", detail: motivo };
  }
  // Límite del día de la línea de Wasender (sumando todas las campañas que la usan).
  // 12/11: el límite es el menor entre el elegido y el del calentamiento de la línea.
  // 14/11: plan del día de la línea (arranque, cierre, pausas y cantidad distintos cada día).
  const planWa = wa?.linea ? (() => {
    const h = effectiveSendHours(campaign);
    return planDelDia(wa.linea!.id, fechaArgentina(now), { inicio: h.start, fin: h.end });
  })() : null;
  // 14/11: cuánto le falta hoy a la línea, para repartir los envíos hasta el cierre del plan.
  let faltanHoyWa = Number.POSITIVE_INFINITY;
  if (wa?.linea) {
    const cupo = await cupoDeLinea(wa.linea, startOfArgentinaDay(now), now, supabase, planWa?.factorCupo ?? 1);
    faltanHoyWa = cupo.delDia - cupo.enviadosHoy;
    if (cupo.agotado) return { campaignId, action: "daily_limit_reached", detail: cupo.detalle };
    // Freno automático: si los últimos envíos fallaron o no se entregaron, se pausa sola.
    const freno = await frenoDeLinea(wa.linea.id, now, supabase, { sinFrenoPorRespuesta: frenoRespuestaSalteado((campaign as any).freno_respuesta_ignorado_at, now) });
    if (freno) {
      await (supabase.from("campaigns") as any).update({ status: "pausada", pause_reason: freno.slice(0, 500), paused_at: new Date().toISOString() }).eq("id", campaignId).eq("status", "en_curso");
      return { campaignId, action: "not_running", detail: freno };
    }
  }
  const readiness = wa ? null : await campaignReadiness(campaign);
  if (readiness && (!readiness.ready || !readiness.line || !readiness.template)) {
    return { campaignId, action: "not_running", detail: `Falta configurar: ${readiness.missing.join("; ")}` };
  }
  // 10/12 (urgentes): freno por Meta 131049 (tope de marketing por persona). Si en los últimos 40 intentos
  // (desde que se reanudó y en las últimas 48 h) la mitad o más volvió con 131049, se pausa sola.
  if (!wa) {
    const freno131049 = await frenoPor131049(supabase, campaignId, (campaign as any).reanudada_at ?? null, now);
    if (freno131049) {
      await (supabase.from("campaigns") as any).update({ status: "pausada", pause_reason: freno131049.slice(0, 500), paused_at: new Date().toISOString() }).eq("id", campaignId).eq("status", "en_curso");
      return { campaignId, action: "not_running", detail: freno131049 };
    }
  }
  const line = readiness?.line ?? null;
  const resolved = readiness?.template ?? null;
  const template = resolved?.template ?? null;
  // Límite diario de la línea (sumando todas las campañas que la usan).
  if (line?.daily_limit) {
    const { data: lineCampaigns } = await supabase.from("campaigns").select("id").eq("line_id", line.id);
    const { count: sentByLine } = await supabase
      .from("campaign_contacts")
      .select("id", { count: "exact", head: true })
      .in("campaign_id", (lineCampaigns ?? []).map((c: any) => c.id))
      .in("status", ["enviado", "entregado", "leido", "respondio"])
      .gte("sent_at", startOfArgentinaDay(now).toISOString());
    if ((sentByLine ?? 0) >= line.daily_limit) {
      return { campaignId, action: "daily_limit_reached", detail: `La línea «${line.label}» llegó a su límite de ${line.daily_limit} envíos por hoy.` };
    }
  }
  const profile = wa ? wa.perfil : await getProfile(line!.rubro_id);
  const senderName = profile?.agent_presentation_name?.trim() ?? "";
  const brandName = profile?.brand_name?.trim() ?? "";

  // 0) ¿Estamos dentro del horario permitido de envío? No tocamos el
  // ritmo/pacing acá: apenas vuelva a estar en horario, la campaña sigue
  // exactamente donde había quedado (no hace falta "Reanudar" a mano cada
  // mañana, se despierta sola).
  // Calendario de contacto (bloque 2.0): si no se puede leer, no se envía.
  const contactCalendar = await loadContactCalendar(now);
  if (contactCalendar.error) {
    return { campaignId, action: "not_running", detail: contactCalendar.error };
  }
  const sendWindow = getSendWindow(campaign, now, contactCalendar.calendar.exceptions);
  if (!sendWindow.withinWindow) {
    const hours = effectiveSendHours(campaign);
    return {
      campaignId,
      action: "outside_send_window",
      detail: `Fuera del horario permitido (lunes a sábado, ${hours.start}-${hours.end}hs, Argentina, con las excepciones del calendario). Reanuda el ${sendWindow.opensAt.toLocaleString(
        "es-AR",
        { timeZone: "America/Argentina/Buenos_Aires", hourCycle: "h23", weekday: "long", hour: "2-digit", minute: "2-digit" }
      )}.`,
    };
  }

  // 0 bis) Solo Wasender (14/11): el plan del día de la línea. Antes del arranque
  // o durante una pausa del día, la campaña queda en pausa hasta esa hora; después
  // del cierre, espera a mañana. Meta no pasa por acá.
  if (planWa) {
    const estado = estadoDelPlan(planWa, minutosArgentina(now));
    if (!estado.puede) {
      if (estado.reanuda !== null) {
        const hasta = instanteDelDia(now, estado.reanuda);
        if (!campaign.batch_paused_until || new Date(campaign.batch_paused_until) < hasta) {
          await supabase.from("campaigns").update({ batch_paused_until: hasta.toISOString() }).eq("id", campaignId);
        }
        return { campaignId, action: "batch_pause", detail: estado.detalle };
      }
      return { campaignId, action: "outside_send_window", detail: estado.detalle };
    }
  }

  // 1) ¿Está en la pausa larga entre lotes?
  if (campaign.batch_paused_until) {
    const pausedUntil = new Date(campaign.batch_paused_until);
    if (now < pausedUntil) {
      return {
        campaignId,
        action: "batch_pause",
        detail: `En pausa entre lotes hasta ${pausedUntil.toLocaleTimeString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hourCycle: "h23" })}`,
      };
    }
    // Ya pasó la pausa: la cerramos y arrancamos un lote nuevo.
    await supabase
      .from("campaigns")
      .update({ batch_paused_until: null, sent_in_batch: 0 })
      .eq("id", campaignId);
    campaign.batch_paused_until = null;
    campaign.sent_in_batch = 0;
  }

  // 2) ¿Llegó al límite diario?
  if (campaign.daily_send_limit) {
    const startOfToday = startOfArgentinaDay(now);

    const { count: sentToday } = await supabase
      .from("campaign_contacts")
      .select("*", { count: "exact", head: true })
      .eq("campaign_id", campaignId)
      .in("status", ["enviado", "entregado", "leido", "respondio"])
      .gte("sent_at", startOfToday.toISOString());

    if (wa) faltanHoyWa = Math.min(faltanHoyWa, campaign.daily_send_limit - (sentToday ?? 0));
    // 14/11 (solo Wasender): el límite de la campaña frena el día, no la campaña: mañana sigue sola
    // (lunes a sábado sin tener que reanudarla a mano). Meta queda como estaba.
    if (wa && (sentToday ?? 0) >= campaign.daily_send_limit) {
      return { campaignId, action: "daily_limit_reached", detail: `La campaña llegó a su límite de ${campaign.daily_send_limit} envíos por hoy. Mañana sigue sola.` };
    }
    if ((sentToday ?? 0) >= campaign.daily_send_limit) {
      await supabase
        .from("campaigns")
        .update({ status: "pausada", pause_reason: "Límite diario alcanzado", paused_at: new Date().toISOString() })
        .eq("id", campaignId);
      return { campaignId, action: "daily_limit_reached" };
    }
  }

  // 3) ¿Ya pasó el intervalo (al azar, entre min y max) desde el último
  // mensaje? `next_delay_seconds` es el número que se sorteó la vez pasada
  // específicamente para esta espera; si todavía no hay ninguno sorteado
  // (primer mensaje de la campaña) usamos el mínimo configurado.
  if (campaign.last_sent_at) {
    const elapsedMs = now.getTime() - new Date(campaign.last_sent_at).getTime();
    const neededMs = (campaign.next_delay_seconds ?? campaign.min_send_delay_seconds) * 1000;
    if (elapsedMs < neededMs) {
      return {
        campaignId,
        action: "waiting_interval",
        detail: `Faltan ${Math.ceil((neededMs - elapsedMs) / 1000)}s para el próximo envío`,
      };
    }
  }

  // 12/11 (solo Wasender): unos segundos al azar antes de enviar, para que los
  // mensajes no salgan siempre en el segundo 00 de cada minuto.
  if (wa && process.env.NODE_ENV !== "test") {
    await new Promise((r) => setTimeout(r, desfaseEnElMinuto(Math.random, 20) * 1000));
  }

  // 4) Reserva atómica del próximo destinatario. Primero los de prioridad
  // alta (fractura/muerte/amputación, priority=0) y dentro de cada nivel en
  // el orden en que se agregaron (`queued_at`). Ver computeCampaignPriority.
  // Marketing elige al lead más calificado y reserva ese destinatario.
  let claimed: ClaimedRecipient | null = null;
  let marketingHook: string | null = null;
  let marketingLeadId = "";

  if (campaign.area === "marketing") {
    // Marketing: no se va en orden de carga. Se elige al lead más calificado ya
    // analizado y el mensaje lleva el "gancho" del análisis (ver marketing/outreach.ts).
    const pick = await pickNextMarketingContact(campaignId);
    if (pick.kind === "waiting") {
      return { campaignId, action: "waiting_interval", detail: pick.detail };
    }
    if (pick.kind === "ready") {
      const { data } = await supabase.rpc("campaign_claim_recipient", {
        p_campaign_contact: pick.campaignContactId,
        p_token: token,
      });
      const row = Array.isArray(data) ? data[0] : null;
      if (!row) return { campaignId, action: "busy", detail: "Ese destinatario ya lo tomó otra ejecución." };
      claimed = { ...row, full_name: pick.name };
      marketingHook = pick.hook;
      marketingLeadId = pick.leadId;
    }
  } else {
    const { data, error } = await supabase.rpc("campaign_claim_next", { p_campaign: campaignId, p_token: token });
    if (error) return { campaignId, action: "not_running", detail: `No se pudo reservar el próximo destinatario: ${error.message}` };
    claimed = (Array.isArray(data) ? data[0] : null) ?? null;
  }

  if (!claimed) {
    // La campaña de prospección automática nunca se da por terminada: se
    // queda esperando leads nuevos que vayan saliendo del análisis.
    if (campaign.area === "marketing" && campaign.name === AUTO_CAMPAIGN_NAME) {
      return { campaignId, action: "waiting_interval", detail: "Sin leads calificados por contactar por ahora" };
    }
    // Termina solo cuando no queda nada pendiente ni en envío (lo que está a
    // revisar lo decide una persona).
    const { count: open } = await supabase
      .from("campaign_contacts")
      .select("id", { count: "exact", head: true })
      .eq("campaign_id", campaignId)
      .in("status", ["pendiente", "enviando"]);
    if ((open ?? 0) > 0) {
      return { campaignId, action: "waiting_interval", detail: "Hay destinatarios en envío por otra ejecución" };
    }
    await supabase
      .from("campaigns")
      .update({ status: "finalizada", finished_at: now.toISOString() })
      .eq("id", campaignId);
    return { campaignId, action: "finished" };
  }

  const claim = claimed;
  const phone = claim.phone;
  const name = claim.full_name ?? "";

  // Detención persistente: un contacto detenido nunca recibe el envío,
  // aunque esté en la cola. Queda registrado y no cuenta para el ritmo.
  const block = await contactBlockReason(claim.contact_id);
  if (block) {
    await finishClaim(supabase, claim.id, token, "opt_out", { error: `Detenido: ${block.label}` });
    return { campaignId, action: "failed_send", detail: `Contacto detenido (${block.label}), no se envió` };
  }

  // 15/11: tope único de 3 automáticos sin respuesta por persona (todas sus campañas y seguimientos).
  if (await frenaPorTope(claim.contact_id, supabase)) {
    // No es una baja: queda como «no enviado» con el motivo (no cuenta en las bajas de la campaña).
    await finishClaim(supabase, claim.id, token, "fallo", { error: `Tope por persona: ${TEXTO_TOPE}` });
    return { campaignId, action: "failed_send", detail: TEXTO_TOPE };
  }

  if (!phone) {
    // No cuenta como intento de envío real: no tocamos el ritmo, así el
    // próximo tick prueba con el siguiente contacto sin esperar de más.
    await finishClaim(supabase, claim.id, token, "fallo", { error: "Sin teléfono" });
    return { campaignId, action: "failed_send", detail: "Contacto sin teléfono" };
  }

  // 12/11 (solo Wasender): se consulta si el número tiene WhatsApp antes de escribirle.
  // Escribirle a números que no existen es de lo que más daña a una línea. Si Wasender
  // no contesta la consulta, se sigue como siempre. No cuenta para el ritmo.
  if (wa?.linea && (await numeroConWhatsApp(wa.linea, phone)) === false) {
    await finishClaim(supabase, claim.id, token, "fallo", { error: "Sin WhatsApp: el número no tiene cuenta. No se le envió." });
    return { campaignId, action: "failed_send", detail: "El número no tiene WhatsApp: no se envió" };
  }

  // Variables de la plantilla con las fuentes elegidas. Si falta un dato de
  // este contacto, su envío no sale (nunca con una variable vacía).
  const built = resolved
    ? buildBodyParameters(resolved.analysis, resolved.sources, {
        "contacto.nombre": name,
        "perfil.presentacion": senderName,
        "perfil.marca": brandName,
      })
    : { ok: true as const, parameters: [] as Extract<ReturnType<typeof buildBodyParameters>, { ok: true }>["parameters"] };
  // Wasender: el texto de la plantilla propia, con la variante de esta persona.
  // 13/11: con rotación, a cada persona le toca una de las plantillas de inicio del perfil.
  // 14/11: plantilla y texto al azar en cada envío, sin repetir las últimas plantillas de la
  // línea ni un texto parecido a los recientes (también con una sola plantilla: elige variante).
  const eleccionWa = wa
    ? elegirTextoAlAzar(wa.rotacion.length ? wa.rotacion : [wa.plantilla!], await enviosRecientesDeLinea(wa.linea!.id, supabase))
    : null;
  const plantillaWa = wa ? eleccionWa?.plantilla ?? wa.plantilla! : null;
  const textoWasender = plantillaWa
    ? completarTextoDeCampana(eleccionWa?.texto ?? plantillaWa.cuerpo, { nombre: name, asesor: senderName, marca: brandName })
    : null;
  if (!built.ok) {
    const what = built.missing.map((m) => `${m.label} para ${m.variable}`).join(", ");
    // Igual que "Sin teléfono": no hubo intento contra la API, no cuenta para el ritmo.
    await finishClaim(supabase, claim.id, token, "fallo", { error: `No se envió: falta ${what}` });
    return { campaignId, action: "failed_send", detail: `Falta ${what}` };
  }

  // 04/12: plantilla con documento en el encabezado = propuesta en PDF de Marketing, hecha
  // con Gemini para este negocio. Sin PDF no sale el mensaje (no cuenta para el ritmo).
  let headerDocument: { link: string; filename: string } | null = null;
  if (!wa && resolved?.analysis?.header?.format === "DOCUMENT") {
    if (campaign.area !== "marketing") {
      await finishClaim(supabase, claim.id, token, "fallo", { error: "La plantilla lleva un documento: solo Marketing arma la propuesta en PDF." });
      return { campaignId, action: "failed_send", detail: "Plantilla con documento fuera de Marketing" };
    }
    const prop = await propuestaParaLead(marketingLeadId, name);
    if (!prop.ok) {
      await finishClaim(supabase, claim.id, token, "fallo", { error: `No se envió: ${prop.motivo}` });
      return { campaignId, action: "failed_send", detail: prop.motivo };
    }
    headerDocument = { link: prop.link, filename: prop.filename };
  }

  // Revalidación inmediatamente antes de llamar a Meta: pausa general,
  // estado de la campaña y detención, leídos de nuevo.
  const [pauseNow, { data: fresh }, blockNow] = await Promise.all([
    getAutomationPause(),
    supabase.from("campaigns").select("status, archived_at").eq("id", campaignId).maybeSingle(),
    contactBlockReason(claim.contact_id),
  ]);
  const stopReason = pauseNow.outboundPaused
    ? "Pausa general de envíos automáticos activa"
    : !fresh || fresh.status !== "en_curso" || fresh.archived_at
    ? `La campaña cambió de estado (${fresh?.archived_at ? "archivada" : fresh?.status ?? "sin datos"})`
    : blockNow
    ? `Contacto detenido (${blockNow.label})`
    : null;
  if (stopReason) {
    await finishClaim(supabase, claim.id, token, blockNow ? "opt_out" : "pendiente", {
      error: blockNow ? `Detenido: ${blockNow.label}` : null,
    });
    return { campaignId, action: "not_running", detail: `${stopReason}: no se envió` };
  }

  // Marca de inicio: a partir de acá, si la ejecución se corta, el caso va a
  // revisión y nunca se reenvía solo.
  const { data: marked } = await supabase.rpc("campaign_mark_sending", { p_campaign_contact: claim.id, p_token: token });
  if (marked !== true) {
    return { campaignId, action: "busy", detail: "La reserva de este destinatario ya no está vigente: no se envió" };
  }

  const sentInBatchAfter = campaign.sent_in_batch + 1;
  // 14/11 (solo Wasender): tandas de largo variable y pausas entre tandas de largo variable.
  const batchDone = wa ? cortarTanda(sentInBatchAfter, campaign.batch_size) : sentInBatchAfter >= campaign.batch_size;
  const batchPauseSeconds = wa ? pausaEntreTandas(campaign.batch_pause_seconds) : campaign.batch_pause_seconds;
  const pacingUpdate = {
    last_sent_at: now.toISOString(),
    sent_in_batch: batchDone ? 0 : sentInBatchAfter,
    batch_paused_until: batchDone
      ? new Date(now.getTime() + batchPauseSeconds * 1000).toISOString()
      : null,
    // Sorteamos ACÁ el tiempo de espera hasta el próximo mensaje (no un
    // número fijo): así cada intervalo entre mensajes es distinto, dentro
    // del rango configurado, simulando el ritmo irregular de una persona.
    // 12/11 (solo Wasender): además, una de cada diez esperas es más larga.
    // 14/11: el plan del día hace las esperas un poco más ágiles o más tranquilas según el día.
    // 14/11 (segunda vuelta): nunca más rápido de lo necesario para repartir lo que falta del día hasta el cierre.
    next_delay_seconds: wa
      ? Math.max(
          esperaIrregular(
            Math.round(campaign.min_send_delay_seconds * (planWa?.factorEspera ?? 1)),
            Math.round(campaign.max_send_delay_seconds * (planWa?.factorEspera ?? 1))
          ),
          planWa ? esperaParaRepartir(planWa, minutosArgentina(now), faltanHoyWa - 1) : 0
        )
      : randomInt(campaign.min_send_delay_seconds, campaign.max_send_delay_seconds),
  };

  let sendResult: any;
  let envioWasender: Awaited<ReturnType<typeof enviarPorWasender>> | null = null;
  try {
    if (wa) {
      envioWasender = await enviarPorWasender({ lineaId: wa.linea!.id, to: phone, body: textoWasender!, plantilla: plantillaWa!.nombre }, { supabase });
      // Sin identificador no se puede confirmar el envío: igual que con Meta, va a revisión.
      if (!envioWasender.externalId) throw Object.assign(new Error("Wasender respondió sin el identificador del mensaje."), { sinConfirmar: true });
      sendResult = { messages: [{ id: envioWasender.externalId }] };
    } else {
      sendResult = await sendWhatsAppTemplate(
        campaign.area,
        phone,
        template!.name,
        template!.language,
        built.parameters,
        { credentialKey: line!.credential_key, headerDocument }
      );
    }
  } catch (err) {
    const failure = wa ? clasificarFallaWasender(err) : classifySendFailure(err);
    const note = wa ? notaFallaWasender(failure) : failureNote(failure);
    // Se hizo un intento real contra la API: cuenta para el ritmo.
    await supabase.from("campaigns").update(pacingUpdate).eq("id", campaignId);

    if (failure.kind === "plantilla" || failure.kind === "cuenta") {
      // El problema no es de este contacto: su envío queda pendiente y la
      // campaña se pausa con el motivo, conservando cola y contadores.
      await finishClaim(supabase, claim.id, token, "pendiente", { error: `Pendiente: ${note}` });
      if (failure.kind === "plantilla" && template) await recordTemplateSendError(template.id, failure.detail);
      await supabase
        .from("campaigns")
        .update({ status: "pausada", pause_reason: note, paused_at: new Date().toISOString() })
        .eq("id", campaignId);
      return { campaignId, action: "failed_send", detail: note };
    }
    if (failure.kind === "transitorio") {
      // Meta no aceptó el mensaje por una falla temporal: vuelve a la cola,
      // con un límite de intentos.
      if (claim.attempts >= MAX_TRANSIENT_ATTEMPTS) {
        await finishClaim(supabase, claim.id, token, "revisar", {
          error: `${note} Ya se intentó ${claim.attempts} veces: queda para revisión.`,
          uncertain: false,
        });
      } else {
        await finishClaim(supabase, claim.id, token, "pendiente", { error: `Pendiente: ${note}` });
      }
      return { campaignId, action: "failed_send", detail: note };
    }
    if (failure.kind === "contacto") {
      // Meta confirmó un problema de este destinatario.
      await finishClaim(supabase, claim.id, token, "fallo", { error: note });
      return { campaignId, action: "failed_send", detail: note };
    }
    // Incierto o no clasificado: a revisión, sin reenvío automático.
    await finishClaim(supabase, claim.id, token, "revisar", { error: note, uncertain: !failure.certainNotSent });
    return { campaignId, action: "failed_send", detail: note };
  }

  // Log de la respuesta de Meta: antes esto se descartaba, así que si un
  // mensaje quedaba marcado "enviado" en el panel pero nunca llegaba al
  // celular, no había forma de ver qué había contestado realmente la API.
  // 11/12 (auditoría B, P5): sin teléfonos en los registros: van el id del
  // destinatario y del mensaje, y la respuesta con los números tapados.
  console.log(
    `[campaigns] Respuesta de ${wa ? "Wasender" : "Meta"} al enviar (campaña ${campaign.id}, destinatario ${claim.id}, ${taparTelefono(phone)}):`,
    JSON.stringify(taparTelefonosEnObjeto(sendResult))
  );

  const messageId: string = sendResult.messages[0].id;
  const finished = await finishClaim(supabase, claim.id, token, "enviado", { messageId });
  if (!finished) {
    // Meta lo aceptó pero no se pudo guardar el resultado: la fila queda
    // reservada con marca de inicio y la recuperación la pasa a revisión.
    // Nunca se reenvía sola.
    console.error(`[campaigns] Meta aceptó el envío ${messageId} pero no se pudo guardar el resultado del destinatario ${claim.id}.`);
  }

  // Dejamos registro de la conversación y del mensaje saliente: si no,
  // cuando la persona responda por WhatsApp, el agente IA arranca sin
  // saber qué se le mandó ni de qué campaña vino. El identificador de Meta
  // y el estado inicial quedan en el mensaje para registrar entrega y lectura.
  try {
    const conversation = await findOrCreateConversation({
      contactId: claim.contact_id,
      channelId: campaign.channel_id,
      area: campaign.area,
    });
    // La conversación queda asociada a la línea por la que salió el envío,
    // así las respuestas manuales salen por la misma línea.
    if (wa) await (supabase.from("conversations") as any).update({ wasender_line_id: wa.linea!.id }).eq("id", conversation.id);
    else await supabase.from("conversations").update({ line_id: line!.id }).eq("id", conversation.id).is("line_id", null);
    const sentAt = new Date().toISOString();
    // Wasender: queda el texto real que recibió la persona (el bot lo ve y el eco del envío se empareja por texto).
    const messageRow = wa
      ? {
          conversation_id: conversation.id,
          sender_type: "agente_ia",
          direction: "saliente",
          body: textoWasender!,
          external_message_id: messageId,
          delivery_status: "enviado",
          delivery_status_at: sentAt,
          metadata: { ...envioWasender!.metadata, campaign_id: campaign.id, wasender_plantilla_id: plantillaWa!.id, ...(eleccionWa ? { wasender_texto_base: eleccionWa.texto } : {}) },
          origin: "inicio_campana",
        }
      : {
      conversation_id: conversation.id,
      sender_type: "agente_ia",
      direction: "saliente",
      body:
        campaign.area === "marketing" && marketingHook
          ? `[Mensaje inicial — plantilla ${template!.name}${brandName ? ` · ${brandName}` : ""}] Primer contacto automático con el gancho del análisis.`
          : `[Plantilla de campaña "${campaign.name}": ${template!.name}] Primer contacto automático a ${name || "el prospecto"}.`,
      external_message_id: messageId,
      delivery_status: "enviado",
      delivery_status_at: sentAt,
      metadata: { campaign_id: campaign.id, template: template!.name, template_id: template!.id, template_language: template!.language },
      origin: "inicio_campana",
    };
    let { error: msgError } = await insertMessageRow(supabase, messageRow);
    if (msgError && (msgError as any).code !== "23505") {
      ({ error: msgError } = await insertMessageRow(supabase, messageRow));
    }
    if (msgError && (msgError as any).code !== "23505") {
      console.error(`[campaigns] No se pudo registrar el mensaje ${messageId} en la conversación:`, msgError.message);
    }
    if (campaign.area === "marketing") {
      await markLeadContacted(claim.contact_id, marketingHook);
    }
    await supabase
      .from("conversations")
      .update({ status: "esperando_respuesta_prospecto", last_message_at: sentAt })
      .eq("id", conversation.id);
    await supabase
      .from("contacts")
      .update({ status: "esperando_respuesta_prospecto" })
      .eq("id", claim.contact_id);
  } catch (err) {
    console.error(`[campaigns] El envío ${messageId} salió pero falló el registro posterior:`, err);
  }

  await supabase.from("campaigns").update(pacingUpdate).eq("id", campaignId);

  return { campaignId, action: "sent", detail: phone };
}

/** Le da un paso a todas las campañas activas. Esto es lo que llama el endpoint de cron. */
/**
 * Lee los últimos intentos de la campaña y aplica el freno por 131049 (regla pura en `envios/freno-131049`).
 * Si no se puede leer, no frena (el resto de los frenos sigue igual) y lo deja en el registro.
 */
async function frenoPor131049(supabase: ReturnType<typeof createAdminClient>, campaignId: string, reanudadaAt: string | null, now: Date): Promise<string | null> {
  const { data, error } = await supabase
    .from("campaign_contacts")
    .select("status, error")
    .eq("campaign_id", campaignId)
    .not("sent_at", "is", null)
    .gte("sent_at", desdeFreno131049(reanudadaAt, now))
    .order("sent_at", { ascending: false })
    .limit(FRENO_131049.ventana);
  if (error) {
    console.error(`[campañas] no se pudo revisar el freno 131049 de ${campaignId}:`, error.message);
    return null;
  }
  return evaluarFreno131049((data ?? []) as any[]).motivo;
}

export async function tickAllActiveCampaigns(): Promise<TickResult[]> {
  if ((await getAutomationPause()).outboundPaused) return [];
  const supabase = createAdminClient();
  const { data: activeCampaigns } = await supabase
    .from("campaigns")
    .select("id, line_id, wasender_line_id" as any)
    .eq("status", "en_curso");

  // 22/11: antes se recorrían en serie y cada campaña de Wasender dormía hasta 20 s
  // (el desfase al azar): con tres campañas se gastaba todo el latido. Ahora las
  // líneas corren a la vez (hasta 5) con tiempo máximo, y lo que no alcanza queda
  // para el próximo latido. Las campañas de una misma línea siguen en serie (comparten
  // cupo y ritmo) y cada una tiene su bloqueo, así que una que se pasó de tiempo no
  // se pisa con la siguiente ejecución.
  const grupos = agruparPorLinea((activeCampaigns ?? []) as any[]);
  const hechos = new Map<string, TickResult>();
  const motivos = new Map<string, "no_empezo" | "tiempo_agotado" | "error">();
  const sinHacer = (id: string, motivo: "no_empezo" | "tiempo_agotado" | "error"): TickResult => ({
    campaignId: id,
    action: "busy",
    detail:
      motivo === "no_empezo"
        ? "No hubo tiempo en este latido: sigue en el próximo."
        : motivo === "error"
          ? "Falló en este latido: se reintenta en el próximo."
          : "Se pasó del tiempo máximo en este latido: sigue en el próximo (su bloqueo evita que se pise).",
  });
  const porGrupo = await mapConTope(
    grupos,
    async (ids) => {
      for (const id of ids) hechos.set(id, await tickCampaign(id));
      return ids;
    },
    {
      concurrencia: CAMPANAS_EN_PARALELO,
      tiempoMs: TIEMPO_MAXIMO_POR_GRUPO_MS,
      presupuestoMs: PRESUPUESTO_CAMPANAS_MS,
      sinTiempo: (ids, motivo) => {
        for (const id of ids) motivos.set(id, motivo);
        return ids;
      },
      alFallar: (ids, err) => console.error(`[latido] Falló o se pasó de tiempo el grupo de campañas ${ids.join(",")}:`, (err as any)?.message ?? err),
    }
  );
  // Resultado por campaña, en el orden original; lo que no terminó queda marcado.
  const results: TickResult[] = [];
  for (const ids of porGrupo) {
    for (const id of ids) results.push(hechos.get(id) ?? sinHacer(id, motivos.get(id) ?? "tiempo_agotado"));
  }
  return results;
}

/** Campañas de la misma línea juntas (comparten cupo y ritmo); las demás, cada una por su lado. Pura. */
export function agruparPorLinea(campanas: { id: string; line_id?: string | null; wasender_line_id?: string | null }[]): string[][] {
  const grupos = new Map<string, string[]>();
  for (const c of campanas) {
    const clave = c.wasender_line_id ? `w:${c.wasender_line_id}` : c.line_id ? `m:${c.line_id}` : `c:${c.id}`;
    const g = grupos.get(clave);
    if (g) g.push(c.id);
    else grupos.set(clave, [c.id]);
  }
  return Array.from(grupos.values());
}

/**
 * Arranca (o reanuda) una campaña: la marca "en_curso" y limpia el estado de
 * ritmo para que arranque un lote nuevo. Manda el primer mensaje de una vez
 * (así el click de "Lanzar" tiene feedback inmediato) — el resto de los
 * envíos los va haciendo el cron externo llamando a `/api/campaigns/tick`.
 */
export async function launchCampaign(campaignId: string): Promise<TickResult> {
  // Con la pausa general activa no se lanza ni se reanuda nada: se levanta
  // primero la pausa, por decisión expresa, desde Configuración.
  await assertOutboundAllowed();
  const supabase = createAdminClient();

  const { data: campaign, error: campaignError } = (await (supabase.from("campaigns") as any)
    .select("started_at, archived_at, pause_reason, entrenamiento_desde")
    .eq("id", campaignId)
    .single()) as { data: { started_at: string | null; archived_at: string | null; pause_reason: string | null; entrenamiento_desde: string | null } | null; error: any };

  if (campaignError || !campaign) throw new Error("Campaña no encontrada");
  // 15/11: reanudar una campaña frenada por respuesta es decisión propia: ese freno no la vuelve a parar en 7 días.
  const salteaFrenoRespuesta = String((campaign as any).pause_reason ?? "").startsWith(PREFIJO_FRENO_RESPUESTA);
  if (campaign.archived_at) throw new Error("La campaña está archivada: recuperala antes de lanzarla.");
  const { data: full } = await supabase
    .from("campaigns")
    .select("area, line_id, message_template_name, template_id, proveedor, wasender_line_id, wasender_plantilla_id, wasender_rotar_inicio" as any)
    .eq("id", campaignId)
    .single();
  if (proveedorDe((full ?? {}) as any) === "wasender") {
    // 10/11: por Wasender no hay aprobación de plantilla: se comprueban la línea y la plantilla propia.
    const wa = await preparacionWasender(full as any, supabase);
    if (!wa.ready) throw new CampaignNotReadyError(wa.missing);
  } else {
  const readiness = await campaignReadiness(full as any);
  if (!readiness.ready || !readiness.line || !readiness.template) throw new CampaignNotReadyError(readiness.missing);
  // Estado real de la plantilla en Meta en el momento de lanzar (pregunta 22).
  const live = await confirmTemplateLive(readiness.template.template.id, readiness.line);
  if (!live.ok) throw new CampaignNotReadyError([live.message ?? "No se pudo confirmar la plantilla en Meta"]);
  }

  // 22/11: en Jurídico, al lanzar o reanudar, lo que falta enviar se ordena por gravedad (los más
  // graves primero). Solo cambia la prioridad de los pendientes: nunca reenvía ni duplica. Si no se
  // puede reordenar, la campaña sale igual con el orden que ya tenía.
  try {
    await reordenarPendientesPorGravedad(campaignId);
  } catch (err: any) {
    console.error(`[campañas] no se pudo reordenar por gravedad ${campaignId}:`, err?.message ?? err);
  }

  await supabase
    .from("campaigns")
    .update({
      status: "en_curso",
      started_at: campaign.started_at ?? new Date().toISOString(),
      batch_paused_until: null,
      pause_reason: null,
      paused_at: null,
      ...(salteaFrenoRespuesta ? { freno_respuesta_ignorado_at: new Date().toISOString() } : {}),
      // Revisión 15/11: la semana de entrenamiento se cuenta desde el primer lanzamiento, no desde que se creó.
      ...(!(campaign as any).started_at && (campaign as any).entrenamiento_desde ? { entrenamiento_desde: new Date().toISOString() } : {}),
    } as any)
    .eq("id", campaignId);
  // 10/12: desde cuándo cuenta el freno por 131049 (así reanudar no vuelve a pausar por los fallos viejos).
  // Aparte y sin frenar el lanzamiento: si la columna todavía no existe (migración 0699), no pasa nada.
  {
    const { error: errReanudada } = await (supabase.from("campaigns") as any).update({ reanudada_at: new Date().toISOString() }).eq("id", campaignId);
    if (errReanudada) console.warn(`[campañas] reanudada_at sin guardar (¿falta la migración 0699?): ${errReanudada.message}`);
  }

  return tickCampaign(campaignId);
}

export async function pauseCampaign(campaignId: string, reason = "Pausada desde el panel"): Promise<boolean> {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("campaigns")
    .update({ status: "pausada", pause_reason: reason, paused_at: new Date().toISOString() })
    .eq("id", campaignId)
    .select("id");
  if (error) throw new Error(`No se pudo pausar la campaña: ${error.message}`);
  // 13/11: avisa si la campaña no existe (antes respondía «ok» igual).
  return (data ?? []).length > 0;
}

export interface CampaignStatusSnapshot {
  campaign: {
    id: string;
    name: string;
    status: string;
    min_send_delay_seconds: number;
    max_send_delay_seconds: number;
    next_delay_seconds: number | null;
    batch_size: number;
    batch_pause_seconds: number;
    daily_send_limit: number | null;
    sent_in_batch: number;
    last_sent_at: string | null;
    batch_paused_until: string | null;
    started_at: string | null;
    finished_at: string | null;
    send_window_start_hour: number;
    send_window_end_hour: number;
  };
  counts: {
    total: number;
    pendiente: number;
    /** reservados por una ejecución en curso */
    enviando: number;
    /** no se sabe si Meta los aceptó, o Meta los rechazó por un motivo no clasificado */
    revisar: number;
    enviado: number;
    entregado: number;
    leido: number;
    respondio: number;
    fallo: number;
    opt_out: number;
    enviados_total: number; // enviado + entregado + leido + respondio
  };
  lastSent: { full_name: string | null; phone: string | null; sent_at: string } | null;
  nextUp: { full_name: string | null; phone: string | null } | null;
  waitSeconds: number;
  waitReason:
    | "listo" // le toca mandar ya (el próximo tick del cron lo hace)
    | "esperando_intervalo"
    | "pausa_entre_lotes"
    | "limite_diario"
    | "fuera_de_horario" // ej. de madrugada: espera a que abra el horario permitido
    | "detenida" // pausada o en borrador
    | "finalizada";
  // Solo tiene valor cuando waitReason === "fuera_de_horario": a qué hora
  // (ISO) vuelve a abrir el horario de envío permitido.
  resumesAt: string | null;
}

/**
 * Foto del estado actual de una campaña para mostrar en el panel de
 * seguimiento en vivo. A diferencia de `tickCampaign`, esto es de SOLO
 * LECTURA: nunca manda mensajes ni modifica nada — solo mira el mismo
 * estado que usa el motor de envío para explicar en qué momento del ritmo
 * está la campaña ahora mismo.
 */
export async function getCampaignStatus(campaignId: string): Promise<CampaignStatusSnapshot> {
  const supabase = createAdminClient();

  const { data: campaign, error: campaignError } = await supabase
    .from("campaigns")
    .select("*")
    .eq("id", campaignId)
    .single();

  if (campaignError || !campaign) throw new Error("Campaña no encontrada");

  // Contamos con consultas de SOLO CONTEO (`count: "exact", head: true`) en
  // vez de traer todas las filas de `campaign_contacts` y contarlas acá.
  //
  // Por qué: el proyecto de Supabase tiene un límite de filas por respuesta
  // ("Max Rows" en Settings → API, 1000 por defecto) que recorta CUALQUIER
  // consulta que devuelva filas, sin importar qué `.limit()` se pida desde
  // el código — antes esto pedía hasta 20000 filas con `.select("status")`,
  // pero en una campaña de más de 1000 destinatarios (pasó con una de
  // 1389) Supabase igual devolvía como mucho 1000, así que el panel de
  // seguimiento en vivo mostraba "/1000" en vez del total real, y contaba
  // enviados/respondieron solo sobre esa porción recortada — de ahí los
  // números que no coincidían con la realidad (ni con la tarjeta de la
  // lista de campañas, que tenía el mismo problema por otro lado, ver
  // `getCampaignFunnelCounts`). Las consultas `head: true` no devuelven
  // filas, solo un número en un header, así que no las afecta ese límite.
  const STATUS_KEYS = [
    "pendiente",
    "enviando",
    "revisar",
    "enviado",
    "entregado",
    "leido",
    "respondio",
    "fallo",
    "opt_out",
  ] as const;

  const [{ count: total }, ...perStatusCounts] = await Promise.all([
    supabase.from("campaign_contacts").select("*", { count: "exact", head: true }).eq("campaign_id", campaignId),
    ...STATUS_KEYS.map((status) =>
      supabase
        .from("campaign_contacts")
        .select("*", { count: "exact", head: true })
        .eq("campaign_id", campaignId)
        .eq("status", status)
    ),
  ]);

  const counts = {
    total: total ?? 0,
    pendiente: 0,
    enviando: 0,
    revisar: 0,
    enviado: 0,
    entregado: 0,
    leido: 0,
    respondio: 0,
    fallo: 0,
    opt_out: 0,
  };
  STATUS_KEYS.forEach((status, i) => {
    counts[status] = perStatusCounts[i].count ?? 0;
  });
  const enviados_total = counts.enviado + counts.entregado + counts.leido + counts.respondio;

  const [{ data: lastSentRow }, { data: nextRow }] = await Promise.all([
    supabase
      .from("campaign_contacts")
      .select("sent_at, contacts(full_name, phone)")
      .eq("campaign_id", campaignId)
      .not("sent_at", "is", null)
      .order("sent_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    // Misma consulta (mismo ORDER BY) que usa tickCampaign para elegir a
    // quién le toca el próximo envío — así lo que se muestra acá coincide
    // siempre con a quién realmente le va a llegar el próximo mensaje.
    supabase
      .from("campaign_contacts")
      .select("contacts(full_name, phone)")
      .eq("campaign_id", campaignId)
      .eq("status", "pendiente")
      .order("priority", { ascending: true })
      .order("queued_at", { ascending: true })
      .limit(1)
      .maybeSingle(),
  ]);

  const now = new Date();
  let waitSeconds = 0;
  let waitReason: CampaignStatusSnapshot["waitReason"] = "listo";
  let resumesAt: string | null = null;

  const contactCalendar = await loadContactCalendar(now);
  const sendWindow = getSendWindow(campaign, now, contactCalendar.calendar.exceptions);

  if (campaign.status === "finalizada") {
    waitReason = "finalizada";
  } else if (campaign.status !== "en_curso") {
    waitReason = "detenida";
  } else if (!sendWindow.withinWindow) {
    waitReason = "fuera_de_horario";
    waitSeconds = Math.ceil((sendWindow.opensAt.getTime() - now.getTime()) / 1000);
    resumesAt = sendWindow.opensAt.toISOString();
  } else if (campaign.batch_paused_until && now < new Date(campaign.batch_paused_until)) {
    waitReason = "pausa_entre_lotes";
    waitSeconds = Math.ceil(
      (new Date(campaign.batch_paused_until).getTime() - now.getTime()) / 1000
    );
  } else {
    let dailyLimitReached = false;
    if (campaign.daily_send_limit) {
      const startOfToday = startOfArgentinaDay(now);
      const { count: sentToday } = await supabase
        .from("campaign_contacts")
        .select("*", { count: "exact", head: true })
        .eq("campaign_id", campaignId)
        .in("status", ["enviado", "entregado", "leido", "respondio"])
        .gte("sent_at", startOfToday.toISOString());
      dailyLimitReached = (sentToday ?? 0) >= campaign.daily_send_limit;
    }

    if (dailyLimitReached) {
      waitReason = "limite_diario";
    } else if (!nextRow) {
      // No quedan pendientes: el próximo tick del cron la va a cerrar sola.
      waitReason = "finalizada";
    } else if (campaign.last_sent_at) {
      const elapsedMs = now.getTime() - new Date(campaign.last_sent_at).getTime();
      const neededMs = (campaign.next_delay_seconds ?? campaign.min_send_delay_seconds) * 1000;
      if (elapsedMs < neededMs) {
        waitReason = "esperando_intervalo";
        waitSeconds = Math.ceil((neededMs - elapsedMs) / 1000);
      }
    }
  }

  return {
    campaign: {
      id: campaign.id,
      name: campaign.name,
      status: campaign.status,
      min_send_delay_seconds: campaign.min_send_delay_seconds,
      max_send_delay_seconds: campaign.max_send_delay_seconds,
      next_delay_seconds: campaign.next_delay_seconds,
      batch_size: campaign.batch_size,
      batch_pause_seconds: campaign.batch_pause_seconds,
      daily_send_limit: campaign.daily_send_limit,
      sent_in_batch: campaign.sent_in_batch,
      last_sent_at: campaign.last_sent_at,
      batch_paused_until: campaign.batch_paused_until,
      started_at: campaign.started_at,
      finished_at: campaign.finished_at,
      // Horario efectivo: el de la campaña dentro del horario general (pregunta 39).
      send_window_start_hour: effectiveSendHours(campaign).start,
      send_window_end_hour: effectiveSendHours(campaign).end,
    },
    counts: { ...counts, enviados_total },
    lastSent: lastSentRow
      ? {
          full_name: (lastSentRow as any).contacts?.full_name ?? null,
          phone: (lastSentRow as any).contacts?.phone ?? null,
          sent_at: lastSentRow.sent_at as string,
        }
      : null,
    nextUp: nextRow
      ? {
          full_name: (nextRow as any).contacts?.full_name ?? null,
          phone: (nextRow as any).contacts?.phone ?? null,
        }
      : null,
    waitSeconds,
    waitReason,
    resumesAt,
  };
}

export interface CampaignFunnelCounts {
  total: number;
  enviados: number;
  entregados: number;
  leidos: number;
  respondieron: number;
  fallidos: number;
  calificados: number;
  agendados: number;
  noCalifica: number;
}

/**
 * Cuenta el embudo de una campaña (total, enviados, respondieron,
 * calificados, etc.) para las tarjetas de la lista de campañas y de la
 * ficha de una campaña. Usa solo consultas de CONTEO (`count: "exact",
 * head: true`) en vez de traer todas las filas de `campaign_contacts` con
 * un `select("*, campaign_contacts(status, contacts(status))")` embebido.
 *
 * Por qué: ese embed devolvía filas reales, y el límite de "Max Rows" del
 * proyecto de Supabase (1000 por defecto, Settings → API) recorta
 * cualquier consulta que devuelva filas — sin importar el `.limit()` que
 * se pida, e incluso en relaciones embebidas. Con una campaña de más de
 * 1000 destinatarios (pasó con una de 1389), esto hacía que la tarjeta
 * mostrara "99/1000 enviados" en vez del total y el conteo real: el 1000
 * no era "cuántos contactos tiene la campaña", era el límite de filas que
 * Supabase devolvía, y el 99 salía de contar enviados solo dentro de esa
 * porción recortada — por eso no coincidía ni con la campaña real ni con
 * lo que mostraba el panel de seguimiento en vivo (que tenía el mismo
 * problema, arreglado en `getCampaignStatus`, arriba). Las consultas
 * `head: true` no devuelven filas, solo un número en un header, así que no
 * las afecta ese límite sin importar cuántos miles de destinatarios tenga
 * la campaña.
 *
 * Recibe el cliente de Supabase como parámetro (en vez de crear uno con
 * `createAdminClient`) para poder usarse tanto desde páginas con sesión de
 * usuario (`createClient` de `@/lib/supabase/server`) como desde contextos
 * sin sesión.
 */
export async function getCampaignFunnelCounts(
  // Tipado como `any` a propósito: esta función la llaman tanto páginas con
  // sesión de usuario (`createClient` de `@/lib/supabase/server`) como
  // código sin sesión (`createAdminClient`) — son dos clientes de Supabase
  // con tipos ligeramente distintos, y a los dos les sirve igual acá porque
  // solo se usan los métodos genéricos `.from().select()`.
  supabase: any,
  campaignId: string
): Promise<CampaignFunnelCounts> {
  const byStatus = async (statuses: string[]) => {
    const { count } = await supabase
      .from("campaign_contacts")
      .select("*", { count: "exact", head: true })
      .eq("campaign_id", campaignId)
      .in("status", statuses);
    return count ?? 0;
  };

  // Filtra por el status del CONTACTO (no del campaign_contacts), usando un
  // inner join embebido — `head: true` sigue devolviendo solo el conteo,
  // no las filas, así que tampoco lo afecta el límite de Max Rows.
  const byContactStatus = async (statuses: string[]) => {
    const { count } = await supabase
      .from("campaign_contacts")
      .select("id, contacts!inner(status)", { count: "exact", head: true })
      .eq("campaign_id", campaignId)
      .in("contacts.status", statuses);
    return count ?? 0;
  };

  const totalQuery = async () => {
    const { count } = await supabase
      .from("campaign_contacts")
      .select("*", { count: "exact", head: true })
      .eq("campaign_id", campaignId);
    return count ?? 0;
  };

  const [total, enviados, entregados, leidos, respondieron, fallidos, calificados, agendados, noCalifica] =
    await Promise.all([
      totalQuery(),
      byStatus(["enviado", "entregado", "leido", "respondio"]),
      byStatus(["entregado", "leido", "respondio"]),
      byStatus(["leido", "respondio"]),
      byStatus(["respondio"]),
      byStatus(["fallo"]),
      byContactStatus(["calificado", "agendado", "cerrado_ganado"]),
      byContactStatus(["agendado", "cerrado_ganado"]),
      byContactStatus(["no_califica", "cerrado_perdido"]),
    ]);

  return { total, enviados, entregados, leidos, respondieron, fallidos, calificados, agendados, noCalifica };
}
