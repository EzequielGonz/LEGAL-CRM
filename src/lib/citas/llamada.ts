/**
 * Llamada al captado (05/12, pedido del dueño, los 4 rubros), sobre la base.
 * Reglas puras en `./llamada-reglas.ts`.
 *
 * - Al captar: se crea la cita «llamada» (próximo día hábil a la mañana, día a
 *   confirmar) y se programan la pregunta del día y los dos recordatorios.
 * - La respuesta de la persona («el martes a la tarde», «3», «no puedo») corre
 *   la cita y reprograma los recordatorios.
 * - Desde Citas el equipo cambia día y franja con el menú Lunes a Viernes.
 *
 * Los envíos los hace la cola de `cita_tareas` (ver `ejecutarTareaLlamada`),
 * que revalida pausa de envíos, detención, franja horaria y ventana del canal
 * justo antes de mandar. Nada de esto toca la gestión comercial del bot.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { anotar, esFallaDeBase, exigir } from "@/lib/base/resultado";
import { contactBlockReason } from "@/lib/detention";
import { getAutomationPause } from "@/lib/automation-pause";
import { loadContactCalendar } from "@/lib/contacto/calendario";
import { channelWindow, isContactAllowed, nextAllowedInstant } from "@/lib/contacto/reglas";
import { AutomaticSendBlockedError, bloqueoReintentable, insertMessageRow, sendOutboundMessage } from "@/lib/messaging";
import { logOpportunityEvent } from "@/lib/opportunities";
import { AREA_TO_RUBRO_ID } from "@/lib/rubros";
import { salidaDeConversacion } from "@/lib/wasender/proveedor";
import { claveDeEnvio, ESPERA_SIN_LINEA_MS } from "@/lib/linea-de-envio";
import { sendWhatsAppTemplate } from "@/lib/whatsapp/client";
import { primerNombre } from "@/lib/agentes/cierre-captacion";
import {
  LLAMADA_DURACION_MIN,
  PLANTILLA_RECORDATORIO,
  cuandoTexto,
  diaDe,
  franjaDe,
  instanteDiaAntes,
  instanteLlamada,
  instanteUnaHora,
  esRespuestaAlMenu,
  interpretarPreferencia,
  diaAcordado,
  nombraDiaYHora,
  repiteLaLlamada,
  soloAcusaRecibo,
  quienLlama,
  textoConfirmacion,
  textoPedirDia,
  textoPreguntaDia,
  textoRecordatorioDiaAntes,
  textoRecordatorioUnaHora,
  type DiaHabil,
  type Franja,
  type MensajeDeLaCharla,
  type KindLlamada,
} from "@/lib/citas/llamada-reglas";
import { sinVerificar } from "@/lib/citas/reglas";
import type { Area } from "@/lib/supabase/database.types";

const ABIERTAS = ["pendiente", "confirmada"];

/** Marca de la tarea que sale en lugar de la pregunta: la persona ya dijo el día al aceptar y solo se le confirma. */
const CONFIRMA_EL_DIA = "Confirma el día que dijo al aceptar";

type Admin = ReturnType<typeof createAdminClient>;

async function citaAbiertaDeOportunidad(s: Admin, opportunityId: string) {
  const { data } = await (s.from("appointments") as any)
    .select("id, starts_at, area, conversation_id, opportunity_id, llamada_estado")
    .eq("opportunity_id", opportunityId)
    .eq("kind", "llamada")
    .in("status", ABIERTAS)
    .limit(1)
    .maybeSingle();
  return data as { id: string; starts_at: string; area: Area; conversation_id: string | null; opportunity_id: string; llamada_estado: string | null } | null;
}

/** El día acordado en la charla. Si no se pudo leer, ninguno: se le pregunta, como siempre. */
async function diaQueDijo(s: Admin, conversationId: string, aceptoEn: string | null | undefined, now: Date) {
  if (!aceptoEn) return { dia: null, franja: null };
  const { data, error } = await s
    .from("messages")
    .select("id, direction, body, created_at")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(30);
  if (error) console.error("[llamada] No se pudo leer qué día dijo; se le pregunta:", error.message);
  const acordado = diaAcordado([...((data ?? []) as MensajeDeLaCharla[])].reverse(), aceptoEn, now);
  // Un feriado no se confirma solo: se le pregunta otro día.
  if (acordado.dia && !isContactAllowed(instanteLlamada(now, acordado.dia, acordado.franja), (await loadContactCalendar(now)).calendar)) return { dia: null, franja: null };
  return acordado;
}

