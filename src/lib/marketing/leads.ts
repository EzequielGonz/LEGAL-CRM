import { createAdminClient } from "@/lib/supabase/admin";
import { RUBRO_IDS } from "@/lib/rubros";
import { getProfile } from "@/lib/profiles";
import type { SourceType } from "@/lib/supabase/database.types";
import { anotar, exigir } from "@/lib/base/resultado";

/**
 * Operaciones sobre `marketing_leads` y `marketing_events` (las tablas del
 * pipeline de prospección de Kocos Marketing). Todo lo que cambia el
 * estado de un prospecto pasa por acá y deja un evento — de esos eventos
 * salen las estadísticas.
 */

/** Cada cuánto se hace seguimiento a quien dudó ("en menos de 3 días"). */
export const FOLLOWUP_INTERVAL_HOURS = 70;
/** Cantidad de mensajes de repesca antes de dar de baja. */
export const MAX_FOLLOWUPS = 2;

const SOURCE_DETAIL: Record<string, string> = {
  organico_instagram: "Instagram (consulta directa)",
  organico_facebook: "Facebook (consulta directa)",
  organico_whatsapp: "WhatsApp (consulta directa)",
  anuncio_instagram: "Anuncio de Instagram",
  anuncio_facebook: "Anuncio de Facebook",
  landing: "Formulario de la landing",
  base_de_datos: "Base de datos cargada",
  google_maps: "Google Maps",
};

export function sourceDetailFor(source: SourceType | string): string {
  return SOURCE_DETAIL[source] ?? String(source);
}

export type MarketingEventType =
  | "lead_creado"
  | "consulta_directa"
  | "analizado"
  | "propuesta_pdf"
  | "mensaje_inicial"
  | "respondio"
  | "repesca_enviada"
  | "en_duda"
  | "aprobado"
  | "no_interesado"
  | "baja"
  | "derivado_a_equipo"
  | "escalado_a_humano"
  | `etapa_${string}`;

export async function logMarketingEvent({
  leadId,
  contactId,
  type,
  detail = {},
}: {
  leadId: string | null;
  contactId: string;
  type: MarketingEventType;
  detail?: Record<string, unknown>;
}) {
  const supabase = createAdminClient();
  const { error } = await supabase
    .from("marketing_events")
    .insert({ lead_id: leadId, contact_id: contactId, event_type: type, detail });
  if (error) console.error("[marketing] No se pudo guardar el evento:", error.message);
}

/**
 * Lead de Marketing del contacto. `null` = no hay lead; si la base falla, lanza `FallaDeBase`
 * (19/12, tanda T5): una falla nunca se lee como «no hay lead», porque de esto depende si el bot escribe.
 */
export async function getLeadByContact(contactId: string) {
  const supabase = createAdminClient();
  const r = await supabase
    .from("marketing_leads")
    .select("*")
    .eq("contact_id", contactId)
    .maybeSingle();
  return exigir(r, "leer el lead de Marketing por contacto") as any | null;
}

/** Busca el lead de un contacto y, si no existe, lo crea. */
export async function ensureLead({
  contactId,
  sourceKind,
  sourceDetail,
  placeId = null,
  website = null,
  mapsData = {},
  extra = {},
}: {
  contactId: string;
  sourceKind: "scraper" | "directa";
  sourceDetail: string;
  placeId?: string | null;
  website?: string | null;
  mapsData?: Record<string, unknown>;
  /** Columnas nuevas (16/10): analysis_status 'no_iniciado', extraction_id. */
  extra?: Record<string, unknown>;
}): Promise<{ lead: any; created: boolean }> {
  const supabase = createAdminClient();

  const existing = await getLeadByContact(contactId);
  if (existing) return { lead: existing, created: false };

  const { data: created, error } = await supabase
    .from("marketing_leads")
    .insert({
      contact_id: contactId,
      source_kind: sourceKind,
      source_detail: sourceDetail,
      place_id: placeId,
      website,
      maps_data: mapsData,
      ...extra,
    })
    .select()
    .single();

  if (error || !created) {
    // Carrera: otro request lo creó justo antes.
    const winner = await getLeadByContact(contactId);
    if (winner) return { lead: winner, created: false };
    throw new Error(`No se pudo crear el lead de Marketing: ${error?.message}`);
  }

  await logMarketingEvent({
    leadId: created.id,
    contactId,
    type: sourceKind === "directa" ? "consulta_directa" : "lead_creado",
    detail: { origen: sourceDetail },
  });

  return { lead: created, created: true };
}

