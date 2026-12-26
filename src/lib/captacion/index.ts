/**
 * Etapa 2 · Bloque 1 — Operaciones de captación, resultado posterior y
 * atención humana sobre la base. Las decisiones viven en `./reglas.ts`
 * (puras, con pruebas); acá solo se aplican.
 *
 *  - registrarCaptacion: evento único con evidencia (capture_register, atómico
 *    e idempotente), advertencias por datos faltantes, zona en tres valores,
 *    cancelación de contactos pendientes del mismo cierre y avisos internos
 *    pendientes por destinatario. Solo preguntar precio no capta: va a una
 *    persona.
 *  - registrarResultadoPosterior: otra dimensión; nunca toca la captación ni
 *    la derivación, y nunca inicia una secuencia automática.
 *  - solicitarAtencion: clasificación 12.2. Pausa el chat de forma atómica
 *    cuando corresponde, registra la detención con su motivo (archivo
 *    secundario, no es trabajo pendiente) y deja la atención principal solo
 *    para lo que necesita a una persona.
 */

import { createAdminClient } from "@/lib/supabase/admin";
import { exigir } from "@/lib/base/resultado";
import { crearLlamadaDeCaptado } from "@/lib/citas/llamada";
import { createDetention, type DetentionMotive } from "@/lib/detention";
import { cancelarLlamadaAbierta, ensureOpportunity, logOpportunityEvent, setOpportunityState, type Actor } from "@/lib/opportunities";
import { interesBloqueadoPorCierre } from "@/lib/hoy/descartes";
import { AREA_TO_RUBRO_ID, RUBRO_IDS } from "@/lib/rubros";
import {
  clasificarAtencion,
  evaluarCaptacion,
  normalizarZona,
  validarResultadoPosterior,
  type EvaluacionCaptacion,
  type MotivoAtencion,
  type RubroSlug,
  type TratamientoAtencion,
  type Zona,
} from "@/lib/captacion/reglas";
import { eventoVigente, faltaFuncionRpc } from "@/lib/captacion/lista-reglas";

export class CaptacionError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
    this.name = "CaptacionError";
  }
}

const RUBRO_SLUG_BY_ID: Record<string, RubroSlug> = Object.fromEntries(
  (Object.entries(RUBRO_IDS) as [RubroSlug, string][]).map(([slug, id]) => [id, slug])
) as Record<string, RubroSlug>;

/** Rubro de una oportunidad (por su rubro o, si falta, por el área). */
export function rubroSlugDe(opp: { rubro_id?: string | null; area?: string | null }): RubroSlug {
  if (opp.rubro_id && RUBRO_SLUG_BY_ID[opp.rubro_id]) return RUBRO_SLUG_BY_ID[opp.rubro_id];
  const byArea = opp.area ? AREA_TO_RUBRO_ID[opp.area] : undefined;
  if (byArea && RUBRO_SLUG_BY_ID[byArea]) return RUBRO_SLUG_BY_ID[byArea];
  // Nunca se supone un rubro: sin rubro reconocible no se evalúa la captación.
  throw new CaptacionError("La oportunidad no tiene un perfil reconocible.", 409);
}

export interface ResultadoCaptacion {
  captado: boolean;
  /** true solo la primera vez: repetir el cierre no crea otro evento ni otro aviso. */
  nuevo: boolean;
  eventId: string | null;
  evaluacion: EvaluacionCaptacion;
  /** Si no capta por consultar solo el precio, la atención humana que se pidió. */
  atencion?: TratamientoAtencion & { motivo: MotivoAtencion };
}

