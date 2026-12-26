import { createAdminClient } from "@/lib/supabase/admin";
import { getAutomationPause } from "@/lib/automation-pause";
import { ensureLead } from "./leads";
import { exigir } from "@/lib/base/resultado";
import { esTurnoDeReintento } from "@/lib/envios/reintento-131049";

/**
 * Selección de a quién se le manda el PRIMER mensaje en una campaña de
 * Marketing. A diferencia de las campañas de otros rubros (que van en
 * orden de carga), acá:
 *  - solo se contacta a leads ya analizados con prioridad ALTA o MEDIA
 *    (los más calificados primero, por puntaje);
 *  - si un lead todavía no terminó de analizarse, se espera (no se saltea);
 *  - un lead de prioridad baja, sin análisis o que ya fue contactado antes
 *    se descarta de la campaña (nunca se contacta dos veces);
 *  - el mensaje lleva el "gancho" del análisis como variable de la plantilla.
 */

export const AUTO_CAMPAIGN_NAME = "Prospección automática Marketing";

/** Cuántos negocios se suman por vuelta, de a cuántos se leen y hasta dónde se busca. */
const TANDA_PROSPECCION = 100;
const PAGINA_LEADS = 200;
const MAX_LEADS_REVISADOS = 5_000;

export type MarketingPick =
  | {
      kind: "ready";
      campaignContactId: string;
      contactId: string;
      leadId: string;
      phone: string | null;
      name: string;
      hook: string;
    }
  | { kind: "waiting"; detail: string }
  | { kind: "empty" };

/** Deja un texto apto como variable de plantilla de WhatsApp. */
export function templateVar(text: string, maxLen: number): string {
  return text.replace(/[\r\n\t]+/g, " ").replace(/\s{2,}/g, " ").trim().slice(0, maxLen).trim();
}