/**
 * Crea la llamada de un captado y programa sus tareas. Repetir no duplica.
 * Nunca frena la captación: los errores se informan y se devuelven en null.
 * `aceptoEn`: el mensaje con el que aceptó. Si ahí o después dijo el día, queda ese y se le confirma, sin volver a
 * preguntar (26/12).
 */
export async function crearLlamadaDeCaptado(input: { opportunityId: string; aceptoEn?: string | null; now?: Date }): Promise<{ id: string; starts_at: string } | null> {
  const s = createAdminClient();
  const now = input.now ?? new Date();
  const { data: opp } = await s
    .from("opportunities")
    .select("id, area, contact_id, conversation_id")
    .eq("id", input.opportunityId)
    .maybeSingle();
  if (!opp || !(opp as any).conversation_id) return null;
  const ya = await citaAbiertaDeOportunidad(s, opp.id);
  if (ya) {
    // Si en el primer intento fallaron las tareas, se completan (repetir no duplica).
    await programarTareasLlamada(ya.id, { now, pregunta: ya.llamada_estado !== "confirmado" });
    return ya;
  }
  const { dia, franja } = await diaQueDijo(s, (opp as any).conversation_id, input.aceptoEn, now);
  const inicio = instanteLlamada(now, dia, franja);
  const { data: cita, error } = await (s.from("appointments") as any)
    .insert({
      contact_id: (opp as any).contact_id,
      conversation_id: (opp as any).conversation_id,
      area: (opp as any).area,
      starts_at: inicio.toISOString(),
      ends_at: new Date(inicio.getTime() + LLAMADA_DURACION_MIN * 60000).toISOString(),
      status: dia ? "confirmada" : "pendiente",
      consultation_type: "Llamada al captado",
      kind: "llamada",
      llamada_estado: dia ? "confirmado" : "a_confirmar",
      opportunity_id: opp.id,
    })
    .select("id, starts_at")
    .single();
  if (error || !cita) {
    // Carrera: otra captación simultánea ya la creó.
    if ((error as any)?.code === "23505") return citaAbiertaDeOportunidad(s, opp.id);
    throw new Error(`No se pudo crear la llamada del captado: ${error?.message}`);
  }
  await programarTareasLlamada(cita.id, { now, pregunta: true, confirmaElDia: !!dia });
  await logOpportunityEvent({
    opportunityId: opp.id,
    actor: "ia",
    dimension: "cita",
    to: "llamada_agendada",
    reason: dia ? "Llamada al captado creada sola, el día que dijo la persona al aceptar" : "Llamada al captado creada sola (día a confirmar con la persona)",
    detail: { cita: cita.id, inicio: cita.starts_at },
  }).catch(() => undefined);
  return cita;
}

/**
 * Programa (o reprograma) las tareas de una llamada según su horario actual.
 * La pregunta del día solo se crea una vez; los recordatorios se rehacen.
 */