export async function registrarCaptacion(input: {
  opportunityId: string;
  actor: Actor;
  aceptacion: boolean;
  evidencia: string;
  /** 22/11: id del mensaje real de la persona que respalda la captación (se guarda en el evento). */
  evidenciaMensajeId?: string | null;
  datos?: Record<string, unknown>;
  zona?: unknown;
  soloPrecio?: boolean;
  /**
   * A6 (06/12): prueba de la captación. `cita_textual` = frase validada del mensaje de la persona
   * (`validarPruebaDeCaptacion`); `operador` = lo anotó una persona del equipo. Se guarda en el evento.
   */
  prueba?: { cita: string | null; basis: "cita_textual" | "operador" };
}): Promise<ResultadoCaptacion> {
  const supabase = createAdminClient();
  // 25/12: el estado, su evento y su llamada se leen juntos, para no tomar por vieja a una captación simultánea.
  const opp = exigir(
    await (supabase.from("opportunities") as any)
      .select("id, rubro_id, area, contact_id, conversation_id, capture_state, location_zone, derivation_state, derived_at, derivation_recipient, post_derivation_state, post_derivation_at, post_derivation_reason, post_derivation_note, capture_events(*), appointments(id, kind, status)")
      .eq("id", input.opportunityId)
      .maybeSingle(),
    "leer la oportunidad a captar"
  ) as any;
  if (!opp) throw new CaptacionError("Oportunidad no encontrada", 404);

  let datos = input.datos;
  if (!datos) {
    const { data: contact } = await supabase.from("contacts").select("qualification_data").eq("id", opp.contact_id).maybeSingle();
    datos = (contact?.qualification_data as Record<string, unknown>) ?? {};
  }
  const zona = input.zona === undefined ? opp.location_zone : input.zona;
  const evaluacion = evaluarCaptacion({
    rubro: rubroSlugDe(opp),
    aceptacion: input.aceptacion,
    evidencia: input.evidencia,
    datos,
    zona,
    soloPrecio: input.soloPrecio,
  });

  if (!evaluacion.captar) {
    if (evaluacion.motivo === "solo_precio") {
      const atencion = await solicitarAtencion({
        opportunityId: opp.id,
        motivo: "precio_fuera_alcance",
        actor: input.actor,
        nota: input.evidencia || "Consultó solo el precio",
      });
      return { captado: false, nuevo: false, eventId: null, evaluacion, atencion };
    }
    return { captado: false, nuevo: false, eventId: null, evaluacion };
  }

  // 25/12: al cerrarse como perdida, su captación anterior queda vigente y la base no registra otra. Si no está captada,
  // ese evento es viejo: se revoca (queda en el historial) y se cierra la llamada vieja. Vale para los casos ya guardados.
  const eventoViejo = opp.capture_state === "captado" ? null : eventoVigente(opp.capture_events);
  if (eventoViejo) {
    // Primero la llamada que quedó abierta (la base admite una sola) y después el evento: siempre por su id.
    for (const c of (opp.appointments ?? []) as { id: string; kind: string | null; status: string | null }[]) {
      if (c.kind === "llamada" && (c.status === "pendiente" || c.status === "confirmada")) {
        // Si no se cerró, no se sigue: quedaría captado con la llamada vieja y sin una nueva.
        const cerrada = await cancelarLlamadaAbierta(opp.id, input.actor, "Vuelve a captarse: se agenda una llamada nueva", c.id);
        if (!cerrada) throw new CaptacionError("No se pudo registrar la captación: la llamada anterior sigue abierta. Probá de nuevo.", 500);
      }
    }
    // La fecha cuenta desde ahora, no desde la primera vez.
    exigir(await (supabase.from("opportunities") as any).update({ captured_at: null }).eq("id", opp.id).neq("capture_state", "captado"), "captar de nuevo: limpiar la fecha anterior");
    const { error: errViejo } = await (supabase.from("capture_events") as any)
      .update({ revoked_at: new Date().toISOString(), revoked_by: input.actor, revoked_reason: "Se había cerrado sin concretar y vuelve a captarse" })
      .eq("id", eventoViejo.id)
      .is("revoked_at", null);
    if (errViejo) throw new CaptacionError(`No se pudo registrar la captación: ${errViejo.message}`, 500);
  }

  // 25/12: si ya se había derivado, vuelve a «No derivado» (como «Deshacer la derivación») para que aparezca entre los que
  // hay que derivar. A quién, cuándo y con qué resultado queda en el historial; ese resultado no es el de la nueva.
  if (opp.capture_state !== "captado" && opp.derivation_state === "derivado") {
    await setOpportunityState({
      opportunityId: opp.id,
      dimension: "derivacion",
      field: "derivation_state",
      value: "no_derivado",
      actor: input.actor,
      reason: "Vuelve a captarse: hay que derivarlo de nuevo",
      extra: { post_derivation_state: null, post_derivation_at: null, post_derivation_source: null, post_derivation_reason: null, post_derivation_note: null, post_derivation_contact_expected_at: null },
      detail: { destinatario: opp.derivation_recipient, derivado_at: opp.derived_at, resultado: opp.post_derivation_state, resultado_at: opp.post_derivation_at, motivo: opp.post_derivation_reason, nota: opp.post_derivation_note },
    });
  }

  const base = {
    p_opportunity: opp.id,
    p_actor: input.actor,
    p_evidence: input.evidencia,
    p_warnings: evaluacion.advertencias,
    p_zone: evaluacion.zona,
  };
  const cita = input.prueba?.cita ? input.prueba.cita.slice(0, 600) : null;
  // A6: la prueba viaja en la misma llamada que crea el evento (0670). Así nunca queda un
  // captado nuevo sin su cita aunque se corte después. Si la base todavía no tiene 0670,
  // se registra igual con la versión anterior y la prueba se guarda aparte (abajo).
  let pruebaEnElEvento = false;
  let { data, error } = input.prueba
    ? await supabase.rpc("capture_register", { ...base, p_basis: input.prueba.basis, p_call_quote: cita } as any)
    : await supabase.rpc("capture_register", base);
  if (input.prueba && !error) pruebaEnElEvento = true;
  if (input.prueba && error && faltaFuncionRpc(error)) {
    console.warn("[captacion] La base no tiene capture_register con la prueba (0670): se registra sin ella y se guarda aparte.");
    ({ data, error } = await supabase.rpc("capture_register", base));
  }
  if (error) throw new CaptacionError(`No se pudo registrar la captación: ${error.message}`, 500);
  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.created) {
    // 25/12: repetir una captación no crea otra, pero solo se informa «captado» si de verdad quedó así.
    const queda = exigir(await supabase.from("opportunities").select("capture_state").eq("id", opp.id).maybeSingle(), "comprobar la captación");
    if (queda?.capture_state !== "captado") throw new CaptacionError("No quedó como captado: ya tenía una captación anterior. Actualizá la ficha y probá de nuevo.", 409);
  }
  if (row?.created && row?.event_id && input.evidenciaMensajeId) {
    // Columna agregada en la migración 0637; si todavía no está aplicada, la captación igual queda registrada.
    const { error: errId } = await (supabase.from("capture_events") as any).update({ evidence_message_id: input.evidenciaMensajeId }).eq("id", row.event_id);
    if (errId) console.warn("[captacion] No se guardó el id del mensaje de evidencia:", errId.message);
  }
  if (row?.created && row?.event_id && input.prueba && !pruebaEnElEvento) {
    // Solo sin 0670: se intenta guardar aparte y, si las columnas tampoco están, la prueba
    // queda en el registro de la oportunidad para que el paso 4b de 0670 la complete.
    const { error: errPrueba } = await (supabase.from("capture_events") as any)
      .update({ call_quote: cita, basis: input.prueba.basis })
      .eq("id", row.event_id);
    if (errPrueba) {
      console.warn("[captacion] No se guardó la prueba en el evento; queda en el registro:", errPrueba.message);
      try {
        await logOpportunityEvent({
          opportunityId: opp.id,
          actor: input.actor,
          dimension: "captacion",
          from: null,
          to: "prueba",
          reason: "Prueba de la captación (pendiente de guardar en el evento)",
          detail: { evento: row.event_id, prueba: { basis: input.prueba.basis, cita } },
        });
      } catch (err) {
        console.error("[captacion] Tampoco se pudo anotar la prueba en el registro:", err);
      }
    }
  }
  if (row?.created) {
    // 05/12: apenas queda captado se crea la llamada con sus recordatorios (los 4 rubros).
    // Nunca frena la captación: si falla, queda en el registro y el equipo agenda a mano.
    try {
      // 26/12: con la frase textual de la persona; la nota de alguien del equipo no es lo que ella dijo.
      await crearLlamadaDeCaptado({ opportunityId: opp.id, dicho: input.actor === "ia" ? input.prueba?.cita : null });
    } catch (err) {
      console.error("[captacion] No se pudo crear la llamada del captado:", err);
    }
  }
  return { captado: true, nuevo: !!row?.created, eventId: row?.event_id ?? null, evaluacion };
}