/** Se llama cuando sale el primer mensaje (plantilla) de la campaña. */
export async function markLeadContacted(contactId: string, hook: string | null) {
  const supabase = createAdminClient();
  // La plantilla ya salió: nada de esto lanza (19/12, tanda T5). Si la base falla, queda en el registro.
  let lead: any | null;
  try {
    lead = await getLeadByContact(contactId);
  } catch (err) {
    console.error(`[marketing] La plantilla salió pero no se pudo leer el lead del contacto ${contactId}:`, (err as Error)?.message ?? err);
    return;
  }
  if (!lead) return;
  const now = new Date().toISOString();
  const marcar = () =>
    supabase
      .from("marketing_leads")
      .update({
        outreach_status: "contactado",
        first_contacted_at: lead.first_contacted_at ?? now,
        last_outbound_at: now,
        updated_at: now,
      })
      .eq("id", lead.id);
  if (!(await anotar(marcar(), `marcar contactado el lead ${lead.id}`))) {
    await anotar(marcar(), `marcar contactado el lead ${lead.id} (reintento)`);
  }
  await logMarketingEvent({ leadId: lead.id, contactId, type: "mensaje_inicial", detail: { gancho: hook } });
}

/**
 * Se llama en cada mensaje entrante de un contacto de Marketing. Si el
 * contacto no tiene lead todavía, es una consulta DIRECTA y se crea uno
 * (reconociendo la fuente). Si ya estaba contactado o en repesca, pasa a
 * "respondió" y se cancela cualquier seguimiento pendiente.
 */
export async function onMarketingInbound(contact: { id: string; source: string }) {
  const supabase = createAdminClient();
  const now = new Date().toISOString();

  const { lead, created } = await ensureLead({
    contactId: contact.id,
    sourceKind: contact.source === "google_maps" ? "scraper" : "directa",
    sourceDetail: sourceDetailFor(contact.source),
  });

  // Cerrado / no interesado: el lead ya está cerrado; solo registramos el mensaje.
  // Dado de baja: si es él quien escribe, se lo atiende y vuelve a estar activo.
  const wasFinal = ["cerrado", "no_interesado"].includes(lead.outreach_status);
  const wasBaja = lead.outreach_status === "baja";

  const update: Record<string, unknown> = { last_inbound_at: now, updated_at: now };
  if (!wasFinal) {
    update.outreach_status = "respondio";
    update.next_followup_at = null;
    if (wasBaja) {
      update.closed_at = null;
      update.closed_reason = null;
      update.followup_count = 0;
    }
  }
  // 19/12 (tanda T5): si la base falla se lanza para que no quede a medias en silencio. Primero se reactiva
  // el contacto y la conversación y al final se actualiza el lead: si algo falla en el medio, el lead sigue
  // en «baja» y el próximo mensaje rehace todo.
  if (wasBaja) {
    exigir(
      await supabase.from("contacts").update({ status: "en_conversacion" }).eq("id", contact.id),
      "reactivar el contacto dado de baja"
    );
    exigir(
      await supabase
        .from("conversations")
        .update({ status: "en_conversacion" })
        .eq("contact_id", contact.id)
        .eq("status", "cerrado_perdido"),
      "reabrir la conversación de un prospecto dado de baja"
    );
  }
  // Esta escritura cancela el seguimiento pendiente: se reintenta una vez antes de lanzar.
  const guardarLead = () => supabase.from("marketing_leads").update(update).eq("id", lead.id);
  if (!(await anotar(guardarLead(), "registrar la respuesta del prospecto"))) {
    exigir(await guardarLead(), "registrar la respuesta del prospecto (reintento)");
  }

  // Solo contamos "respondió" la primera vez desde cada contacto / repesca.
  if (!created && !wasFinal && lead.outreach_status !== "respondio") {
    await logMarketingEvent({
      leadId: lead.id,
      contactId: contact.id,
      type: "respondio",
      detail: { estado_previo: lead.outreach_status, seguimientos_enviados: lead.followup_count },
    });
  }
}

export type MarketingOutcome = "aprobado" | "en_duda" | "no_interesado";

