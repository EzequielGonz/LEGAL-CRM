import { insertMessageRow } from "@/lib/messaging";
import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAutomationPause } from "@/lib/automation-pause";
import { loadContactCalendar } from "@/lib/contacto/calendario";
import {
  chooseFollowupSlot,
  decideAtExecution,
  formatArgentina,
  type ContactCalendar,
  type ExecutionDecision,
} from "@/lib/contacto/reglas";
import { decideCircuit, GATE_REASON_TEXT, type SentStep } from "@/lib/seguimiento/circuito";
import { purposeTemplateCheck, recordTemplateSendError } from "@/lib/plantillas";
import { buildBodyParameters, previewBody } from "@/lib/plantillas/catalogo";
import { sendWhatsAppTemplate } from "@/lib/whatsapp/client";
import { classifySendFailure, failureNote, resultadoFallaSeguimiento } from "@/lib/envios/errores";
import { setOpportunityState, logOpportunityEvent } from "@/lib/opportunities";
import { getProfile } from "@/lib/profiles";
import { lineaDeEnvio, pasarChatALinea } from "@/lib/linea-de-envio";
import { CODIGO_FRENO_SPAM } from "@/lib/envios/freno-spam";
import { frenarAlEnviar, motivoFrenoAutomatico } from "@/lib/whatsapp/freno-spam-servidor";
import type { Area } from "@/lib/supabase/database.types";
import { salidaDeConversacion } from "@/lib/wasender/proveedor";
import { enviarPorWasender } from "@/lib/wasender/envio";
import { clasificarFallaWasender, notaFallaWasender } from "@/lib/wasender/campanas";
import { prepararEnvioWasender, textoDePlantilla } from "@/lib/seguimiento/wasender";
import { consultarCriterio } from "@/lib/seguimiento/criterio-servidor";
import { motivoNoInsistir } from "@/lib/seguimiento/criterio";
import { frenaPorTopeVerificado as frenaPorTope, TEXTO_TOPE } from "@/lib/contacto/tope";
import { contactBlockReason } from "@/lib/detention";
import { anotar, DETALLE_SIN_LEER, esFallaDeBase, exigir } from "@/lib/base/resultado";
import { areaCanalCampana, canalWhatsAppDeArea, type CanalCampana } from "@/lib/campanas/canal-whatsapp";
import { findOrCreateConversation } from "@/lib/contacts";
import { PREFIJO_DIFERIDO, reservarEnvio, textoConflicto } from "@/lib/campanas/reserva-telefono";
import { perfilDeArea } from "@/lib/navegacion";
import {
  canalDelContacto,
  CANAL_PLANTILLA_RECONTACTO,
  decidirRecontacto,
  PROPOSITO_RECONTACTO,
  proximoIntento,
  TEXTO_TOPE_DIA,
  TEXTO_WASENDER_PENDIENTE,
  TEXTO_YA_RECIBIO,
} from "@/lib/seguimiento/recontacto-plantilla";
import {
  calidadDeLinea,
  configRecontactoPlantilla,
  enviadosHoyPorLinea,
  frenoDeLineaMeta,
  recontactosHoyDelRubro,
  reservarRecontacto,
  ultimoEntranteDe,
  yaRecibioRecontacto,
} from "@/lib/seguimiento/recontacto-plantilla-servidor";

/**
 * Etapa 2 · Bloque 2.3 — Motor del seguimiento general (cuatro perfiles).
 *
 * Planificador: busca conversaciones interrumpidas (nuestro último mensaje sin
 * respuesta) de quien respondió y programa el contacto 2 o 3 en la franja
 * válida más cercana al valor objetivo del perfil (bloque 2.0), o detiene el
 * circuito cuando corresponde. Recorre las candidatas por páginas: las
 * interrupciones anteriores a la activación, las de más de 72 horas y las ya
 * descartadas no vuelven a la lista ni tapan a las nuevas.
 *
 * Ejecutor: manda las tareas vencidas con la plantilla aprobada del propósito
 * "seguimiento" de la línea. La línea tiene que ser del perfil de la tarea y
 * de la conversación; si no, no se envía. Antes de reservar vuelve a leer el
 * calendario y la hora, reserva la tarea (una sola ejecución puede enviarla),
 * pasa por la compuerta de la base (pausa general, línea y datos
 * coherentes, chat tomado, oportunidad cerrada, detención, respuesta de la
 * persona) y, justo antes de llamar a Meta, comprueba otra vez la hora y el
 * plazo. Un resultado incierto queda a revisar y nunca se reenvía solo.
 *
 * Nada corre si la pausa general de envíos está activa o si el seguimiento
 * del perfil está apagado (se activa a mano en Configuración del perfil).
 */

const LEASE_SECONDS = 600;
const SAVE_RETRIES = 3;
const DEFAULT_PAGE_SIZE = 200;
const DEFAULT_MAX_PAGES = 10;

type Db = ReturnType<typeof createAdminClient>;

export interface PlanResult {
  skipped?: string;
  /** Candidatas que el circuito revisó en esta vuelta (todas las páginas). */
  revisadas: number;
  programadas: number;
  conflictos: number;
  detenidas: number;
  sinCambios: number;
  /** Candidatas que no se pudieron programar por un error (4/12). Las demás siguen su curso. */
  errores?: number;
  primerError?: string;
}

function hoursText(h: number) {
  return `${h} h`;
}

/**
 * Programa o detiene el circuito de las conversaciones interrumpidas.
 * `limit` es el tamaño de cada página y `maxPages` el tope de páginas por vuelta.
 */
export async function planFollowups(opts: { now?: Date; limit?: number; maxPages?: number } = {}): Promise<PlanResult> {
  const now = opts.now ?? new Date();
  const result: PlanResult = { revisadas: 0, programadas: 0, conflictos: 0, detenidas: 0, sinCambios: 0 };
  const pause = await getAutomationPause();
  if (pause.outboundPaused) return { ...result, skipped: "Pausa general de envíos automáticos activa" };
  const { calendar, error: calendarError } = await loadContactCalendar(now);
  if (calendarError) return { ...result, skipped: calendarError };

  const supabase = createAdminClient();
  const pageSize = Math.max(1, Math.min(opts.limit ?? DEFAULT_PAGE_SIZE, 1000));
  const maxPages = Math.max(1, opts.maxPages ?? DEFAULT_MAX_PAGES);
  let after: { at: string; id: string } | null = null;

  for (let page = 0; page < maxPages; page++) {
    const { data: rows, error } = await supabase.rpc("followup_candidates", {
      p_limit: pageSize,
      p_now: now.toISOString(),
      p_after_at: after?.at ?? null,
      p_after_id: after?.id ?? null,
    });
    if (error) return { ...result, skipped: `No se pudieron leer las candidatas: ${error.message}` };
    const list = (rows ?? []) as any[];
    for (const row of list) {
      result.revisadas++;
      // 4/12 · auditoría: una fila que falla ya no corta la programación de las demás ni el envío de lo vencido.
      try {
        await planOne(supabase, row, now, calendar, result);
      } catch (err: any) {
        result.errores = (result.errores ?? 0) + 1;
        result.primerError ??= String(err?.message ?? err).slice(0, 300);
        console.error(`[seguimiento] No se pudo programar la oportunidad ${row?.opportunity_id ?? "?"}:`, err?.message ?? err);
      }
    }
    if (list.length < pageSize) break;
    const last = list[list.length - 1];
    after = { at: String(last.last_at), id: String(last.opportunity_id) };
  }
  return result;
}

