import { createAdminClient } from "@/lib/supabase/admin";
import { DEVUELTO_AL_ASISTENTE } from "@/lib/atencion/chat";
import { ATENCION_DE_UNA_PERSONA, loTieneUnaPersona } from "@/lib/atencion/espera-persona";
import { anotar, exigir } from "@/lib/base/resultado";

/**
 * Oportunidad de captación (bloque 1.3): separada del contacto, con
 * dimensiones que coexisten y no se comprimen en una etiqueta única.
 * Todo cambio deja un evento en `opportunity_events` con su autor.
 */
export type Actor = "ia" | "operador" | "sistema";

export const CONTACT_STATE_LABEL: Record<string, string> = {
  sin_contactar: "Sin contactar",
  contactado_sin_respuesta: "Contactado sin respuesta",
  respondio: "Respondió",
  error_contacto: "Error de contacto",
};
export const CAPTURE_STATE_LABEL: Record<string, string> = {
  nuevo: "Nuevo",
  en_conversacion: "En conversación",
  en_seguimiento: "Con seguimiento enviado",
  captado: "Captado",
  perdido: "Perdido",
};
export const FOLLOWUP_STATE_LABEL: Record<string, string> = {
  ninguno: "Sin seguimiento",
  activo: "Seguimiento activo",
  completado: "Seguimiento completado",
  caido: "Seguimiento caído",
};
export const ATTENTION_STATE_LABEL: Record<string, string> = {
  ia: "Gestionado por IA",
  requiere_humano: "Requiere intervención humana",
  humano_en_curso: "Atención humana en curso",
};
export const DERIVATION_STATE_LABEL: Record<string, string> = {
  no_derivado: "No derivado",
  derivado: "Derivado",
};

export type Dimension =
  | "contacto"
  | "captacion"
  | "seguimiento"
  | "atencion"
  | "derivacion"
  | "ficha"
  | "detencion"
  | "revision"
  | "resultado_posterior"
  | "cita";

/** Deja un evento en el historial. No lanza: devuelve si se guardó, para quien no pueda seguir sin él (25/12). */
export async function logOpportunityEvent(input: {
  opportunityId: string;
  actor: Actor;
  dimension: Dimension;
  from?: string | null;
  to?: string | null;
  reason?: string | null;
  detail?: Record<string, unknown>;
}): Promise<boolean> {
  const supabase = createAdminClient();
  const { error } = await supabase.from("opportunity_events").insert({
    opportunity_id: input.opportunityId,
    actor: input.actor,
    dimension: input.dimension,
    from_value: input.from ?? null,
    to_value: input.to ?? null,
    reason: input.reason ?? null,
    detail: input.detail ?? {},
  });
  if (error) console.error("[oportunidad] No se pudo registrar el evento:", error.message);
  return !error;
}

/** Canales donde a la persona se le puede contestar. El formulario web solo recibe. */
export const CANALES_DE_MENSAJERIA = ["whatsapp", "instagram", "facebook"] as const;

export const esDeMensajeria = (tipo: string | null | undefined): boolean => (CANALES_DE_MENSAJERIA as readonly string[]).includes(tipo ?? "");

/**
 * La oportunidad sigue a la persona (25/12): quien dejó el formulario web, o escribió por Instagram, y después escribe
 * por WhatsApp abre otro chat, y los grupos, la ficha y «Te escribieron» miran el de la oportunidad. Pasa a un chat de
 * mensajería de la misma persona si ahí escribió después de lo último que se le conocía. Nunca porque le escribimos
 * nosotros ni porque alguien tocó una cita: en un chat con mensajes más viejos, lo que dejó en el formulario no está y
 * nadie vería que espera (26/12).
 * El mensaje ya está guardado, y la base no lo anotó porque la oportunidad apuntaba al otro chat: las fechas y la
 * última palabra se toman del chat nuevo, en la misma escritura. Devuelve lo que cambió; si algo falla queda como
 * estaba (la bandeja igual mira el otro chat, ver `cifras/formulario-web`).
 * 26/12: si espera a una persona, antes de pasar se apaga el asistente del chat nuevo. `asistenteApagado` vale también si
 * esa pausa no se pudo guardar: a este mensaje el asistente no le contesta, y con el próximo se vuelve a intentar.
 */