export async function pickNextMarketingContact(campaignId: string): Promise<MarketingPick> {
  const supabase = createAdminClient();

  // Desde el 16/10, las campañas de Marketing que no son la prospección
  // automática histórica (por ejemplo «Ejecutar base») van en orden de carga
  // con la apertura genérica: el análisis se hace recién cuando el negocio
  // acepta escuchar la propuesta. Sin gancho.
  const camp = exigir(await supabase.from("campaigns").select("name").eq("id", campaignId).maybeSingle(), "leer la campaña de Marketing");
  // 25/12 (CAMP-6): a quien quedó diferido por la reserva del teléfono no se lo elige hasta que pase la espera.
  const diferidos = await supabase.from("campaign_contacts").select("id").eq("campaign_id", campaignId).eq("status", "pendiente").gt("diferido_hasta" as any, new Date().toISOString());
  // 42703: la columna es de la migración 0720; sin ella no hay diferidos.
  const hayColumna = (diferidos.error as any)?.code !== "42703";
  const enEspera = hayColumna ? (exigir(diferidos, "leer los destinatarios diferidos") ?? []).map((d: any) => d.id as string) : [];
  const sinDiferidos = (q: any) => (enEspera.length ? q.not("id", "in", `(${enEspera.join(",")})`) : q);
  // Y cumplida la espera va detrás de quienes nunca se difirieron, como en `campaign_claim_next` (0720).
  const diferidosAlFinal = (q: any) => (hayColumna ? q.order("diferido_hasta", { ascending: true, nullsFirst: true }) : q);

  if ((camp as any)?.name !== AUTO_CAMPAIGN_NAME) {
    const next = exigir(
      await diferidosAlFinal(sinDiferidos(supabase
        .from("campaign_contacts")
        .select("id, contact_id, contacts(full_name, phone)")
        .eq("campaign_id", campaignId)
        .eq("status", "pendiente")))
        .order("priority", { ascending: true })
        .order("queued_at", { ascending: true })
        .limit(1)
        .maybeSingle(),
      "leer el próximo destinatario de Marketing"
    );
    if (!next) return { kind: "empty" };
    // 19/12 (tanda T5): si la base falla, no se envía (lanza antes de tomar el destinatario).
    const lead = exigir(
      await supabase.from("marketing_leads").select("id").eq("contact_id", (next as any).contact_id).maybeSingle(),
      "leer el lead del próximo destinatario de Marketing"
    );
    return {
      kind: "ready",
      campaignContactId: (next as any).id,
      contactId: (next as any).contact_id,
      leadId: (lead as any)?.id ?? "",
      phone: (next as any).contacts?.phone ?? null,
      name: templateVar((next as any).contacts?.full_name ?? "tu negocio", 60),
      hook: "",
    };
  }

  const pending: any[] | null = exigir(
    await diferidosAlFinal(sinDiferidos(supabase
      .from("campaign_contacts")
      .select(`id, contact_id, queued_at, ${hayColumna ? "diferido_hasta, " : ""}contacts(full_name, phone, source, qualification_data)` as "*")
      .eq("campaign_id", campaignId)
      .eq("status", "pendiente")))
      .order("queued_at", { ascending: true })
      .limit(300),
    "leer los destinatarios de Marketing"
  );

  // Con diferidos pendientes la campaña no terminó: lo decide el conteo de pendientes del motor.
  if (!pending || pending.length === 0) return { kind: "empty" };

  const contactIds = pending.map((p) => p.contact_id);
  // Con la lectura caída nadie se cierra como «Sin análisis disponible»: lanza antes de tomar o cerrar a alguien.
  const leadRows = exigir(await supabase.from("marketing_leads").select("*").in("contact_id", contactIds), "leer los análisis de los destinatarios de Marketing");
  const leadByContact = new Map<string, any>((leadRows ?? []).map((l: any) => [l.contact_id, l]));

  const discard = new Map<string, string[]>(); // motivo -> ids de campaign_contacts
  const addDiscard = (reason: string, id: string) => {
    discard.set(reason, [...(discard.get(reason) ?? []), id]);
  };

  let waiting = 0;
  const candidates: { row: any; lead: any }[] = [];

  for (const row of pending as any[]) {
    let lead = leadByContact.get(row.contact_id);

    if (!lead) {
      // Solo los contactos que vienen de Google Maps tienen datos reales para analizar: a un
      // contacto de otra base no se le puede inventar un "gancho" sin haber visto su negocio.
      if (row.contacts?.source !== "google_maps") {
        addDiscard("Sin análisis disponible (no viene de Google Maps)", row.id);
        continue;
      }
      // Contacto agregado a la campaña sin pasar por el scraper: se le crea el lead para analizarlo.
      const qd = (row.contacts?.qualification_data ?? {}) as Record<string, any>;
      const created = await ensureLead({
        contactId: row.contact_id,
        sourceKind: "scraper",
        sourceDetail: "Google Maps",
        website: typeof qd.sitio_web === "string" ? qd.sitio_web : null,
        mapsData: {
          rating: qd.rating ?? null,
          rubro_buscado: qd.rubro_buscado ?? null,
          zona_buscada: qd.zona_buscada ?? null,
          address: qd.direccion ?? null,
        },
      });
      lead = created.lead;
    }

    if (lead.outreach_status !== "sin_contactar") {
      addDiscard("Ya fue contactado antes: no se le escribe de nuevo", row.id);
      continue;
    }
    if (lead.analysis_status === "pendiente" || lead.analysis_status === "analizando") {
      waiting++;
      continue;
    }
    if (lead.analysis_status !== "listo") {
      addDiscard("Sin análisis disponible", row.id);
      continue;
    }
    if (lead.priority === "baja" || !lead.hook) {
      addDiscard(`Prioridad baja (puntaje ${lead.lead_score ?? "?"}): no se contacta`, row.id);
      continue;
    }
    candidates.push({ row, lead });
  }

  for (const [reason, ids] of discard) {
    await supabase.from("campaign_contacts").update({ status: "fallo", error: reason }).in("id", ids);
  }

  if (candidates.length === 0) {
    if (waiting > 0) return { kind: "waiting", detail: `Esperando que termine el análisis de ${waiting} negocio(s)` };
    return { kind: "empty" };
  }

  candidates.sort((a, b) => {
    const rank = (p: string) => (p === "alta" ? 0 : 1);
    const diferido = (c: { row: any }) => Date.parse(c.row.diferido_hasta ?? "") || 0;
    // 26/12: un reintento de 131049 va detrás de quien nunca recibió nada, tenga el puntaje que tenga.
    const reintento = (c: { row: any }) => Number(esTurnoDeReintento(c.row.queued_at));
    return diferido(a) - diferido(b) || reintento(a) - reintento(b) || rank(a.lead.priority) - rank(b.lead.priority) || (b.lead.lead_score ?? 0) - (a.lead.lead_score ?? 0);
  });

  const best = candidates[0];
  return {
    kind: "ready",
    campaignContactId: best.row.id,
    contactId: best.row.contact_id,
    leadId: best.lead.id,
    phone: best.row.contacts?.phone ?? null,
    name: templateVar(best.row.contacts?.full_name ?? "tu negocio", 60),
    hook: best.lead.hook,
  };
}