export type MotivoInteres = "pidio_presupuesto" | "sin_prueba_de_llamada" | "operador";

/**
 * A6 (06/12): estado «Interesado», separado de la captación. Mostró interés (o, en Marketing, pidió
 * presupuesto) pero no pidió ni aceptó la llamada. Nunca toca a un captado. El pedido de presupuesto
 * pisa un interés anterior más débil. Si la migración 0670 no está aplicada, no frena al bot.
 */
export async function marcarInteresado(input: { opportunityId: string; motivo: MotivoInteres; actor: Actor; nota?: string | null; ultimoEntrante?: string | null }): Promise<boolean> {
  // 11/12 (pedido del dueño): si lo último que escribió fue un cierre («ya lo resolví», «no me escriban más»), no es Interesado.
  if (interesBloqueadoPorCierre(input.ultimoEntrante)) return false;
  const supabase = createAdminClient();
  const { data: opp, error } = await (supabase.from("opportunities") as any)
    .select("id, capture_state, interest_state, interest_state_reason")
    .eq("id", input.opportunityId)
    .maybeSingle();
  if (error) {
    console.warn("[captacion] No se pudo leer el interés:", error.message);
    return false;
  }
  if (!opp || opp.capture_state === "captado" || opp.capture_state === "perdido") return false;
  if (opp.interest_state === "interesado" && (opp.interest_state_reason === input.motivo || input.motivo !== "pidio_presupuesto")) return false;
  const now = new Date().toISOString();
  const { error: errUp } = await (supabase.from("opportunities") as any)
    .update({ interest_state: "interesado", interest_state_reason: input.motivo, interest_at: now, updated_at: now })
    .eq("id", opp.id);
  if (errUp) {
    console.warn("[captacion] No se pudo marcar Interesado:", errUp.message);
    return false;
  }
  await logOpportunityEvent({
    opportunityId: opp.id,
    actor: input.actor,
    dimension: "captacion",
    from: opp.capture_state,
    to: "interesado",
    reason: input.nota ?? (input.motivo === "pidio_presupuesto" ? "Pidió presupuesto (Interesado, no captado)" : "Mostró interés sin pedir la llamada"),
    detail: { motivo: input.motivo },
  });
  return true;
}