/** Registra cómo terminó (por ahora) la conversación con el prospecto. */
export async function setMarketingOutcome({
  contactId,
  conversationId,
  resultado,
  motivo,
}: {
  contactId: string;
  conversationId: string;
  resultado: MarketingOutcome;
  motivo: string;
}) {
  const supabase = createAdminClient();
  const lead =
    (await getLeadByContact(contactId)) ??
    (await ensureLead({ contactId, sourceKind: "directa", sourceDetail: "Consulta directa" })).lead;
  const now = new Date();
  const nowIso = now.toISOString();

  if (resultado === "en_duda") {
    // Etapa 2 (bloque 2.3): el seguimiento lo maneja el circuito general de los
    // cuatro perfiles (si la conversación se interrumpe, contacto 2 a las 48–72 h).
    // Acá solo queda registrado que dudó; el sistema anterior ya no programa envíos.
    exigir(
      await supabase
        .from("marketing_leads")
        .update({
          outreach_status: "repesca",
          next_followup_at: null,
          updated_at: nowIso,
        })
        .eq("id", lead.id),
      "dejar el lead en duda"
    );
    await logMarketingEvent({ leadId: lead.id, contactId, type: "en_duda", detail: { motivo } });
    return;
  }

  // 19/12 (tanda T5): cada escritura del cierre lanza si la base falla, así la venta no queda a medias
  // y el agente no sigue encendido en silencio; el llamador registra el error.
  if (resultado === "aprobado") {
    exigir(
      await supabase
        .from("marketing_leads")
        .update({
          outreach_status: "cerrado",
          closed_at: nowIso,
          closed_reason: motivo,
          next_followup_at: null,
          updated_at: nowIso,
        })
        .eq("id", lead.id),
      "cerrar el lead como aprobado"
    );
    exigir(
      await supabase.from("contacts").update({ status: "cerrado_ganado" }).eq("id", contactId),
      "cerrar el contacto como ganado"
    );
    exigir(
      await supabase
        .from("conversations")
        .update({ status: "cerrado_ganado", ai_enabled: false })
        .eq("id", conversationId),
      "apagar el agente al aprobar la venta"
    );
    await logMarketingEvent({ leadId: lead.id, contactId, type: "aprobado", detail: { motivo } });
    await logMarketingEvent({ leadId: lead.id, contactId, type: "derivado_a_equipo" });
    return;
  }

  // no_interesado
  exigir(
    await supabase
      .from("marketing_leads")
      .update({
        outreach_status: "no_interesado",
        closed_at: nowIso,
        closed_reason: motivo,
        next_followup_at: null,
        updated_at: nowIso,
      })
      .eq("id", lead.id),
    "cerrar el lead como no interesado"
  );
  exigir(
    await supabase.from("contacts").update({ status: "cerrado_perdido" }).eq("id", contactId),
    "cerrar el contacto como perdido"
  );
  exigir(
    await supabase
      .from("conversations")
      // 24/10: se cierra sin apagar al agente (por si la persona dice algo más relevante).
      .update({ status: "cerrado_perdido" })
      .eq("id", conversationId),
    "cerrar la conversación como perdida"
  );
  await logMarketingEvent({ leadId: lead.id, contactId, type: "no_interesado", detail: { motivo } });
}

/**
 * Texto que se le agrega al prompt del agente de Marketing con todo lo que
 * el sistema sabe del negocio (análisis) y cómo registrar el resultado.
 * No reemplaza el guion de venta del agente: lo complementa con datos.
 */