async function seguirALaPersona(
  opp: { id: string; contact_id: string; conversation_id: string; last_inbound_at?: string | null; followup_state?: string | null; attention_state?: string | null },
  chatId: string
): Promise<{ cambios: Record<string, unknown>; asistenteApagado: boolean }> {
  const supabase = createAdminClient();
  let asistenteApagado = false;
  try {
    const chats = (exigir(
      await supabase.from("conversations").select("id, ai_enabled, human_takeover_at, channels(type)").eq("contact_id", opp.contact_id).in("id", [opp.conversation_id, chatId]),
      "leer los chats de la oportunidad"
    ) ?? []) as unknown as { id: string; ai_enabled: boolean; human_takeover_at: string | null; channels: { type: string } | null }[];
    const tipo = (id: string) => chats.find((c) => c.id === id)?.channels?.type;
    if (!tipo(opp.conversation_id) || !esDeMensajeria(tipo(chatId))) return { cambios: {}, asistenteApagado };

    const ultimo = async (direction: "entrante" | "saliente") =>
      (exigir(
        await supabase.from("messages").select("created_at").eq("conversation_id", chatId).eq("direction", direction).is("duplicate_of", null).order("created_at", { ascending: false }).limit(1).maybeSingle(),
        "leer el último mensaje del chat"
      ) as { created_at: string } | null)?.created_at ?? null;
    const [entro, salio] = await Promise.all([ultimo("entrante"), ultimo("saliente")]);
    if (!entro || (opp.last_inbound_at && Date.parse(entro) <= Date.parse(opp.last_inbound_at))) return { cambios: {}, asistenteApagado };

    // Con el asistente encendido en el chat anterior no hay a quién esperar: se lo devolvieron.
    const anterior = chats.find((c) => c.id === opp.conversation_id)!;
    if (ATENCION_DE_UNA_PERSONA.includes(opp.attention_state ?? "") && !anterior.ai_enabled) {
      asistenteApagado = true;
      await apagarAsistente(chatId, anterior);
    }

    const hablaLaPersona = !salio || Date.parse(salio) <= Date.parse(entro);
    const cambios = {
      conversation_id: chatId,
      last_inbound_at: entro,
      last_outbound_at: salio,
      ultima_palabra: hablaLaPersona ? "persona" : "nosotros",
      // Como hace la base con cada mensaje entrante: quien había caído y vuelve a escribir, vuelve a la conversación.
      ...(hablaLaPersona && ["caido", "completado"].includes(opp.followup_state ?? "") ? { followup_state: "ninguno", followup_reason: null } : {}),
      followup_next_at: null,
      updated_at: new Date().toISOString(),
    };
    const movidas = exigir(
      await (supabase.from("opportunities") as any).update(cambios).eq("id", opp.id).eq("conversation_id", opp.conversation_id).select("id"),
      "pasar la oportunidad al chat donde escribió"
    ) as { id: string }[] | null;
    if (!movidas?.length) return { cambios: {}, asistenteApagado };
    await cancelarSeguimientoDelChat(opp.id, opp.conversation_id);
    return { cambios, asistenteApagado };
  } catch (err) {
    console.error(`[oportunidad] ${opp.id}: quedó en el chat anterior:`, (err as Error)?.message ?? err);
    return { cambios: {}, asistenteApagado };
  }
}

/** Como estaba el chat que quedó atrás: si lo había tomado alguien, con la hora de la toma; si era una pausa, sin hora. */
async function apagarAsistente(chatId: string, anterior: { ai_enabled: boolean; human_takeover_at: string | null }): Promise<void> {
  exigir(
    await (createAdminClient().from("conversations") as any)
      .update({
        ...DEVUELTO_AL_ASISTENTE,
        ai_enabled: false,
        status: "requiere_atencion_humana",
        ai_ack_token: null,
        ai_ack_expires_at: null,
        human_takeover_at: loTieneUnaPersona(anterior) ? anterior.human_takeover_at : null,
      })
      .eq("id", chatId)
      .eq("ai_enabled", true),
    "apagar el asistente del chat nuevo"
  );
}

/**
 * El seguimiento programado en el chat que quedó atrás no sale: la persona ya sigue por otro. Si falla queda en el
 * registro; igual no se envía, porque la compuerta de la base exige que la tarea y la oportunidad sean del mismo chat.
 */
async function cancelarSeguimientoDelChat(opportunityId: string, chatId: string): Promise<void> {
  const ahora = new Date().toISOString();
  const motivo = "La persona siguió por otro chat: este seguimiento no sale.";
  const { data, error } = await (createAdminClient().from("followup_tasks") as any)
    .update({ status: "cancelada", status_reason: motivo, resolved_at: ahora, resolved_by: "sistema", updated_at: ahora })
    .eq("opportunity_id", opportunityId)
    .eq("conversation_id", chatId)
    .in("status", ["programada", "pendiente", "conflicto"])
    .select("id");
  if (error) console.error(`[oportunidad] ${opportunityId}: no se pudo cancelar el seguimiento del chat anterior:`, error.message);
  else if (data?.length) await logOpportunityEvent({ opportunityId, actor: "sistema", dimension: "seguimiento", to: "cancelado", reason: motivo });
}