async function planOne(supabase: Db, row: any, now: Date, calendar: ContactCalendar, result: PlanResult) {
  const sent: SentStep[] = ((row.sent ?? []) as any[]).map((s) => ({ step: s.step, sentAt: new Date(s.sent_at) }));
  const decision = decideCircuit(
    {
      lastMessage: { direction: "saliente", senderType: row.last_sender, at: new Date(row.last_at), id: row.last_message_id },
      lastInboundAt: row.last_inbound_at ? new Date(row.last_inbound_at) : null,
      sent,
    },
    { enabledSince: new Date(row.enabled_since), now }
  );

  if (decision.action === "nada") {
    result.sinCambios++;
    return;
  }

  if (decision.action === "detener") {
    await setOpportunityState({
      opportunityId: row.opportunity_id,
      dimension: "seguimiento",
      field: "followup_state",
      value: decision.state,
      actor: "sistema",
      reason: decision.reason,
      extra: {
        followup_reason: decision.reason,
        followup_next_at: null,
        ...(decision.repesca ? { followup_exhausted_at: now.toISOString() } : {}),
      },
    });
    result.detenidas++;
    return;
  }

  // Programar el contacto 2 o 3.
  const slot = chooseFollowupSlot(decision.baseAt, { targetHours: row.target_hours, calendar, notBefore: now });
  const insert = {
    rubro_id: row.rubro_id,
    opportunity_id: row.opportunity_id,
    contact_id: row.contact_id,
    conversation_id: row.conversation_id,
    step: decision.step,
    base_at: decision.baseAt.toISOString(),
    base_message_id: decision.baseMessageId,
    target_hours: row.target_hours,
    scheduled_at: slot.ok ? slot.at.toISOString() : null,
    offset_hours: slot.ok ? slot.offsetHours : null,
    status: slot.ok ? "programada" : "conflicto",
    status_reason: slot.ok ? null : slot.detail,
  };
  const { data: task, error: insErr } = await supabase.from("followup_tasks").insert(insert).select("id").maybeSingle();
  if (insErr) {
    // Otra ejecución ya la programó (una misma interrupción no genera dos tareas).
    if ((insErr as any).code === "23505") {
      result.sinCambios++;
      return;
    }
    throw new Error(`No se pudo programar el seguimiento: ${insErr.message}`);
  }
  if (slot.ok) {
    result.programadas++;
    await setOpportunityState({
      opportunityId: row.opportunity_id,
      dimension: "seguimiento",
      field: "followup_state",
      value: "activo",
      actor: "sistema",
      reason: `Contacto ${decision.step} programado para el ${formatArgentina(slot.at)} (${hoursText(slot.offsetHours)})`,
      extra: { followup_next_at: slot.at.toISOString(), followup_reason: `Contacto ${decision.step} programado` },
      detail: { tarea: task?.id },
    });
  } else {
    result.conflictos++;
    await logOpportunityEvent({
      opportunityId: row.opportunity_id,
      actor: "sistema",
      dimension: "seguimiento",
      to: "conflicto",
      reason: slot.detail,
      detail: { tarea: task?.id, contacto: decision.step },
    });
  }
}

export interface ExecResult {
  taskId: string;
  action: "esperar" | "reprogramada" | "conflicto" | "pendiente" | "cancelada" | "liberada" | "enviada" | "a_revisar" | "fallida" | "ocupada";
  detail?: string;
}

/**
 * Manda (como máximo `max`) tareas vencidas. `clock` da la hora real de cada
 * comprobación (por defecto, la del sistema; en las pruebas, la simulada).
 */
export async function runDueFollowups(
  opts: { now?: Date; max?: number; clock?: () => Date } = {}
): Promise<{ skipped?: string; results: ExecResult[] }> {
  const now = opts.now ?? new Date();
  const supabase = createAdminClient();
  // 19/12 (plan de errores, T4): si no se pudieron recuperar las tareas trabadas, lanza y no se envía nada
  // en este latido (el latido lo anota y se vuelve a intentar en el próximo).
  exigir(await supabase.rpc("followup_recover_stale", { p_lease_seconds: LEASE_SECONDS }), "recuperar las tareas de seguimiento vencidas");

  const pause = await getAutomationPause();
  if (pause.outboundPaused) return { skipped: "Pausa general de envíos automáticos activa", results: [] };
  const { calendar, error: calendarError } = await loadContactCalendar(now);
  if (calendarError) return { skipped: calendarError, results: [] };

  // 22/11: primero las «programada» (las que todavía no se intentaron) y con lo que sobre las «pendiente»
  // (reintentos). Una tarea pendiente por un motivo del recontacto (calidad baja, tope, sin plantilla…) corre
  // su hora 45 min cada vez, pero igual no tiene que tapar al resto: nunca ocupa el lugar de una programada.
  const max = opts.max ?? 5;
  const leer = (estado: "programada" | "pendiente", limite: number) =>
    supabase
      .from("followup_tasks")
      .select("*")
      .eq("status", estado)
      .lte("scheduled_at", now.toISOString())
      .order("scheduled_at", { ascending: true })
      .limit(limite);
  const programadas = await leer("programada", max);
  if (programadas.error) return { skipped: `No se pudieron leer las tareas: ${programadas.error.message}`, results: [] };
  const faltan = max - (programadas.data?.length ?? 0);
  let pendientes: any[] = [];
  if (faltan > 0) {
    const r = await leer("pendiente", faltan);
    if (r.error) return { skipped: `No se pudieron leer las tareas: ${r.error.message}`, results: [] };
    pendientes = r.data ?? [];
  }
  const tasks = [...(programadas.data ?? []), ...pendientes];

  // Reloj de cada comprobación y del envío: el real; en las pruebas, el simulado.
  const clock = opts.clock ?? (opts.now ? () => opts.now as Date : () => new Date());
  const results: ExecResult[] = [];
  for (const task of (tasks ?? []) as any[]) {
    results.push(await processTask(supabase, task, now, calendar, clock));
  }
  return { results };
}

async function updateTask(supabase: Db, id: string, fields: Record<string, unknown>) {
  const { error } = await supabase
    .from("followup_tasks")
    .update({ ...fields, updated_at: new Date().toISOString() })
    .eq("id", id)
    .in("status", ["programada", "pendiente"]);
  if (error) throw new Error(`No se pudo actualizar la tarea de seguimiento: ${error.message}`);
}

async function finish(
  supabase: Db,
  taskId: string,
  token: string,
  status: string,
  reason: string | null,
  extra: { messageId?: string | null; externalId?: string | null; sentAt?: string | null } = {}
): Promise<boolean> {
  for (let i = 0; i < SAVE_RETRIES; i++) {
    const { data, error } = await supabase.rpc("followup_finish", {
      p_task: taskId,
      p_token: token,
      p_status: status,
      p_reason: reason,
      p_message_id: extra.messageId ?? null,
      p_external_id: extra.externalId ?? null,
      p_sent_at: extra.sentAt ?? null,
    });
    if (!error) return data === true;
  }
  return false;
}