export async function buildMarketingBrief(contactId: string): Promise<string> {
  const lead = await getLeadByContact(contactId);
  const profile = await getProfile(RUBRO_IDS.marketing);
  const marca = profile?.brand_name?.trim() ?? "";
  const presentacion = profile?.agent_presentation_name?.trim() ?? "";

  const lines: string[] = [
    `=== DATOS DEL SISTEMA SOBRE ESTE PROSPECTO${marca ? ` (${marca})` : ""} ===`,
  ];

  if (!lead) {
    lines.push("Todavía no hay análisis automático de este negocio.");
  } else {
    lines.push(
      `Origen: ${lead.source_kind === "directa" ? "CONSULTA DIRECTA (nos escribió él)" : "Dato frío de Google Maps (le escribimos nosotros primero)"} — ${lead.source_detail ?? "sin detalle"}.`
    );

    // Bases de «Extraer negocios» (16/10): la apertura es genérica y la guía
    // de venta sale de briefVenta (presupuestos.ts). Esto queda para los
    // contactados con la apertura vieja.
    if (lead.hook && lead.source_kind === "scraper" && !lead.extraction_id) {
      lines.push(
        `El mensaje inicial que ya recibió fue genérico: "Hola, ¿cómo estás? Mi nombre es ${presentacion} de ${marca}. Analizamos tu negocio en Google y tenemos una propuesta para ofrecerte." (sin botones: el prospecto puede contestar lo que quiera). Todavía NO le dijimos qué detectamos. Primero respondé con naturalidad a lo que escribió (saludo, una pregunta, "¿qué propuesta?", "¿quiénes son?", una duda o un rechazo) y, cuando corresponda, presentale lo que vimos de su negocio (la idea de fondo: ${lead.hook}) y llevá la charla hacia la propuesta y el cierre. Si dice claramente que no le interesa, respetalo y no insistas.`
      );
    }

    if (lead.followup_count > 0) {
      lines.push(
        `Este prospecto había quedado en duda y ya le hicimos ${lead.followup_count} seguimiento(s) por WhatsApp. Retomá con calidez lo que charlaron, sin presionar.`
      );
    }

    if (lead.analysis_status === "listo" && lead.analysis) {
      const a = lead.analysis as any;
      lines.push(`Puntaje de oportunidad: ${lead.lead_score}/100 (prioridad ${lead.priority}).`);
      if (lead.summary) lines.push(`Resumen del análisis: ${lead.summary}`);

      const hallazgos: any[] = Array.isArray(a.hallazgos) ? a.hallazgos : [];
      if (hallazgos.length > 0) {
        lines.push("HALLAZGOS DEL ANÁLISIS (verificados por el sistema — son la base de tu diagnóstico y propuesta):");
        hallazgos.slice(0, 10).forEach((h, i) => {
          lines.push(`${i + 1}. [${h.severidad}] ${h.problema} Impacto: ${h.impacto} Mejora propuesta: ${h.mejora}`);
        });
      } else {
        lines.push("El análisis no detectó problemas graves: no inventes fallas, enfocate en crecimiento.");
      }
      if (Array.isArray(a.servicios_sugeridos) && a.servicios_sugeridos.length > 0) {
        lines.push(`Servicios sugeridos por el análisis: ${a.servicios_sugeridos.join(", ")}.`);
      }
      if (a.investigacion) {
        lines.push("INVESTIGACIÓN EN LA WEB (fuentes reales):", String(a.investigacion));
        const fuentes: any[] = Array.isArray(a.fuentes) ? a.fuentes : [];
        if (fuentes.length) lines.push(`Fuentes: ${fuentes.slice(0, 6).map((f) => f.titulo).join("; ")}. Si te pregunta de dónde sale, nombrá la fuente.`);
      }

      const m = lead.maps_data ?? {};
      const mapsBits = [
        m.rating != null ? `puntaje ${m.rating}` : null,
        m.ratingCount != null ? `${m.ratingCount} reseñas` : null,
        m.photosCount != null ? `${m.photosCount} fotos` : null,
        lead.website ? `web: ${lead.website}` : "sin sitio web",
      ].filter(Boolean);
      lines.push(`Datos de su ficha de Google: ${mapsBits.join(", ")}.`);
      lines.push(
        "Presentá estos hallazgos con transparencia total: decí qué viste, de dónde sale y por qué le afecta. Si no está en esta lista, no lo afirmes."
      );
    } else if (lead.analysis_status === "pendiente" || lead.analysis_status === "analizando") {
      lines.push("El análisis de este negocio todavía se está procesando.");
    } else {
      lines.push(
        lead.source_kind === "scraper"
          ? "Todavía no hay análisis de este negocio (se hace solo cuando acepta escuchar la propuesta). Si ya aceptó o pregunta qué propuesta es, usá analizar_negocio sin parámetros y con eso armá la propuesta."
          : "No hay análisis automático de este negocio. Si el prospecto te pasa su sitio web, o el nombre y la zona de su negocio, usá la herramienta analizar_negocio para analizarlo en el momento."
      );
    }
  }

  lines.push(
    "",
    "HERRAMIENTAS DE REGISTRO (obligatorias, el sistema las usa para estadísticas y seguimiento):",
    "- pedir_presupuesto: cuando quiere que le preparemos un presupuesto (preguntalo SIEMPRE al cerrar). Decile que va a estar listo en menos de 24 horas. Pedir presupuesto NO es captado: queda como «Interesado». Proponé además una llamada o una reunión corta con el equipo; si la pide o la acepta, usá captar con su frase textual.",
    "- presupuesto_aprobado: cuando aprueba el presupuesto que ya recibió.",
    "- registrar_venta: para guardar necesidad, servicios conversados, precios mencionados, objeciones, plazo deseado y la etapa (por ejemplo 'propuesta' cuando se la presentaste).",
    "- registrar_resultado_marketing con resultado='aprobado': solo si acepta avanzar SIN presupuesto (por ejemplo, ya conoce los precios). Después avisale que lo derivás al equipo técnico.",
    "- registrar_resultado_marketing con resultado='en_duda': cuando duda, pide pensarlo, o dice que en otro momento. El sistema le hará seguimiento por WhatsApp (un recordatorio a los ~3 días y otro a los ~6). Decile con naturalidad que quedás atento.",
    "- registrar_resultado_marketing con resultado='no_interesado': cuando dice claramente que no quiere o pide que no lo contactemos más. No insistas.",
    "- analizar_negocio: cuando aceptó escuchar la propuesta (o pidió saber más) y todavía no tenés el análisis. Si es de una base extraída, llamala sin parámetros; si nos escribió él, pasá su web o el nombre y la zona. Con el resultado hacé la venta consultiva en este mismo chat: qué viste, por qué le afecta, qué proponemos, y ofrecé el presupuesto.",
    "Nunca digas que 'registraste' algo ni menciones herramientas, puntajes internos ni 'el sistema' al prospecto."
  );

  return lines.join("\n");
}