export async function programarTareasLlamada(citaId: string, opts: { now?: Date; pregunta?: boolean; confirmaElDia?: boolean } = {}) {
  const s = createAdminClient();
  const now = opts.now ?? new Date();
  const { data: cita } = await (s.from("appointments") as any)
    .select("id, area, starts_at, conversation_id, opportunity_id")
    .eq("id", citaId)
    .single();
  if (!cita) return;
  const inicio = new Date(cita.starts_at);
  const base = {
    appointment_id: cita.id,
    rubro_id: AREA_TO_RUBRO_ID[cita.area as Area],
    opportunity_id: cita.opportunity_id,
    conversation_id: cita.conversation_id,
    origin: "recordatorio_cita",
  };
  const { data: existentes } = await (s.from("cita_tareas") as any)
    .select("kind, status, scheduled_at")
    .eq("appointment_id", cita.id);
  const previa = (kind: string) => ((existentes ?? []) as any[]).find((e) => e.kind === kind) as { status: string; scheduled_at: string } | undefined;
  const fallo = (error: any, que: string) => {
    if (error) throw new Error(`No se pudo programar ${que} de la llamada: ${error.message}`);
  };
  if (opts.pregunta) {
    // Dos minutos después: primero sale el cierre del bot y después el menú de días.
    const { error } = await (s.from("cita_tareas") as any)
      .upsert({ ...base, kind: "llamada_pregunta", scheduled_at: new Date(now.getTime() + 2 * 60000).toISOString(), ...(opts.confirmaElDia ? { status_reason: CONFIRMA_EL_DIA } : {}) }, { onConflict: "appointment_id,kind", ignoreDuplicates: true });
    fallo(error, "la pregunta del día");
  }
  const planes: [KindLlamada, Date | null][] = [
    ["recordatorio_dia_antes", instanteDiaAntes(inicio, now)],
    ["recordatorio_1h", instanteUnaHora(inicio, now)],
  ];
  for (const [kind, at] of planes) {
    const antes = previa(kind);
    // Una tarea tomada por la cola no se toca; una ya enviada o programada para el mismo momento, tampoco.
    if (antes?.status === "enviando") continue;
    if (at && antes && Date.parse(antes.scheduled_at) === at.getTime() && (antes.status === "enviada" || antes.status === "programada")) continue;
    if (at) {
      const { error } = await (s.from("cita_tareas") as any).upsert(
        {
          ...base,
          kind,
          scheduled_at: at.toISOString(),
          status: "programada",
          status_reason: null,
          claim_token: null,
          claimed_at: null,
          message_id: null,
          sent_at: null,
          updated_at: now.toISOString(),
        },
        { onConflict: "appointment_id,kind" }
      );
      fallo(error, kind);
    } else {
      await (s.from("cita_tareas") as any)
        .update({ status: "cancelada", status_reason: "El momento del recordatorio ya pasó", updated_at: now.toISOString() })
        .eq("appointment_id", cita.id)
        .eq("kind", kind)
        .eq("status", "programada");
    }
  }
}

/** Con el día elegido, la pregunta que quedó para una persona ya no hace falta: deja de figurar en Salud y en la agenda. */
export async function cerrarPreguntaDelDia(citaId: string, now = new Date()): Promise<void> {
  await anotar(
    (createAdminClient().from("cita_tareas") as any)
      .update({ status: "cancelada", status_reason: "El día ya quedó coordinado", updated_at: now.toISOString() })
      .eq("appointment_id", citaId)
      .eq("kind", "llamada_pregunta")
      .in("status", ["programada", "a_revisar"]),
    "cerrar la pregunta del día de la llamada"
  );
}

/** Cambia día y/o franja de una llamada (el que falte queda como estaba) y reprograma. */
export async function cambiarLlamada(input: {
  citaId: string;
  dia: DiaHabil | null;
  franja: Franja | null;
  actor: "ia" | "operador";
  motivo: string;
  now?: Date;
}): Promise<{ inicio: Date } | null> {
  const s = createAdminClient();
  const now = input.now ?? new Date();
  const { data: cita } = await (s.from("appointments") as any)
    .select("id, kind, status, starts_at, opportunity_id")
    .eq("id", input.citaId)
    .maybeSingle();
  if (!cita || cita.kind !== "llamada" || !ABIERTAS.includes(cita.status)) return null;
  const actual = new Date(cita.starts_at);
  const inicio = instanteLlamada(now, input.dia ?? diaDe(actual), input.franja ?? franjaDe(actual));
  const { error } = await (s.from("appointments") as any)
    .update({
      starts_at: inicio.toISOString(),
      ends_at: new Date(inicio.getTime() + LLAMADA_DURACION_MIN * 60000).toISOString(),
      status: "confirmada",
      llamada_estado: "confirmado",
    })
    .eq("id", cita.id);
  if (error) throw new Error(`No se pudo cambiar la llamada: ${error.message}`);
  await cerrarPreguntaDelDia(cita.id, now);
  await programarTareasLlamada(cita.id, { now });
  if (cita.opportunity_id) {
    await logOpportunityEvent({
      opportunityId: cita.opportunity_id,
      actor: input.actor,
      dimension: "cita",
      from: cuandoTexto(actual),
      to: cuandoTexto(inicio),
      reason: input.motivo,
      detail: { cita_id: cita.id },
    }).catch(() => undefined);
  }
  return { inicio };
}