/**
 * Devuelve una tarea reservada sin haber intentado el envío: no cuenta como
 * intento y borra la marca de inicio. Sirve para la pausa general, un error de
 * la compuerta, una línea que no corresponde o la hora que dejó de valer.
 */
async function release(
  supabase: Db,
  taskId: string,
  token: string,
  status: "programada" | "pendiente" | "conflicto",
  reason: string | null,
  schedule: { at: Date; offsetHours: number | null } | null = null
): Promise<boolean> {
  for (let i = 0; i < SAVE_RETRIES; i++) {
    const { data, error } = await supabase.rpc("followup_release", {
      p_task: taskId,
      p_token: token,
      p_status: status,
      p_reason: reason,
      p_scheduled_at: schedule ? schedule.at.toISOString() : null,
      p_offset_hours: schedule ? schedule.offsetHours : null,
    });
    if (!error) return data === true;
  }
  return false;
}

/** Deja asentado por qué una tarea quedó pendiente (una sola vez por motivo). */
async function markPending(supabase: Db, task: any, reason: string, fields: Record<string, unknown> = {}) {
  await updateTask(supabase, task.id, { status: "pendiente", status_reason: reason, ...fields });
  if (task.status_reason !== reason) {
    await logOpportunityEvent({
      opportunityId: task.opportunity_id,
      actor: "sistema",
      dimension: "seguimiento",
      to: "pendiente",
      reason,
      detail: { tarea: task.id, contacto: task.step },
    });
  }
}

/**
 * 22/11: la tarea del recontacto que no sale ahora (calidad baja, tope diario, sin plantilla, lectura fallida,
 * Wasender, fuera de horario) corre su hora a ahora + 45 min, con tope en la base + 75 h: sin esto quedaba
 * siempre al frente de la lista de vencidas y trababa el seguimiento de los cuatro perfiles.
 */
function reintentoDelRecontacto(task: any, ahora: Date): { scheduled_at: string } {
  return { scheduled_at: proximoIntento(ahora, new Date(task.base_at)).toISOString() };
}

/**
 * 25/12 (CAMP-11): no se pudo leer el tope de la persona. No sale nada, pero la tarea no se cancela ni la oportunidad
 * pasa a «caído» por un motivo que nadie comprobó: queda pendiente y se vuelve a mirar. El límite es el plazo del
 * contacto: cuando vence, la tarea sale sola de la cola como conflicto. Cualquier otro error sigue su curso.
 */
async function pendienteSinLeerTope(supabase: Db, task: any, err: unknown, token: string | null, reintento: { scheduled_at: string } | null = null): Promise<ExecResult> {
  if (!esFallaDeBase(err)) throw err;
  const motivo = `No se pudo comprobar el tope de mensajes de la persona: ${DETALLE_SIN_LEER}.`;
  if (token) await release(supabase, task.id, token, "pendiente", motivo, reintento ? { at: new Date(reintento.scheduled_at), offsetHours: null } : null);
  else await markPending(supabase, task, motivo, reintento ?? {});
  return { taskId: task.id, action: "pendiente", detail: motivo };
}

/**
 * Aplica una decisión de horario que no es "enviar". Si la tarea está
 * reservada (`token`), la devuelve sin contar el intento.
 */
async function applyTiming(supabase: Db, task: any, decision: Exclude<ExecutionDecision, { action: "enviar" }>, token: string | null): Promise<ExecResult> {
  const id = task.id as string;
  if (decision.action === "esperar") {
    if (token) await release(supabase, id, token, "programada", "Todavía no es la hora programada.");
    return { taskId: id, action: "esperar" };
  }
  if (decision.action === "reprogramar") {
    const reason = `Reprogramado para el ${formatArgentina(decision.at)}: la franja anterior dejó de estar permitida.`;
    if (token) {
      await release(supabase, id, token, "programada", reason, { at: decision.at, offsetHours: decision.offsetHours });
    } else {
      await updateTask(supabase, id, {
        status: "programada",
        scheduled_at: decision.at.toISOString(),
        offset_hours: decision.offsetHours,
        status_reason: reason,
      });
    }
    return { taskId: id, action: "reprogramada", detail: formatArgentina(decision.at) };
  }
  if (token) await release(supabase, id, token, "conflicto", decision.detail);
  else await updateTask(supabase, id, { status: "conflicto", status_reason: decision.detail });
  await logOpportunityEvent({
    opportunityId: task.opportunity_id,
    actor: "sistema",
    dimension: "seguimiento",
    to: "conflicto",
    reason: decision.detail,
    detail: { tarea: id, contacto: task.step },
  });
  return { taskId: id, action: "conflicto", detail: decision.detail };
}

/**
 * Compuerta en la base inmediatamente antes de enviar (pausa general, datos
 * coherentes, chat tomado, oportunidad cerrada, detención, respuesta de la
 * persona). Devuelve el resultado si no se puede enviar, o null si puede seguir.
 * La usan igual el envío por Meta y el de Wasender.
 */
async function pasarCompuerta(supabase: Db, task: any, token: string): Promise<ExecResult | null> {
  const id = task.id as string;
  const { data: gate, error: gateError } = await supabase.rpc("followup_gate", { p_task: id, p_token: token });
  if (gateError || gate !== "ok") {
    const reasonKey = gateError ? "error_compuerta" : String(gate);
    const text = GATE_REASON_TEXT[reasonKey] ?? `No se envió (${gateError?.message ?? reasonKey})`;
    if (reasonKey === "reserva_perdida") return { taskId: id, action: "ocupada" };
    if (reasonKey === "pausa_general" || reasonKey === "error_compuerta") {
      await release(supabase, id, token, "programada", text);
      return { taskId: id, action: "liberada", detail: text };
    }
    if (reasonKey === "linea_incompatible" || reasonKey === "datos_incompatibles") {
      await release(supabase, id, token, "pendiente", text);
      if (task.status_reason !== text) {
        await logOpportunityEvent({
          opportunityId: task.opportunity_id,
          actor: "sistema",
          dimension: "seguimiento",
          to: "pendiente",
          reason: text,
          detail: { tarea: id, contacto: task.step },
        });
      }
      return { taskId: id, action: "pendiente", detail: text };
    }
    await finish(supabase, id, token, "cancelada", text);
    if (reasonKey === "chat_tomado" || reasonKey === "atencion_humana") {
      await setOpportunityState({
        opportunityId: task.opportunity_id,
        dimension: "seguimiento",
        field: "followup_state",
        value: "caido",
        actor: "sistema",
        reason: text,
        extra: { followup_reason: text, followup_next_at: null },
      });
    } else {
      await logOpportunityEvent({
        opportunityId: task.opportunity_id,
        actor: "sistema",
        dimension: "seguimiento",
        to: "cancelado",
        reason: text,
        detail: { tarea: id, contacto: task.step },
      });
    }
    return { taskId: id, action: "cancelada", detail: text };
  }

  return null;
}

/** El chat queda en la línea por la que sale. Si no se pudo guardar, la tarea vuelve a pendiente sin gastar el intento. */
async function pasarALineaDeSalida(supabase: Db, task: any, token: string, chat: Parameters<typeof pasarChatALinea>[0], lineaId: string): Promise<ExecResult | null> {
  try {
    await pasarChatALinea(chat, lineaId, supabase);
    return null;
  } catch (err) {
    if (!esFallaDeBase(err)) throw err;
    const motivo = `No se pudo pasar el chat a la línea nueva: ${DETALLE_SIN_LEER}.`;
    await release(supabase, task.id, token, "pendiente", motivo);
    return { taskId: task.id, action: "pendiente", detail: motivo };
  }
}