/**
 * Prospección automática: si existe (y está en curso) la campaña
 * "Prospección automática Marketing", suma a ella los leads recién
 * analizados con prioridad alta o media que todavía no fueron contactados.
 */
export async function enqueueQualifiedLeads(): Promise<number> {
  if ((await getAutomationPause()).outboundPaused) return 0;
  const supabase = createAdminClient();

  const campaign = exigir(
    await supabase
      .from("campaigns")
      .select("id")
      .eq("area", "marketing")
      .eq("name", AUTO_CAMPAIGN_NAME)
      .eq("status", "en_curso")
      .maybeSingle(),
    "leer la campaña de prospección automática"
  );
  if (!campaign) return 0;

  // 25/12: los que ya están en una campaña siguen «sin contactar» hasta que les toca. Mirando solo los primeros 200,
  // cuando esos ya estaban cargados no entraba nadie más: se sigue de página hasta juntar la tanda.
  const fresh: { contact_id: string; priority: string | null }[] = [];
  for (let desde = 0; desde < MAX_LEADS_REVISADOS && fresh.length < TANDA_PROSPECCION; desde += PAGINA_LEADS) {
    const leads =
      exigir(
        await supabase
          .from("marketing_leads")
          .select("contact_id, priority, lead_score")
          .eq("analysis_status", "listo")
          .eq("source_kind", "scraper")
          .eq("outreach_status", "sin_contactar")
          .in("priority", ["alta", "media"])
          .order("lead_score", { ascending: false })
          .order("id", { ascending: true })
          .range(desde, desde + PAGINA_LEADS - 1),
        "leer los negocios para sumar a la prospección"
      ) ?? [];
    if (leads.length === 0) break;
    const ya = exigir(
      await supabase.from("campaign_contacts").select("contact_id").in("contact_id", leads.map((l) => l.contact_id)),
      "leer quiénes ya están en una campaña"
    );
    const yaCargados = new Set((ya ?? []).map((a) => a.contact_id));
    fresh.push(...leads.filter((l) => !yaCargados.has(l.contact_id)).slice(0, TANDA_PROSPECCION - fresh.length));
    if (leads.length < PAGINA_LEADS) break;
  }
  if (fresh.length === 0) return 0;

  const { error } = await supabase.from("campaign_contacts").insert(
    fresh.map((l) => ({
      campaign_id: campaign.id,
      contact_id: l.contact_id,
      status: "pendiente",
      priority: l.priority === "alta" ? 0 : 1,
    }))
  );
  if (error) throw new Error(`No se pudieron sumar negocios a la prospección automática: ${error.message}`);
  return fresh.length;
}