/** Zona explícita en tres valores (nunca se infiere AMBA). */
export async function registrarZona(input: { opportunityId: string; zona: unknown; actor: Actor }): Promise<Zona> {
  const zona = normalizarZona(input.zona);
  await setOpportunityState({
    opportunityId: input.opportunityId,
    dimension: "ficha",
    field: "location_zone",
    value: zona,
    actor: input.actor,
    reason: "Ubicación registrada",
  });
  return zona;
}

/** Ruta jurídica: Fase 1/Fase 2 (caso frío) o directa (consulta actual). */
export async function elegirRutaJuridica(input: { opportunityId: string; ruta: "fases" | "directa"; actor: Actor; motivo?: string }) {
  await setOpportunityState({
    opportunityId: input.opportunityId,
    dimension: "captacion",
    field: "legal_route",
    value: input.ruta,
    actor: input.actor,
    reason: input.motivo ?? (input.ruta === "directa" ? "Consulta actual: ruta rápida" : "Caso frío: Fase 1 y Fase 2"),
  });
}

export async function registrarResultadoPosterior(input: {
  opportunityId: string;
  resultado: unknown;
  fuente: unknown;
  motivo?: unknown;
  nota?: unknown;
  contactoPrevistoAt?: unknown;
  actor?: Actor;
}) {
  const supabase = createAdminClient();
  const { data: opp } = await supabase
    .from("opportunities")
    .select("id, derivation_state, post_derivation_state")
    .eq("id", input.opportunityId)
    .maybeSingle();
  if (!opp) throw new CaptacionError("Oportunidad no encontrada", 404);
  const v = validarResultadoPosterior({
    derivado: opp.derivation_state === "derivado",
    resultado: input.resultado,
    fuente: input.fuente,
    motivo: input.motivo,
    nota: input.nota,
  });
  if (!v.ok) throw new CaptacionError(v.error);
  let previsto: string | null = null;
  if (typeof input.contactoPrevistoAt === "string" && input.contactoPrevistoAt) {
    const d = new Date(input.contactoPrevistoAt);
    if (Number.isNaN(d.getTime())) throw new CaptacionError("Fecha de contacto previsto no válida.");
    previsto = d.toISOString();
  }
  const now = new Date().toISOString();
  const { error } = await supabase
    .from("opportunities")
    .update({
      post_derivation_state: v.resultado,
      post_derivation_at: now,
      post_derivation_source: v.fuente,
      post_derivation_reason: v.motivo,
      post_derivation_note: v.nota,
      post_derivation_contact_expected_at: previsto,
      updated_at: now,
    })
    .eq("id", opp.id);
  if (error) throw new CaptacionError(`No se pudo guardar el resultado: ${error.message}`, 500);
  await logOpportunityEvent({
    opportunityId: opp.id,
    actor: input.actor ?? "operador",
    dimension: "resultado_posterior",
    from: opp.post_derivation_state ?? null,
    to: v.resultado,
    reason: v.nota ?? v.motivo ?? null,
    detail: { fuente: v.fuente, motivo: v.motivo, contacto_previsto: previsto },
  });
  return v;
}