/**
 * 25/12 (etapa 1B): el teléfono se reserva entre todos los envíos automáticos, antes de la compuerta (así una baja que
 * llega en el medio todavía frena). Si otro lo tomó, o no se puede verificar, la tarea no se cancela: queda pendiente
 * con el motivo y se corre su hora. Devuelve null si puede seguir.
 */
async function reservarTelefono(supabase: Db, task: any, token: string, clock: () => Date): Promise<ExecResult | null> {
  const r = await reservarEnvio(supabase, { origen: "seguimiento", referencia: task.id, contactoId: task.contact_id });
  if (r?.resultado === "ok") return null;
  const conflicto = r?.resultado === "conflicto" ? r : null;
  const motivo = conflicto ? textoConflicto(conflicto) : `${PREFIJO_DIFERIDO}: no se pudo comprobar si otro envío ya tomó el teléfono: ${DETALLE_SIN_LEER}.`;
  const at = new Date(clock().getTime() + (conflicto?.esperaSegundos ?? 600) * 1000);
  await release(supabase, task.id, token, "pendiente", motivo, { at, offsetHours: null });
  if (task.status_reason !== motivo) {
    await logOpportunityEvent({ opportunityId: task.opportunity_id, actor: "sistema", dimension: "seguimiento", to: "pendiente", reason: motivo, detail: { tarea: task.id, contacto: task.step } });
  }
  return { taskId: task.id, action: "pendiente", detail: motivo };
}

/**
 * 26/12: el seguimiento sale por WhatsApp. Si la charla de la tarea es de otro canal (una red o el formulario), el
 * mensaje queda en el hilo de WhatsApp del área donde entra la respuesta. null: la charla ya es de WhatsApp.
 */
async function canalAparte(supabase: Db, conversation: any, areaLinea: string, proveedor: "meta" | "wasender"): Promise<CanalCampana | null> {
  const tipo = conversation.channels?.type as string | undefined;
  if (!tipo || tipo === "whatsapp") return null;
  return canalWhatsAppDeArea(supabase, areaCanalCampana(conversation.area, areaLinea, proveedor));
}

/** El hilo donde queda lo que sale; si falta, se abre. null: no se pudo, no sale nada y la tarea queda pendiente. */
async function hiloDelEnvio(supabase: Db, task: any, token: string, canal: { id: string; area: Area } | null, clock: () => Date): Promise<string | null> {
  if (!canal) return task.conversation_id;
  try {
    return (await findOrCreateConversation({ contactId: task.contact_id, channelId: canal.id, area: canal.area })).id as string;
  } catch (err: any) {
    // La tarea ya está reservada: cualquier falla la devuelve, así no queda como envío incierto sin haber salido.
    console.error(`[seguimiento] tarea ${task.id}: no se pudo abrir el hilo de WhatsApp:`, err?.message ?? err);
    await release(supabase, task.id, token, "pendiente", SIN_HILO, { at: new Date(reintentoDelRecontacto(task, clock()).scheduled_at), offsetHours: null });
    return null;
  }
}

const SIN_HILO = `No se pudo abrir el chat de WhatsApp: ${DETALLE_SIN_LEER}.`;

/** Cierre de un contacto enviado: tarea, conversación y estados de la oportunidad. Igual para Meta y Wasender. */
async function cerrarEnviada(supabase: Db, task: any, token: string, messageId: string, externalId: string | null, sentAt: string, hiloId: string) {
  const id = task.id as string;
  await finish(supabase, id, token, "enviada", null, { messageId, externalId, sentAt });
  await supabase.from("conversations").update({ last_message_at: sentAt }).eq("id", hiloId);
  await setOpportunityState({
    opportunityId: task.opportunity_id,
    dimension: "seguimiento",
    field: "followup_state",
    value: "activo",
    actor: "sistema",
    reason: `Contacto ${task.step} enviado`,
    extra: { followup_reason: `Contacto ${task.step} enviado`, followup_next_at: null },
    detail: { tarea: id, mensaje: messageId },
  });
  // 19/12 (plan de errores, T4): el contacto ya salió. Si no se puede leer la oportunidad, no se cambia la
  // captación y queda en el registro del servidor; nunca se lanza (el envío no se repite).
  let opp: { capture_state: string } | null = null;
  try {
    opp = exigir(await supabase.from("opportunities").select("capture_state").eq("id", task.opportunity_id).single(), "leer la captación tras enviar el seguimiento");
  } catch (err: any) {
    console.error(`[seguimiento] tarea ${id}, oportunidad ${task.opportunity_id}: ${err?.message ?? err}. La captación no se actualizó.`);
  }
  if (opp?.capture_state === "en_conversacion") {
    await setOpportunityState({
      opportunityId: task.opportunity_id,
      dimension: "captacion",
      field: "capture_state",
      value: "en_seguimiento",
      actor: "sistema",
      reason: `Contacto ${task.step} de seguimiento enviado`,
    });
  }
}

/**
 * 13/11: el bot leyó la conversación y decidió que no corresponde insistir.
 * La tarea se cancela con su motivo y la oportunidad deja de recibir contactos
 * automáticos (queda «caído», igual que cuando no responde al contacto 2).
 */
async function noInsistir(supabase: Db, task: any, motivo: string, token: string | null = null): Promise<ExecResult> {
  const reason = motivoNoInsistir(task.step, motivo);
  if (token) {
    // Tarea ya reservada ('enviando'): `updateTask` no la toca. Se cierra con su token y se libera la marca de
    // recontacto, para que una tarea que no salió no cuente como «ya recibió» ni para el tope del día.
    await finish(supabase, task.id, token, "cancelada", reason);
    await (supabase.from("followup_tasks") as any).update({ canal: null, telefono_clave: null }).eq("id", task.id).neq("status", "enviada");
  } else {
    await updateTask(supabase, task.id, { status: "cancelada", status_reason: reason });
  }
  await setOpportunityState({
    opportunityId: task.opportunity_id,
    dimension: "seguimiento",
    field: "followup_state",
    value: "caido",
    actor: "sistema",
    reason,
    extra: { followup_reason: reason, followup_next_at: null },
    detail: { tarea: task.id, contacto: task.step, decidio: "bot" },
  });
  return { taskId: task.id, action: "cancelada", detail: reason };
}

/**
 * 22/11: el recontacto por plantilla no sale y no va a salir. La tarea se cancela con su motivo.
 *  - `caer: true` (pidió no recibir): la oportunidad deja de recibir contactos automáticos («caído»).
 *  - `caer: false` (ya recibió un recontacto en los últimos 30 días): la oportunidad NO pasa a «caído»; solo se
 *    limpia el próximo contacto programado, para que no quede una fecha colgada de una tarea cancelada. Si la
 *    persona no responde, la cierra el motor de caídos como siempre.
 * `token`: si la tarea ya estaba reservada, se cierra con `followup_finish`.
 */