/**
 * Mensaje entrante de alguien con una llamada abierta (el chat ya está en pausa
 * desde que quedó captado). Si dice un día, una franja o que no puede, se
 * atiende acá y devuelve true. Si no se entiende, devuelve false y lo ve una
 * persona en el chat, como hasta ahora.
 */
export async function atenderRespuestaLlamada(input: { conversationId: string; body: string; now?: Date }): Promise<boolean> {
  const s = createAdminClient();
  const now = input.now ?? new Date();
  const { data: cita } = await (s.from("appointments") as any)
    .select("id, area, starts_at, llamada_estado")
    .eq("conversation_id", input.conversationId)
    .eq("kind", "llamada")
    .in("status", ABIERTAS)
    .gt("starts_at", new Date(now.getTime() - 3600 * 1000).toISOString())
    .order("starts_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!cita) return false;
  // Solo respuestas cortas: un mensaje largo («el lunes me despidieron…») lo ve una persona.
  const texto = input.body.trim();
  if (texto.length > 40) return false;
  // «3» o «3 a la tarde» valen como respuesta al menú mientras el día está a confirmar.
  if (esRespuestaAlMenu(texto) && cita.llamada_estado !== "a_confirmar") return false;
  const p = interpretarPreferencia(texto, now);
  const area = cita.area as Area;
  try {
    if (p.dia || p.franja) {
      const r = await cambiarLlamada({ citaId: cita.id, dia: p.dia, franja: p.franja, actor: "ia", motivo: "La persona eligió el día del llamado por WhatsApp", now });
      if (!r) return false;
      await sendOutboundMessage({ conversationId: input.conversationId, senderType: "agente_ia", body: textoConfirmacion(area, r.inicio), origin: "recordatorio_cita" });
      return true;
    }
    // «Jueves a las 17hs»: ya eligió. Lo coordina una persona y el recordatorio del día viejo no sale.
    const conHora = !p.pideCambio && nombraDiaYHora(texto) && !repiteLaLlamada(texto, new Date(cita.starts_at));
    if (p.pideCambio || conHora) {
      exigir(
        await (s.from("appointments") as any).update({ llamada_estado: "a_confirmar" }).eq("id", cita.id),
        "marcar la llamada a confirmar al pedir cambio de día"
      );
      // No puede ese día: no salen los recordatorios del horario viejo hasta que elija otro.
      // 19/12: si no se pudieron cancelar, lanza y no se pide el día nuevo (lo ve una persona).
      exigir(
        await (s.from("cita_tareas") as any)
          .update({ status: "cancelada", status_reason: conHora ? "La persona pidió un día y una hora: lo coordina alguien del equipo" : "La persona pidió cambiar el día", updated_at: now.toISOString() })
          .eq("appointment_id", cita.id)
          .in("kind", ["recordatorio_dia_antes", "recordatorio_1h"])
          .eq("status", "programada"),
        "cancelar los recordatorios de la llamada al pedir cambio de día"
      );
      // Ya dijo qué día: preguntárselo de nuevo es no haberlo leído. Lo confirma una persona.
      if (p.nombraOtro || conHora) return false;
      await sendOutboundMessage({ conversationId: input.conversationId, senderType: "agente_ia", body: textoPedirDia(), origin: "recordatorio_cita" });
      return true;
    }
  } catch (err) {
    // Si no sale la respuesta (pausa, fuera de horario, detención), el cambio igual quedó:
    // devuelve false para que el mensaje vaya a una persona y lo confirme a mano.
    if (!(err instanceof AutomaticSendBlockedError)) console.error("[llamada] No se pudo responder:", err);
    return false;
  }
  return false;
}

/**
 * Frena la pregunta del día y los recordatorios de las llamadas abiertas de una persona (26/12: a un captado que pedía que
 * no le escribieran más le seguían saliendo). La llamada queda abierta: la confirma o la cancela alguien del equipo.
 * Busca por la persona: la llamada puede estar en el chat de la web y la respuesta llegar por WhatsApp.
 */
export async function frenarAvisosDeLlamada(contactId: string, motivo: string, now = new Date()): Promise<void> {
  const s = createAdminClient();
  const citas = exigir(
    await (s.from("appointments") as any).select("id").eq("contact_id", contactId).eq("kind", "llamada").in("status", ABIERTAS),
    "leer las llamadas abiertas"
  ) as { id: string }[] | null;
  if (!citas?.length) return;
  // La que se está enviando también: si no llega a salir, no se vuelve a programar (`cerrar`).
  exigir(
    await (s.from("cita_tareas") as any)
      .update({ status: "cancelada", status_reason: motivo, updated_at: now.toISOString() })
      .in("appointment_id", citas.map((c) => c.id))
      .in("kind", ["llamada_pregunta", "recordatorio_dia_antes", "recordatorio_1h"])
      .in("status", ["programada", "enviando"]),
    "frenar los avisos de la llamada"
  );
}

// ---------------------------------------------------------------------------
// Cola: ejecución de una tarea de llamada (la llama `ejecutarCitaTareasVencidas`)
// ---------------------------------------------------------------------------

export type Cerrar = (status: string, reason: string | null, extra?: Record<string, unknown>) => Promise<void>;

export async function ejecutarTareaLlamada(t: any, clock: () => Date, cerrarTarea: Cerrar): Promise<{ action: "enviada" | "cancelada" | "a_revisar" | "reprogramada"; detail: string }> {
  const s = createAdminClient();
  const confirmaElDia = t.kind === "llamada_pregunta" && String(t.status_reason ?? "").startsWith(CONFIRMA_EL_DIA);
  // Si se corre a otro horario, la marca sigue: cuando salga, sigue siendo la confirmación y no la pregunta.
  const cerrar: Cerrar = (status, reason, extra) => cerrarTarea(status, confirmaElDia && status === "programada" ? `${CONFIRMA_EL_DIA}. ${reason ?? ""}`.trim() : reason, extra);
  // 25/12: una lectura que falló no es «no hay»: el mensaje queda programado y se intenta en el próximo latido.
  const reintentar = async (que: string) => {
    console.error(`[citas] Tarea ${t.id}: no se pudo leer ${que}; se reintenta`);
    await cerrar("programada", `No se pudo leer ${que}: se reintenta`, { claim_token: null });
    return { action: "reprogramada" as const, detail: "sin_leer" };
  };
  const { data: cita, error: errorCita } = await (s.from("appointments") as any).select("*").eq("id", t.appointment_id).maybeSingle();
  if (errorCita) return reintentar("la llamada");
  if (!cita || cita.kind !== "llamada" || !ABIERTAS.includes(cita.status)) {
    await cerrar("cancelada", "La llamada ya no está abierta");
    return { action: "cancelada", detail: "sin_llamada" };
  }
  const inicio = new Date(cita.starts_at);
  const ahora = clock();
  if (t.kind === "recordatorio_1h" && ahora >= inicio) {
    await cerrar("cancelada", "La llamada ya pasó");
    return { action: "cancelada", detail: "paso" };
  }
  if (t.kind === "recordatorio_dia_antes" && ahora.getTime() >= inicio.getTime() - 3600 * 1000) {
    await cerrar("cancelada", "Ya es la hora del recordatorio de una hora");
    return { action: "cancelada", detail: "tarde" };
  }
  if (confirmaElDia && (cita.llamada_estado !== "confirmado" || ahora >= inicio)) {
    await cerrar("cancelada", ahora >= inicio ? "La llamada ya pasó" : "La persona cambió el día");
    return { action: "cancelada", detail: "sin_dia_que_confirmar" };
  }
  if (t.kind === "llamada_pregunta" && !confirmaElDia && cita.llamada_estado === "confirmado") {
    await cerrar("cancelada", "El día ya está confirmado");
    return { action: "cancelada", detail: "confirmado" };
  }
  // 25/12: si ya no está captado (por ejemplo, se cerró como perdido), nadie lo va a llamar.
  if (cita.opportunity_id) {
    const { data: opp, error: errorOpp } = await s.from("opportunities").select("capture_state").eq("id", cita.opportunity_id).maybeSingle();
    if (errorOpp) return reintentar("el estado de la persona");
    if (opp?.capture_state !== "captado") {
      await cerrar("cancelada", "La persona ya no está captada");
      return { action: "cancelada", detail: "no_captado" };
    }
  }
  const { data: conv, error: errorConv } = await (s.from("conversations") as any)
    .select("id, area, contact_id, line_id, contacts(full_name, phone), channels(type), profile_lines(credential_key, active)")
    .eq("id", t.conversation_id ?? cita.conversation_id)
    .maybeSingle();
  if (errorConv) return reintentar("la conversación");
  if (!conv) {
    await cerrar("cancelada", "Sin conversación");
    return { action: "cancelada", detail: "sin_conversacion" };
  }
  const bloqueo = await contactBlockReason(conv.contact_id);
  if (sinVerificar(bloqueo)) return reintentar("si el contacto está detenido");
  if (bloqueo) {
    await cerrar("cancelada", "Contacto detenido");
    return { action: "cancelada", detail: "detenido" };
  }
  if (confirmaElDia) {
    // Entre que aceptó y ahora escribió otra cosa («mejor dejalo»): lo ve una persona, no se le confirma encima.
    const { data: despues, error: errorDespues } = await s.from("messages").select("body").eq("conversation_id", conv.id).eq("direction", "entrante").gt("created_at", cita.created_at).limit(20);
    if (errorDespues) return reintentar("lo que escribió después");
    if ((despues ?? []).some((m) => !soloAcusaRecibo(m.body))) {
      await cerrar("cancelada", "Escribió después de aceptar: lo confirma una persona");
      return { action: "cancelada", detail: "escribio_despues" };
    }
  }
  const { calendar } = await loadContactCalendar(ahora);
  if (!isContactAllowed(ahora, calendar)) {
    const proxima = nextAllowedInstant(ahora, calendar);
    const limite = t.kind === "recordatorio_dia_antes" ? inicio.getTime() - 3600 * 1000 : inicio.getTime();
    if (!proxima || proxima.getTime() >= limite) {
      await cerrar("cancelada", "Fuera de la franja de envíos y no llega antes de la llamada");
      return { action: "cancelada", detail: "fuera_de_horario" };
    }
    await cerrar("programada", "Fuera de la franja: pasa a la próxima franja válida", { claim_token: null, scheduled_at: proxima.toISOString() });
    return { action: "reprogramada", detail: "fuera_de_horario" };
  }

  const area = cita.area as Area;
  const nombre = area === "marketing" ? null : primerNombre(conv.contacts?.full_name);
  const body =
    confirmaElDia
      ? textoConfirmacion(area, inicio)
      : t.kind === "llamada_pregunta"
      ? textoPreguntaDia(area, nombre)
      : t.kind === "recordatorio_dia_antes"
        ? textoRecordatorioDiaAntes(area, nombre, inicio)
        : textoRecordatorioUnaHora(area, nombre);

  const { data: ultimo, error: errorUltimo } = await s
    .from("messages")
    .select("created_at")
    .eq("conversation_id", conv.id)
    .eq("direction", "entrante")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (errorUltimo) return reintentar("los mensajes de la persona");
  const ventana = channelWindow(ultimo?.created_at ? new Date(ultimo.created_at) : null, ahora).open;
  let salida: Awaited<ReturnType<typeof salidaDeConversacion>>;
  try {
    salida = await salidaDeConversacion(conv.id);
  } catch (err) {
    if (!esFallaDeBase(err)) throw err;
    return reintentar("la línea del chat");
  }

  try {
    if (ventana || salida.proveedor === "wasender") {
      const sent = await sendOutboundMessage({ conversationId: conv.id, senderType: "agente_ia", body, origin: "recordatorio_cita", clock });
      await cerrar("enviada", null, { message_id: sent.messageId, sent_at: sent.sentAt });
      return { action: "enviada", detail: t.kind };
    }
    // Meta con la ventana cerrada: solo una plantilla aprobada.
    if (t.kind === "llamada_pregunta") {
      await cerrar("a_revisar", "Ventana del canal cerrada: la pregunta del día la tiene que mandar una persona");
      return { action: "a_revisar", detail: "ventana_cerrada" };
    }
    if (conv.channels?.type !== "whatsapp") {
      await cerrar("a_revisar", "Ventana cerrada en un canal que no es WhatsApp: lo tiene que mandar una persona");
      return { action: "a_revisar", detail: "canal" };
    }
    if ((await getAutomationPause()).outboundPaused) {
      await cerrar("programada", "Pausa general de envíos", { claim_token: null });
      return { action: "reprogramada", detail: "pausa_general" };
    }
    const nombrePlantilla = PLANTILLA_RECORDATORIO[t.kind as "recordatorio_dia_antes" | "recordatorio_1h"];
    const { data: tpl, error: errorTpl } = await (s.from("whatsapp_templates") as any)
      .select("name, language")
      .eq("name", nombrePlantilla)
      .eq("status", "APPROVED")
      .is("missing_since", null)
      .limit(1)
      .maybeSingle();
    if (errorTpl) return reintentar("las plantillas");
    if (!tpl) {
      await cerrar("a_revisar", `Ventana cerrada y la plantilla «${nombrePlantilla}» todavía no está aprobada en Meta`);
      return { action: "a_revisar", detail: "sin_plantilla" };
    }
    const phone = conv.contacts?.phone;
    if (!phone) {
      await cerrar("a_revisar", "El contacto no tiene teléfono");
      return { action: "a_revisar", detail: "sin_telefono" };
    }
    const params = t.kind === "recordatorio_dia_antes" ? [cuandoTexto(inicio), quienLlama(area)] : [quienLlama(area)];
    // 25/12, orden del dueño: con la línea del chat apagada sale por la nueva activa o no sale.
    let destino: Awaited<ReturnType<typeof claveDeEnvio>>;
    try {
      destino = await claveDeEnvio(conv, s, { conexionDeSiempre: true });
      if (destino.ok) await destino.pasar();
    } catch (err) {
      if (!esFallaDeBase(err)) throw err;
      return reintentar("la línea del chat");
    }
    if (!destino.ok) {
      await cerrar("a_revisar", destino.motivo);
      return { action: "a_revisar", detail: "sin_linea" };
    }
    const r: any = await sendWhatsAppTemplate(area, phone, tpl.name, tpl.language, params, { credentialKey: destino.clave });
    const sentAt = new Date().toISOString();
    const { data: saved } = await insertMessageRow(
      s,
      {
        conversation_id: conv.id,
        sender_type: "agente_ia",
        direction: "saliente",
        body: `[Plantilla ${tpl.name}] ${body}`,
        external_message_id: r?.messages?.[0]?.id ?? null,
        delivery_status: "enviado",
        delivery_status_at: sentAt,
        origin: "recordatorio_cita",
      },
      { select: "id" }
    );
    await s.from("conversations").update({ last_message_at: sentAt }).eq("id", conv.id);
    await cerrar("enviada", null, { message_id: saved?.id ?? null, sent_at: sentAt });
    return { action: "enviada", detail: `${t.kind} (plantilla)` };
  } catch (err) {
    if (err instanceof AutomaticSendBlockedError && err.reason === "linea_no_disponible") {
      const despues = new Date(ahora.getTime() + ESPERA_SIN_LINEA_MS).toISOString();
      await cerrar("programada", err.message, { claim_token: null, scheduled_at: despues });
      return { action: "reprogramada", detail: "sin_linea" };
    }
    if (bloqueoReintentable(err)) return reintentar("si correspondía enviar");
    if (err instanceof AutomaticSendBlockedError) {
      await cerrar("cancelada", err.reason);
      return { action: "cancelada", detail: err.reason };
    }
    // Resultado incierto: a revisar, sin reenvío automático.
    await cerrar("a_revisar", `Envío incierto: ${String((err as Error)?.message ?? err).slice(0, 300)}`);
    return { action: "a_revisar", detail: "incierto" };
  }
}