/**
 * Atención humana con su clasificación (12.2). Devuelve el tratamiento para
 * que quien llama sepa qué responder (disculpa breve, aviso de persona…).
 *
 * `diferirDetencion`: el agente registra la detención DESPUÉS de mandar la
 * disculpa (si la registrara antes, la disculpa ya no podría salir).
 */
export async function solicitarAtencion(input: {
  opportunityId?: string | null;
  contactId?: string | null;
  conversationId?: string | null;
  motivo: unknown;
  actor: Actor;
  nota?: string | null;
  /** El chat ya fue pausado por quien llama (p. ej. con el acuse final del agente). */
  chatYaPausado?: boolean;
  diferirDetencion?: boolean;
}): Promise<TratamientoAtencion & { motivo: MotivoAtencion; detencionPendiente: DetentionMotive | null }> {
  const supabase = createAdminClient();
  const t = clasificarAtencion(input.motivo);

  let opp: any = null;
  if (input.opportunityId) {
    // 19/12 (tanda T3): con error se lanza antes de pausar el chat o marcar la atención; null sigue siendo «no hay fila».
    opp = exigir(await supabase.from("opportunities").select("*").eq("id", input.opportunityId).maybeSingle(), "solicitarAtencion: leer la oportunidad");
  } else if (input.contactId) {
    opp = (await ensureOpportunity({ contactId: input.contactId, conversationId: input.conversationId ?? null })).row;
  }
  const conversationId = input.conversationId ?? opp?.conversation_id ?? null;
  const contactId = input.contactId ?? opp?.contact_id ?? null;

  // Pausa del chat: la IA deja de responder en esa conversación.
  // 19/12 (tanda T3): si no se pudo pausar, se lanza: no se da la atención por tomada con la IA respondiendo.
  if (t.pausarChat && conversationId && !input.chatYaPausado) {
    exigir(
      await supabase
        .from("conversations")
        .update({
          ai_enabled: false,
          ai_ack_token: null,
          ai_ack_expires_at: null,
          ...(t.principal ? { status: "requiere_atencion_humana" } : {}),
        })
        .eq("id", conversationId),
      "solicitarAtencion: pausar el chat"
    );
  }

  if (opp) {
    const extra = { attention_category: t.categoria, attention_reason: t.motivo };
    if (t.principal) {
      await setOpportunityState({
        opportunityId: opp.id,
        dimension: "atencion",
        field: "attention_state",
        value: opp.attention_state === "humano_en_curso" ? "humano_en_curso" : "requiere_humano",
        actor: input.actor,
        reason: input.nota ? `${t.label}: ${input.nota}` : t.label,
        extra,
        detail: { categoria: t.categoria, motivo: t.motivo },
      });
    } else {
      // Detención, procedencia, incidencia o registro: queda clasificado sin
      // aparecer como trabajo pendiente en la atención principal.
      // 13/11: si antes pedía una persona, deja de pedirla (un rechazo no es trabajo para nadie).
      const soltar = t.detener && opp.attention_state !== "ia" && opp.capture_state !== "captado" ? { attention_state: "ia" } : {};
      await supabase.from("opportunities").update({ ...extra, ...soltar, updated_at: new Date().toISOString() }).eq("id", opp.id);
      await logOpportunityEvent({
        opportunityId: opp.id,
        actor: input.actor,
        dimension: t.detener ? "detencion" : "atencion",
        to: t.motivo,
        reason: input.nota ? `${t.label}: ${input.nota}` : t.label,
        detail: { categoria: t.categoria },
      });
    }
  }

  // 13/11: un reclamo serio abre una incidencia del perfil (una sola abierta por persona y tipo).
  if (t.categoria === "reclamo" && opp?.rubro_id) {
    const { error: errInc } = await (supabase.from("incidences") as any).insert({
      rubro_id: opp.rubro_id,
      kind: t.motivo,
      contact_id: contactId,
      opportunity_id: opp.id,
      conversation_id: conversationId,
      detail: { nota: input.nota ?? null, actor: input.actor },
      created_by: input.actor,
    });
    if (errInc && (errInc as any).code !== "23505") console.error("[atencion] No se pudo abrir la incidencia:", errInc.message);
    // 13/11: un reclamo serio se avisa en el momento a los dispositivos del equipo. Sin datos de la
    // persona en el aviso (se lee en la pantalla bloqueada); una sola vez por persona y tipo.
    if (!errInc) {
      try {
        const slug = RUBRO_SLUG_BY_ID[opp.rubro_id] ?? null;
        const { sendToDevices } = await import("@/lib/push");
        await sendToDevices({
          title: t.motivo === "amenaza_legal" ? "Reclamo serio: amenaza legal o denuncia" : "Reclamo serio: queja de un cliente captado",
          body: "Entró recién. El bot dejó de contestarle: abrí Incidencias para verlo.",
          url: slug ? `/incidencias?perfil=${slug}` : "/perfiles",
          tag: `incidencia-reclamo:${opp.id}`,
          kind: "aviso",
          rubroId: opp.rubro_id,
          // 25/12: si ningún teléfono recibe este negocio, suena en los demás: antes de separar los avisos llegaba a todos.
          urgente: true,
          eventKey: `incidencia:${opp.id}:${t.motivo}`,
        });
      } catch (err) {
        console.error("[atencion] No se pudo avisar a los dispositivos:", err);
      }
    }
  }

  let detencionPendiente: DetentionMotive | null = null;
  if (t.detener && contactId) {
    if (input.diferirDetencion) {
      detencionPendiente = t.detener;
    } else {
      await registrarDetencion({ contactId, motivo: t.detener, menor: t.menor, actor: input.actor, nota: input.nota ?? t.label, motivoAtencion: t.motivo });
    }
  }
  return { ...t, detencionPendiente };
}

export async function registrarDetencion(input: {
  contactId: string;
  motivo: DetentionMotive;
  menor?: boolean;
  actor: Actor;
  nota?: string | null;
  motivoAtencion?: string;
}) {
  const supabase = createAdminClient();
  // Una sola detención vigente por contacto y motivo (repetir no duplica).
  const { data: vigente } = await supabase
    .from("contact_detentions")
    .select("id")
    .eq("contact_id", input.contactId)
    .eq("status", "vigente")
    .eq("motive", input.motivo)
    .limit(1)
    .maybeSingle();
  if (vigente) return vigente.id as string;
  return createDetention({
    contactId: input.contactId,
    motive: input.motivo,
    source: input.actor === "ia" ? "agente" : "operador",
    minorReported: !!input.menor,
    evidence: { nota: input.nota ?? null, motivo_atencion: input.motivoAtencion ?? null },
  });
}