async function cancelarRecontacto(supabase: Db, task: any, motivo: string, opts: { caer: boolean; token?: string | null } = { caer: true }): Promise<ExecResult> {
  if (opts.token) await finish(supabase, task.id, opts.token, "cancelada", motivo);
  else await updateTask(supabase, task.id, { status: "cancelada", status_reason: motivo });
  if (opts.caer) {
    await setOpportunityState({
      opportunityId: task.opportunity_id,
      dimension: "seguimiento",
      field: "followup_state",
      value: "caido",
      actor: "sistema",
      reason: motivo,
      extra: { followup_reason: motivo, followup_next_at: null },
      detail: { tarea: task.id, contacto: task.step, canal: CANAL_PLANTILLA_RECONTACTO },
    });
  } else {
    await (supabase.from("opportunities") as any)
      .update({ followup_next_at: null, followup_reason: motivo, updated_at: new Date().toISOString() })
      .eq("id", task.opportunity_id);
    await logOpportunityEvent({
      opportunityId: task.opportunity_id,
      actor: "sistema",
      dimension: "seguimiento",
      to: "cancelado",
      reason: motivo,
      detail: { tarea: task.id, contacto: task.step, canal: CANAL_PLANTILLA_RECONTACTO },
    });
  }
  return { taskId: task.id, action: "cancelada", detail: motivo };
}

/**
 * Contacto de seguimiento por Wasender (12/11). Mismos pasos que por Meta:
 * preparar, volver a mirar la hora, reservar, compuerta, última comprobación,
 * enviar y registrar. Un resultado incierto queda a revisar y nunca se reenvía solo.
 */
async function processTaskWasender(
  supabase: Db,
  task: any,
  conversation: { id: string; area: Area; channels?: { type: string } | null },
  contact: { id: string; full_name: string | null; phone: string },
  lineaId: string,
  timing: { base: Date; scheduledAt: Date; targetHours: number },
  clock: () => Date
): Promise<ExecResult> {
  const id = task.id as string;
  const prep = await prepararEnvioWasender(
    { lineaId, rubroId: task.rubro_id, area: conversation.area, proposito: task.step === 3 ? "seguimiento_3" : "seguimiento_2", plantillaOpcional: true },
    supabase
  );
  if (!prep.ok) {
    await markPending(supabase, task, prep.reason);
    return { taskId: id, action: "pendiente", detail: prep.reason };
  }
  const aparte = await canalAparte(supabase, conversation, prep.linea.area, "wasender");
  if (aparte && !aparte.ok) {
    await markPending(supabase, task, aparte.motivo, reintentoDelRecontacto(task, clock()));
    return { taskId: id, action: "pendiente", detail: aparte.motivo };
  }
  // 13/11: el bot decide si corresponde y, por Wasender, redacta el mensaje.
  // Si no pudo decidir, sale la plantilla de respaldo (la regla ya limita plazos y cantidad).
  let criterio: Awaited<ReturnType<typeof consultarCriterio>>;
  try {
    criterio = await consultarCriterio({ conversationId: conversation.id, area: conversation.area, contactId: contact.id, paso: task.step, textoLibre: true, ahora: clock() }, supabase);
  } catch (err) {
    // 19/12 (T4): con la base fallando no se sabe si corresponde insistir: no sale nada y se vuelve a mirar.
    if (!esFallaDeBase(err)) throw err;
    const motivo = `No se pudo consultar el criterio del bot: ${DETALLE_SIN_LEER}.`;
    await markPending(supabase, task, motivo);
    return { taskId: id, action: "pendiente", detail: motivo };
  }
  if (criterio && !criterio.escribir) return noInsistir(supabase, task, criterio.motivo);
  const texto =
    criterio?.texto ||
    (prep.plantilla
      ? textoDePlantilla(
          prep.plantilla,
          { nombre: contact.full_name ?? "", asesor: prep.perfil?.agent_presentation_name?.trim() ?? "", marca: prep.perfil?.brand_name?.trim() ?? "" },
          contact.id
        )
      : "");
  if (!texto) {
    const reason = "El bot no pudo redactar el mensaje y el perfil no tiene una plantilla de respaldo: queda pendiente y se reintenta.";
    await markPending(supabase, task, reason);
    return { taskId: id, action: "pendiente", detail: reason };
  }
  const redactadoPorBot = !!criterio?.texto;

  // Hora y calendario de nuevo, después de las consultas y antes de reservar.
  const beforeClaim = clock();
  const fresh = await loadContactCalendar(beforeClaim);
  if (fresh.error) return { taskId: id, action: "esperar", detail: fresh.error };
  const second = decideAtExecution(timing, beforeClaim, fresh.calendar);
  if (second.action !== "enviar") return applyTiming(supabase, task, second, null);

  const token = randomUUID();
  const { data: claimed } = await supabase.rpc("followup_claim", { p_task: id, p_token: token });
  if (claimed !== true) return { taskId: id, action: "ocupada" };
  // La compuerta reconoce la línea de Wasender por esta columna (migración 0605).
  await (supabase.from("followup_tasks") as any).update({ wasender_line_id: prep.linea.id }).eq("id", id);

  const frenada = (await reservarTelefono(supabase, task, token, clock)) ?? (await pasarCompuerta(supabase, task, token));
  if (frenada) return frenada;
  // Revisión 15/11: tope único de 3 automáticos sin respuesta por persona.
  try {
    if (await frenaPorTope(task.contact_id, supabase)) return noInsistir(supabase, task, TEXTO_TOPE, token);
  } catch (err) {
    return pendienteSinLeerTope(supabase, task, err, token);
  }

  const atSend = clock();
  const third = decideAtExecution(timing, atSend, fresh.calendar);
  if (third.action !== "enviar") return applyTiming(supabase, task, third, token);

  const hiloId = await hiloDelEnvio(supabase, task, token, aparte, clock);
  if (!hiloId) return { taskId: id, action: "pendiente", detail: SIN_HILO };

  let envio: Awaited<ReturnType<typeof enviarPorWasender>>;
  try {
    envio = await enviarPorWasender({ lineaId: prep.linea.id, to: contact.phone, body: texto, plantilla: redactadoPorBot ? undefined : prep.plantilla?.nombre }, { supabase });
    if (!envio.externalId) throw new Error("Wasender respondió sin el identificador del mensaje.");
  } catch (err) {
    const f = clasificarFallaWasender(err);
    const note = notaFallaWasender(f);
    // 16/12 y 19/12 (antibucle): un solo reintento ante una falla temporal; el resto de lo rechazado queda
    // «fallida» (final, fuera de la cola) y solo lo incierto va a «a_revisar».
    const destino = resultadoFallaSeguimiento(f, (task.attempts ?? 0) + 1, note);
    await finish(supabase, id, token, destino.status, destino.nota);
    if (destino.status === "a_revisar") {
      await logOpportunityEvent({ opportunityId: task.opportunity_id, actor: "sistema", dimension: "seguimiento", to: "a_revisar", reason: note, detail: { tarea: id, contacto: task.step } });
    }
    return { taskId: id, action: destino.status === "programada" ? "liberada" : destino.status, detail: destino.nota };
  }

  const externalId = envio.externalId;
  const sentAt = clock().toISOString();
  let messageId: string | null = null;
  for (let i = 0; i < SAVE_RETRIES && !messageId; i++) {
    const { data: msg } = await insertMessageRow(
      supabase,
      {
        conversation_id: hiloId,
        sender_type: "agente_ia",
        direction: "saliente",
        body: texto,
        external_message_id: externalId,
        delivery_status: "enviado",
        delivery_status_at: sentAt,
        created_at: sentAt,
        metadata: { ...envio.metadata, automatico: "seguimiento", followup_task_id: id, followup_step: task.step, redactado_por: redactadoPorBot ? "bot" : "plantilla", ...(criterio?.motivo ? { criterio: criterio.motivo } : {}) },
        origin: "seguimiento",
      },
      { select: "id" }
    );
    messageId = msg?.id ?? null;
  }
  if (!messageId) {
    const note = `Wasender aceptó el contacto ${task.step} (${externalId}) pero no se pudo registrar en la conversación. No se reenvía.`;
    await finish(supabase, id, token, "a_revisar", note, { externalId });
    return { taskId: id, action: "a_revisar", detail: note };
  }
  // 19/12 (plan de errores, T4): el contacto ya salió y quedó registrado. Si no se puede marcar la línea en la
  // conversación, se reintenta una vez; si sigue fallando, queda en el registro del servidor con los ids y en el
  // detalle del resultado. Nunca se lanza: el envío no se repite.
  const marcarLinea = async () => {
    try {
      exigir(await (supabase.from("conversations") as any).update({ wasender_line_id: prep.linea.id }).eq("id", hiloId), "marcar la línea de Wasender en la conversación");
      return true;
    } catch (err: any) {
      console.error(`[seguimiento] tarea ${id}, conversación ${hiloId}, mensaje ${messageId}: ${err?.message ?? err}`);
      return false;
    }
  };
  const lineaMarcada = (await marcarLinea()) || (await marcarLinea());
  await cerrarEnviada(supabase, task, token, messageId, externalId, sentAt, hiloId);
  return { taskId: id, action: "enviada", detail: `contacto ${task.step} por Wasender${lineaMarcada ? "" : " (no se pudo marcar la línea en la conversación)"}` };
}