/** La última vez que alguna de estas oportunidades quedó como «Perdido». `null`: no hay registro. Lanza si no se pudo leer. */
export async function cuandoSePerdio(opportunityIds: string[]): Promise<string | null> {
  if (!opportunityIds.length) return null;
  const evento = exigir(
    await createAdminClient()
      .from("opportunity_events")
      .select("at")
      .in("opportunity_id", opportunityIds)
      .eq("dimension", "captacion")
      .eq("to_value", "perdido")
      .order("at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    "ver cuándo se perdió"
  );
  return evento?.at ?? null;
}

/**
 * Oportunidad vigente del contacto (la más reciente). La crea si no existe. `asistenteApagado`: pasó a este chat esperando
 * a una persona; quien ya tenía leído el chat no tiene que hacerlo contestar.
 */
export async function ensureOpportunity(input: {
  contactId: string;
  conversationId?: string | null;
  campaignId?: string | null;
  actor?: Actor;
}): Promise<{ id: string; created: boolean; row: any; asistenteApagado: boolean }> {
  const supabase = createAdminClient();
  let asistenteApagado = false;
  // 19/12: si la lectura falla, lanza; antes se tomaba como «no hay» y se creaba una oportunidad duplicada.
  const existing = exigir(
    await supabase
      .from("opportunities")
      .select("*")
      .eq("contact_id", input.contactId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    "leer la oportunidad del contacto"
  );

  if (existing) {
    if (!existing.conversation_id && input.conversationId) {
      await supabase
        .from("opportunities")
        .update({ conversation_id: input.conversationId, updated_at: new Date().toISOString() })
        .eq("id", existing.id);
      existing.conversation_id = input.conversationId;
    } else if (input.conversationId && existing.conversation_id !== input.conversationId) {
      const paso = await seguirALaPersona(existing, input.conversationId);
      Object.assign(existing, paso.cambios);
      asistenteApagado = paso.asistenteApagado;
    }
    return { id: existing.id, created: false, row: existing, asistenteApagado };
  }

  const { data: contact, error } = await supabase
    .from("contacts")
    .select("id, rubro_id, area, source, imported_base_id")
    .eq("id", input.contactId)
    .single();
  if (error || !contact) throw new Error(`Contacto ${input.contactId} no encontrado`);

  const { data: created, error: insErr } = await supabase
    .from("opportunities")
    .insert({
      rubro_id: contact.rubro_id,
      area: contact.area,
      contact_id: contact.id,
      conversation_id: input.conversationId ?? null,
      origin_source: contact.source,
      imported_base_id: contact.imported_base_id,
      campaign_id: input.campaignId ?? null,
    })
    .select("*")
    .single();
  if (insErr || !created) throw new Error(`No se pudo crear la oportunidad: ${insErr?.message}`);
  await logOpportunityEvent({
    opportunityId: created.id,
    actor: input.actor ?? "sistema",
    dimension: "captacion",
    to: "nuevo",
    reason: "Oportunidad creada",
  });
  return { id: created.id, created: true, row: created, asistenteApagado };
}

/** Cambia un campo de estado y deja el evento (solo si cambió). */
/**
 * Qué más cambia cuando una oportunidad pasa a perdida (13/11). Pura.
 * Invariante: perdido ⇒ no espera a una persona ni queda «a revisar».
 */
export function alPerderse(
  field: string,
  value: string | null,
  actual: { attention_state?: string | null; posible_captacion?: boolean | null } | null
): { oportunidad: Record<string, unknown>; atencionAntes: string | null } {
  if (field !== "capture_state" || value !== "perdido" || !actual) return { oportunidad: {}, atencionAntes: null };
  const oportunidad: Record<string, unknown> = {};
  const pedia = actual.attention_state && actual.attention_state !== "ia" ? actual.attention_state : null;
  if (pedia) oportunidad.attention_state = "ia";
  if (actual.posible_captacion) oportunidad.posible_captacion = false;
  return { oportunidad, atencionAntes: pedia };
}

/**
 * 22/11 (pendiente 6): al pasar a perdido o captado el seguimiento se cierra: las tareas programadas,
 * pendientes o en conflicto se cancelan y el estado de seguimiento deja de figurar «activo». Pura.
 */
export function alCerrarseOportunidad(
  field: string,
  value: string | null,
  actual: { followup_state?: string | null } | null
): { oportunidad: Record<string, unknown>; cancelarTareas: boolean } {
  if (field !== "capture_state" || (value !== "perdido" && value !== "captado")) return { oportunidad: {}, cancelarTareas: false };
  const oportunidad: Record<string, unknown> = {};
  if (actual?.followup_state === "activo") {
    oportunidad.followup_state = "completado";
    oportunidad.followup_next_at = null;
    oportunidad.followup_reason = value === "captado" ? "Se cerró el seguimiento: la persona quedó captada." : "Se cerró el seguimiento: la oportunidad se perdió.";
  }
  return { oportunidad, cancelarTareas: true };
}

/**
 * Cierra la llamada abierta de una oportunidad y sus mensajes programados (25/12). Se usa al perderse y antes de volver
 * a captar a alguien (la base admite una sola llamada abierta por oportunidad); con `citaId`, solo esa. Devuelve si
 * la llamada quedó cerrada; si no, queda en el registro (la cola igual comprueba que siga captada antes de mandar).
 */
export async function cancelarLlamadaAbierta(opportunityId: string, actor: Actor, motivo: string, citaId?: string): Promise<boolean> {
  const supabase = createAdminClient();
  let abiertas = (supabase.from("appointments") as any)
    .update({ status: "cancelada" })
    .eq("opportunity_id", opportunityId)
    .eq("kind", "llamada")
    .in("status", ["pendiente", "confirmada"]);
  if (citaId) abiertas = abiertas.eq("id", citaId);
  const { data, error } = await abiertas.select("id");
  if (error) {
    console.error("[oportunidad] No se pudo cancelar la llamada abierta:", error.message);
    return false;
  }
  for (const cita of (data ?? []) as { id: string }[]) {
    await anotar(
      (supabase.from("cita_tareas") as any)
        .update({ status: "cancelada", status_reason: motivo, updated_at: new Date().toISOString() })
        .eq("appointment_id", cita.id)
        .in("kind", ["llamada_pregunta", "recordatorio_dia_antes", "recordatorio_1h"])
        .eq("status", "programada"),
      "cancelar los mensajes de la llamada"
    );
    await logOpportunityEvent({ opportunityId, actor, dimension: "cita", to: "llamada_cancelada", reason: motivo, detail: { cita_id: cita.id } });
  }
  return true;
}

export async function setOpportunityState(input: {
  opportunityId: string;
  dimension: Dimension;
  field: string;
  value: string | null;
  actor: Actor;
  reason?: string | null;
  extra?: Record<string, unknown>;
  detail?: Record<string, unknown>;
}): Promise<boolean> {
  const supabase = createAdminClient();
  const { data: current } = await supabase
    .from("opportunities")
    .select("*")
    .eq("id", input.opportunityId)
    .single();
  const before = (current as any)?.[input.field] ?? null;
  if (before === input.value && !input.extra) return false;

  // 13/11: quien se pierde deja de pedir una persona (antes quedaba marcado y
  // aparecía como trabajo pendiente) y de estar «a revisar».
  const alPerder = alPerderse(input.field, input.value, current as any);
  const alCerrar = alCerrarseOportunidad(input.field, input.value, current as any);

  const { error } = await supabase
    .from("opportunities")
    .update({ [input.field]: input.value, ...alPerder.oportunidad, ...alCerrar.oportunidad, ...(input.extra ?? {}), updated_at: new Date().toISOString() })
    .eq("id", input.opportunityId);
  if (error) throw new Error(`No se pudo actualizar la oportunidad: ${error.message}`);
  if (alCerrar.cancelarTareas && before !== input.value) {
    await supabase
      .from("followup_tasks")
      .update({ status: "cancelada", status_reason: input.value === "captado" ? "Quedó captado: se cerró el seguimiento." : "Se perdió la oportunidad: se cerró el seguimiento." })
      .eq("opportunity_id", input.opportunityId)
      .in("status", ["programada", "pendiente", "conflicto"]);
  }
  // 25/12: a quien se cerró como perdido no lo va a llamar nadie: la llamada y sus recordatorios también se cierran.
  if (input.field === "capture_state" && input.value === "perdido" && before !== input.value) {
    await cancelarLlamadaAbierta(input.opportunityId, input.actor, "Se cerró como perdido: no hay llamado");
  }
  if (alPerder.atencionAntes) {
    await logOpportunityEvent({ opportunityId: input.opportunityId, actor: input.actor, dimension: "atencion", from: alPerder.atencionAntes, to: "ia", reason: "Se cerró como perdido: ya no espera a una persona" });
    const convId = (current as any)?.conversation_id as string | null;
    if (convId) {
      // El chat vuelve al bot: si la persona escribe otra vez, alguien le contesta (regla del 24/10).
      await supabase.from("conversations").update({ status: "cerrado_perdido" }).eq("id", convId).eq("status", "requiere_atencion_humana");
      await supabase.from("conversations").update({ ai_enabled: true }).eq("id", convId).eq("ai_enabled", false);
    }
  }

  if (before !== input.value) {
    await logOpportunityEvent({
      opportunityId: input.opportunityId,
      actor: input.actor,
      dimension: input.dimension,
      from: before,
      to: input.value,
      reason: input.reason ?? null,
      detail: input.detail,
    });
  }
  return true;
}