async function processTask(supabase: Db, task: any, now: Date, calendar: ContactCalendar, clock: () => Date): Promise<ExecResult> {
  const id = task.id as string;
  const timing = { base: new Date(task.base_at), scheduledAt: new Date(task.scheduled_at), targetHours: task.target_hours };
  const first = decideAtExecution(timing, now, calendar);
  if (first.action !== "enviar") return applyTiming(supabase, task, first, null);

  // Datos para el envío.
  const { data: conversation, error: errConversacion } = await supabase
    .from("conversations")
    .select("id, area, line_id, contact_id, contacts(id, full_name, phone), channels(type)")
    .eq("id", task.conversation_id)
    .maybeSingle();
  if (errConversacion) {
    // 25/12 (CAMP-11): antes una lectura fallida cerraba la tarea como «El contacto no tiene teléfono».
    const motivo = `No se pudo leer la conversación: ${DETALLE_SIN_LEER}.`;
    await markPending(supabase, task, motivo);
    return { taskId: id, action: "pendiente", detail: motivo };
  }
  const contact = (conversation as any)?.contacts;
  if (!conversation || !contact?.phone) {
    await updateTask(supabase, id, { status: "fallida", status_reason: "El contacto no tiene teléfono" });
    return { taskId: id, action: "fallida", detail: "Sin teléfono" };
  }

  // 12/11 (bloque 4): si el chat sale por Wasender (habla por una línea de Wasender o
  // su línea de Meta fue reemplazada), el contacto sale por ahí con una plantilla propia.
  // El circuito, los plazos y la compuerta son los mismos. El camino de Meta no cambia.
  let salida: Awaited<ReturnType<typeof salidaDeConversacion>>;
  try {
    salida = await salidaDeConversacion(task.conversation_id, supabase);
  } catch (err) {
    if (!esFallaDeBase(err)) throw err;
    const motivo = `No se pudo leer por qué línea habla el chat: ${DETALLE_SIN_LEER}.`;
    await markPending(supabase, task, motivo);
    return { taskId: id, action: "pendiente", detail: motivo };
  }
  if (salida.proveedor === "wasender") {
    if ((conversation as any).contact_id !== task.contact_id) {
      const reason = "La conversación no corresponde al contacto de la tarea: no se envía hasta revisarlo.";
      await markPending(supabase, task, reason);
      return { taskId: id, action: "pendiente", detail: reason };
    }
    return processTaskWasender(supabase, task, conversation as any, contact, salida.lineaId, timing, clock);
  }

  // La línea se valida antes de elegir plantilla y credenciales. 25/12, orden del dueño: con la línea del chat apagada
  // sale por la nueva activa del mismo perfil y área.
  let destino: Awaited<ReturnType<typeof lineaDeEnvio>>;
  try {
    destino =
      (conversation as any).contact_id !== task.contact_id
        ? { ok: false, motivo: "La conversación no corresponde al contacto de la tarea: no se envía hasta revisarlo." }
        : await lineaDeEnvio(conversation as any, supabase, { rubroId: task.rubro_id });
  } catch (err) {
    if (!esFallaDeBase(err)) throw err;
    const motivo = `No se pudo leer la línea del chat: ${DETALLE_SIN_LEER}.`;
    await markPending(supabase, task, motivo);
    return { taskId: id, action: "pendiente", detail: motivo };
  }
  // La plantilla se asigna por línea: la conexión de siempre sin línea cargada no alcanza.
  if (!destino.ok || !destino.line) {
    const motivo = destino.ok ? "Falta una línea activa del perfil para esta conversación: queda pendiente." : destino.motivo;
    await markPending(supabase, task, motivo);
    return { taskId: id, action: "pendiente", detail: motivo };
  }
  const line = destino.line;
  // La compuerta (`followup_gate`) pide la línea del área del chat: un chat de Penal no sale por la de Civil hasta que
  // se cambie con una migración. Se corta acá, sin reservar el teléfono ni mover el chat.
  if (line.area !== (conversation as any).area) {
    const motivo = "Un chat de Penal no puede salir por la línea de Civil hasta cambiar la comprobación de la base: queda pendiente.";
    await markPending(supabase, task, motivo);
    return { taskId: id, action: "pendiente", detail: motivo };
  }
  // 26/12: por una línea que Meta limitó por spam no sale ninguna plantilla sola. Corre su hora para no tapar al resto.
  const frenoSpam = await motivoFrenoAutomatico(line.id, supabase);
  if (frenoSpam) {
    await markPending(supabase, task, frenoSpam, reintentoDelRecontacto(task, clock()));
    return { taskId: id, action: "pendiente", detail: frenoSpam };
  }
  const aparte = await canalAparte(supabase, conversation, line.area, "meta");
  if (aparte && !aparte.ok) {
    // Corre su hora: una pendiente que no se destraba sola no puede quedar tapando al resto.
    await markPending(supabase, task, aparte.motivo, reintentoDelRecontacto(task, clock()));
    return { taskId: id, action: "pendiente", detail: aparte.motivo };
  }

  // 22/11: recontacto de las 72 h por plantilla de Meta. Fuera de la ventana de 24 h el contacto 2
  // sale con la plantilla de recontacto del rubro (y si no hay, no sale nada). Con el rubro apagado,
  // en el contacto 3 o con la ventana abierta, todo sigue como antes.
  const perfil = perfilDeArea((conversation as any).area);
  const configRecontacto = await configRecontactoPlantilla(perfil, supabase);
  // 19/12 (plan de errores, T4): sin saber cuándo escribió la persona no se elige la plantilla paga ni el texto
  // libre: la tarea queda pendiente y se vuelve a mirar más tarde.
  let ultimoEntranteAt: Date | null = null;
  if (configRecontacto.activo) {
    try {
      ultimoEntranteAt = await ultimoEntranteDe(task.conversation_id, supabase);
    } catch (err) {
      if (!esFallaDeBase(err)) throw err;
      console.error(`[seguimiento] tarea ${id}:`, err.message);
      const motivo = `No se pudo leer el último mensaje de la persona: ${DETALLE_SIN_LEER}.`;
      await markPending(supabase, task, motivo, reintentoDelRecontacto(task, clock()));
      return { taskId: id, action: "pendiente", detail: motivo };
    }
  }
  const canal = configRecontacto.activo
    ? canalDelContacto({ config: configRecontacto, paso: task.step, ultimoEntranteAt, ahora: clock() })
    : ({ canal: "como_hoy", motivo: "apagado" } as const);
  if (canal.canal === "wasender") {
    // PUNTO DE EXTENSIÓN (migración a Wasender): cuando el rubro tenga sus líneas de Wasender, el
    // recontacto sale por `processTaskWasender` en lugar de la plantilla. Todavía no está conectado:
    // la tarea queda pendiente con el motivo y no sale nada por Meta.
    await markPending(supabase, task, TEXTO_WASENDER_PENDIENTE, reintentoDelRecontacto(task, clock()));
    return { taskId: id, action: "pendiente", detail: TEXTO_WASENDER_PENDIENTE };
  }
  const porRecontacto = canal.canal === "plantilla_recontacto";
  const purposes = porRecontacto
    ? ([PROPOSITO_RECONTACTO] as const)
    : task.step === 3
    ? (["seguimiento_3", "seguimiento"] as const)
    : (["seguimiento"] as const);
  const check = await purposeTemplateCheck(line, [...purposes]);
  if (porRecontacto) {
    const ahoraRecontacto = clock();
    const [yaRecibio, bloqueo, calidad, freno, enviadosHoy, recontactosHoyRubro] = await Promise.all([
      yaRecibioRecontacto(task.rubro_id, contact.phone, id, ahoraRecontacto, supabase),
      contactBlockReason(task.contact_id),
      calidadDeLinea(line.id, ahoraRecontacto, supabase),
      frenoDeLineaMeta(line.id, ahoraRecontacto, supabase),
      line.daily_limit != null ? enviadosHoyPorLinea(line.id, ahoraRecontacto, supabase) : Promise.resolve(0),
      recontactosHoyDelRubro(task.rubro_id, ahoraRecontacto, supabase),
    ]);
    const decision = decidirRecontacto({
      ahora: ahoraRecontacto,
      calendar,
      hayPlantilla: !!check.resolved,
      yaRecibio,
      baja: bloqueo?.detentionId ? bloqueo.label : null,
      bajaSinComprobar: !!bloqueo && !bloqueo.detentionId,
      calidadLinea: calidad,
      freno,
      limiteDiario: line.daily_limit,
      enviadosHoy,
      maxDia: configRecontacto.maxDia,
      recontactosHoyRubro,
    });
    if (!decision.salir) {
      if (decision.destino === "esperar") {
        // Fuera de horario: se corre la hora para no quedar al frente de la lista (la franja la decide el calendario).
        await updateTask(supabase, id, reintentoDelRecontacto(task, ahoraRecontacto));
        return { taskId: id, action: "esperar", detail: decision.motivo };
      }
      if (decision.destino === "pendiente") {
        await markPending(supabase, task, decision.motivo, { line_id: line.id, ...reintentoDelRecontacto(task, ahoraRecontacto) });
        return { taskId: id, action: "pendiente", detail: decision.motivo };
      }
      return cancelarRecontacto(supabase, task, decision.motivo, { caer: decision.caer });
    }
  }
  if (!check.resolved) {
    const reason = `Falta configurar: ${check.missing.join("; ")}. El seguimiento queda pendiente.`;
    await updateTask(supabase, id, { status: "pendiente", status_reason: reason, line_id: line.id, ...(porRecontacto ? reintentoDelRecontacto(task, clock()) : {}) });
    return { taskId: id, action: "pendiente", detail: reason };
  }
  const profile = await getProfile(task.rubro_id);
  const built = buildBodyParameters(check.resolved.analysis, check.resolved.sources, {
    "contacto.nombre": contact.full_name ?? "",
    "perfil.presentacion": profile?.agent_presentation_name ?? "",
    "perfil.marca": profile?.brand_name ?? "",
  });
  if (!built.ok) {
    const reason = `No se envía: falta ${built.missing.map((m) => `${m.label} para ${m.variable}`).join(", ")}. Queda pendiente.`;
    await updateTask(supabase, id, { status: "pendiente", status_reason: reason, line_id: line.id, template_id: check.resolved.template.id, ...(porRecontacto ? reintentoDelRecontacto(task, clock()) : {}) });
    return { taskId: id, action: "pendiente", detail: reason };
  }

  // 13/11: el bot relee la conversación y decide si corresponde insistir. Por Meta
  // sale la plantilla aprobada; si el bot no pudo decidir, vale la regla de siempre.
  let criterio: Awaited<ReturnType<typeof consultarCriterio>>;
  try {
    criterio = await consultarCriterio(
      { conversationId: (conversation as any).id, area: (conversation as any).area as Area, contactId: contact.id, paso: task.step, textoLibre: false, ahora: clock() },
      supabase
    );
  } catch (err) {
    // 19/12 (T4): con la base fallando no se sabe si corresponde insistir: no sale nada y se vuelve a mirar.
    if (!esFallaDeBase(err)) throw err;
    const motivo = `No se pudo consultar el criterio del bot: ${DETALLE_SIN_LEER}.`;
    await updateTask(supabase, id, { status: "pendiente", status_reason: motivo, line_id: line.id, template_id: check.resolved.template.id, ...(porRecontacto ? reintentoDelRecontacto(task, clock()) : {}) });
    return { taskId: id, action: "pendiente", detail: motivo };
  }
  if (criterio && !criterio.escribir) return noInsistir(supabase, task, criterio.motivo);

  // 22/11: el tope de 3 automáticos sin respuesta se mira ANTES de reservar y de marcar el recontacto.
  try {
    if (await frenaPorTope(task.contact_id, supabase)) return noInsistir(supabase, task, TEXTO_TOPE);
  } catch (err) {
    return pendienteSinLeerTope(supabase, task, err, null, porRecontacto ? reintentoDelRecontacto(task, clock()) : null);
  }

  // Hora y calendario de nuevo, después de las consultas y antes de reservar.
  const beforeClaim = clock();
  const fresh = await loadContactCalendar(beforeClaim);
  if (fresh.error) return { taskId: id, action: "esperar", detail: fresh.error };
  const second = decideAtExecution(timing, beforeClaim, fresh.calendar);
  if (second.action !== "enviar") return applyTiming(supabase, task, second, null);

  // Reserva: una sola ejecución puede enviarla.
  const token = randomUUID();
  const { data: claimed } = await supabase.rpc("followup_claim", { p_task: id, p_token: token });
  if (claimed !== true) return { taskId: id, action: "ocupada" };
  await supabase.from("followup_tasks").update({ line_id: line.id, template_id: check.resolved.template.id }).eq("id", id);
  if (porRecontacto) {
    // Candado en la base (migración 0640, RPC `followup_recontacto_reservar`): una sola reserva por teléfono
    // normalizado a la vez; comprueba ahí adentro la ventana de 30 días y el tope diario del rubro, y deja la
    // marca de canal y la clave de teléfono. Dos latidos simultáneos no pueden mandarle a la misma persona.
    const reserva = await reservarRecontacto({ tarea: id, token, telefono: contact.phone, maxDia: configRecontacto.maxDia, ahora: clock() }, supabase);
    if (reserva === "reserva_perdida") return { taskId: id, action: "ocupada" };
    if (reserva === "ya_recibio") return cancelarRecontacto(supabase, task, TEXTO_YA_RECIBIO, { caer: false, token });
    if (reserva === "tope_dia") {
      const motivo = TEXTO_TOPE_DIA(configRecontacto.maxDia);
      await release(supabase, id, token, "pendiente", motivo, { at: proximoIntento(clock(), new Date(task.base_at)), offsetHours: null });
      return { taskId: id, action: "pendiente", detail: motivo };
    }
    if (reserva === "error") {
      const motivo = "No se pudo reservar el recontacto (¿falta aplicar la migración 0640?): no se envía y queda pendiente.";
      await release(supabase, id, token, "pendiente", motivo, { at: proximoIntento(clock(), new Date(task.base_at)), offsetHours: null });
      return { taskId: id, action: "pendiente", detail: motivo };
    }
  }

  // Teléfono reservado y compuerta en la base inmediatamente antes de enviar. La compuerta exige que el chat ya esté en
  // la línea por la que sale.
  const frenada =
    (await reservarTelefono(supabase, task, token, clock)) ??
    (await pasarALineaDeSalida(supabase, task, token, conversation as any, line.id)) ??
    (await pasarCompuerta(supabase, task, token));
  if (frenada) return frenada;
  // Revisión 15/11: tope único de 3 automáticos sin respuesta por persona.
  try {
    if (await frenaPorTope(task.contact_id, supabase)) return noInsistir(supabase, task, TEXTO_TOPE, token);
  } catch (err) {
    return pendienteSinLeerTope(supabase, task, err, token, porRecontacto ? reintentoDelRecontacto(task, clock()) : null);
  }

  // Última comprobación de hora, calendario y plazo, justo antes de llamar a Meta.
  const atSend = clock();
  const third = decideAtExecution(timing, atSend, fresh.calendar);
  if (third.action !== "enviar") return applyTiming(supabase, task, third, token);

  const hiloId = await hiloDelEnvio(supabase, task, token, aparte, clock);
  if (!hiloId) return { taskId: id, action: "pendiente", detail: SIN_HILO };

  // Envío.
  const template = check.resolved.template;
  let externalId: string | null = null;
  try {
    const result: any = await sendWhatsAppTemplate(
      (conversation as any).area as Area,
      contact.phone,
      template.name,
      template.language,
      built.parameters,
      { credentialKey: line.credential_key }
    );
    externalId = result?.messages?.[0]?.id ?? null;
  } catch (err) {
    const f = classifySendFailure(err);
    const note = failureNote(f);
    // 26/12: el 131048 es de la línea, no de la persona: se frena la línea y la tarea espera en vez de darse por fallida.
    if (f.code === CODIGO_FRENO_SPAM && (await frenarAlEnviar(line.id, supabase))) {
      await release(supabase, id, token, "pendiente", note, { at: proximoIntento(clock(), new Date(task.base_at)), offsetHours: null });
      return { taskId: id, action: "pendiente", detail: note };
    }
    if (f.kind === "plantilla" || f.kind === "cuenta") await recordTemplateSendError(template.id, note);
    // 16/12 y 19/12 (antibucle): la plantilla rechazada y la línea o la cuenta ya no vuelven a «pendiente» (se
    // reenviaban en cada latido): quedan «fallida», final y fuera de la cola, hasta que una persona las
    // reintente. Una falla temporal tiene un solo reintento. Solo lo incierto va a «a_revisar».
    const destino = resultadoFallaSeguimiento(f, (task.attempts ?? 0) + 1, note);
    await finish(supabase, id, token, destino.status, destino.nota);
    if (destino.status === "a_revisar") {
      await logOpportunityEvent({
        opportunityId: task.opportunity_id,
        actor: "sistema",
        dimension: "seguimiento",
        to: "a_revisar",
        reason: note,
        detail: { tarea: id, contacto: task.step },
      });
    }
    return { taskId: id, action: destino.status === "programada" ? "liberada" : destino.status, detail: destino.nota };
  }

  // Meta aceptó: queda en la conversación con su identificador y estado.
  const body = previewBody(template.variables, (_v, i) => {
    const p = built.parameters[i];
    return p ? p.text : "";
  });
  const sentAt = clock().toISOString();
  let messageId: string | null = null;
  for (let i = 0; i < SAVE_RETRIES && !messageId; i++) {
    const { data: msg } = await insertMessageRow(supabase, {
        conversation_id: hiloId,
        sender_type: "agente_ia",
        direction: "saliente",
        body: body || `[Plantilla ${template.name}]`,
        external_message_id: externalId,
        delivery_status: "enviado",
        delivery_status_at: sentAt,
        created_at: sentAt,
        metadata: {
          automatico: "seguimiento",
          followup_task_id: id,
          followup_step: task.step,
          plantilla: template.name,
          ...(porRecontacto ? { recontacto_plantilla: true, canal: CANAL_PLANTILLA_RECONTACTO } : {}),
        },
        origin: "seguimiento",
      }, { select: "id" });
    messageId = msg?.id ?? null;
  }
  if (!messageId) {
    const note = `Meta aceptó el contacto ${task.step} (${externalId}) pero no se pudo registrar en la conversación. No se reenvía.`;
    await finish(supabase, id, token, "a_revisar", note, { externalId });
    return { taskId: id, action: "a_revisar", detail: note };
  }
  // El hilo de WhatsApp queda asociado a la línea, así las respuestas manuales salen por la misma.
  if (aparte) await anotar(supabase.from("conversations").update({ line_id: line.id }).eq("id", hiloId).is("line_id", null), `asociar la conversación ${hiloId} a su línea`);
  await cerrarEnviada(supabase, task, token, messageId, externalId, sentAt, hiloId);
  return { taskId: id, action: "enviada", detail: `contacto ${task.step}` };
}

/** Un latido completo: programar y mandar lo vencido. Lo llama el cron. */
export async function runFollowupTick(opts: { now?: Date } = {}) {
  // 4/12 · auditoría: si la programación falla entera, lo ya vencido igual se manda. El error no se pierde:
  // vuelve en `errorPlan` para que el latido lo anote.
  let plan: PlanResult | null = null;
  let errorPlan: string | null = null;
  try {
    plan = await planFollowups(opts);
  } catch (err: any) {
    errorPlan = String(err?.message ?? err).slice(0, 300);
    console.error("[seguimiento] Falló la programación; se envía igual lo vencido:", errorPlan);
  }
  const exec = await runDueFollowups(opts);
  return { plan, exec, errorPlan: errorPlan ?? (plan?.errores ? `${plan.errores} sin programar: ${plan.primerError ?? "error"}` : null) };
}
