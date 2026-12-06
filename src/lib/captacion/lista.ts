/**
 * A6 (plan del 27/11): lecturas de Contactos → Captados, en el servidor con la
 * clave de servicio. Todo filtra por rubro: nada de un perfil se ve desde otro.
 * Si la migración 0670 todavía no está aplicada, se lee lo que hay y se avisa.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { elegirLlamada, esCaptadoViejo, estadoLlamada, ordenarCaptados, type CitaLlamada, type EstadoLlamada } from "@/lib/captacion/lista-reglas";

export const TAMANO_PAGINA_CAPTADOS = 50;
/** Tope de captados viejos que se revisan por pantalla (los más nuevos primero). */
export const TOPE_REVISION = 200;

export interface FilaCaptado {
  id: string;
  contactId: string | null;
  conversationId: string | null;
  nombre: string;
  area: string | null;
  capturadoEn: string | null;
  cita: string | null;
  evidencia: string | null;
  basis: string | null;
  actor: string | null;
  llamada: EstadoLlamada;
}

export interface FilaRevisada {
  revisionId: string;
  opportunityId: string;
  nombre: string;
  decision: "interesado" | "confirmado";
  decididoEn: string;
}

export interface FilaInteresado {
  id: string;
  contactId: string | null;
  conversationId: string | null;
  nombre: string;
  area: string | null;
  motivo: string | null;
  desde: string | null;
}

type Admin = ReturnType<typeof createAdminClient>;

function faltaColumna(error: any): boolean {
  const m = String(error?.message ?? error ?? "");
  return /column .* does not exist|could not find .* column|schema cache|does not exist/i.test(m);
}

async function eventosVigentes(s: Admin, rubroId: string, oppIds: string[]) {
  if (!oppIds.length) return { porOpp: new Map<string, any>(), migrada: true };
  const conNuevas = await (s.from("capture_events") as any)
    .select("id, opportunity_id, evidence, call_quote, basis, actor, created_at, revoked_at")
    .eq("rubro_id", rubroId)
    .in("opportunity_id", oppIds)
    .is("revoked_at", null);
  if (!conNuevas.error) return { porOpp: new Map<string, any>((conNuevas.data ?? []).map((e: any) => [e.opportunity_id, e])), migrada: true };
  if (!faltaColumna(conNuevas.error)) throw new Error(String(conNuevas.error.message ?? conNuevas.error));
  const viejas = await (s.from("capture_events") as any).select("id, opportunity_id, evidence, actor, created_at").eq("rubro_id", rubroId).in("opportunity_id", oppIds);
  if (viejas.error) throw new Error(String(viejas.error.message ?? viejas.error));
  return { porOpp: new Map<string, any>((viejas.data ?? []).map((e: any) => [e.opportunity_id, e])), migrada: false };
}

async function llamadasDe(s: Admin, oppIds: string[]) {
  const porOpp = new Map<string, CitaLlamada[]>();
  if (!oppIds.length) return porOpp;
  const { data } = await (s.from("appointments") as any).select("opportunity_id, status, llamada_estado, starts_at").eq("kind", "llamada").in("opportunity_id", oppIds);
  for (const c of (data ?? []) as any[]) {
    const l = porOpp.get(c.opportunity_id) ?? [];
    l.push(c);
    porOpp.set(c.opportunity_id, l);
  }
  return porOpp;
}

/** La lista única de captados del perfil, lo más nuevo arriba, con prueba y estado de la llamada. */
export async function listarCaptados(rubroId: string, pagina = 1): Promise<{ filas: FilaCaptado[]; total: number; migrada: boolean; error: string | null }> {
  const s = createAdminClient();
  const from = (Math.max(1, pagina) - 1) * TAMANO_PAGINA_CAPTADOS;
  const { data, count, error } = await (s.from("opportunities") as any)
    .select("id, contact_id, conversation_id, area, captured_at, post_derivation_state, contacts!inner(full_name)", { count: "exact" })
    .eq("rubro_id", rubroId)
    .eq("capture_state", "captado")
    .order("captured_at", { ascending: false, nullsFirst: false })
    .order("id", { ascending: true })
    .range(from, from + TAMANO_PAGINA_CAPTADOS - 1);
  if (error) return { filas: [], total: 0, migrada: true, error: String(error.message ?? error) };
  const opps = (data ?? []) as any[];
  const ids = opps.map((o) => o.id);
  try {
    const [{ porOpp: eventos, migrada }, llamadas] = await Promise.all([eventosVigentes(s, rubroId, ids), llamadasDe(s, ids)]);
    const filas = opps.map((o): FilaCaptado => {
      const ev = eventos.get(o.id);
      return {
        id: o.id,
        contactId: o.contact_id ?? null,
        conversationId: o.conversation_id ?? null,
        nombre: o.contacts?.full_name?.trim() || "Sin nombre",
        area: o.area ?? null,
        capturadoEn: o.captured_at ?? ev?.created_at ?? null,
        cita: ev?.call_quote ?? null,
        evidencia: ev?.evidence ?? null,
        basis: ev?.basis ?? null,
        actor: ev?.actor ?? null,
        llamada: estadoLlamada(elegirLlamada(llamadas.get(o.id) ?? []), o.post_derivation_state ?? null),
      };
    });
    return { filas: ordenarCaptados(filas), total: count ?? filas.length, migrada, error: null };
  } catch (e) {
    return { filas: [], total: 0, migrada: true, error: e instanceof Error ? e.message : String(e) };
  }
}

/** Captados viejos (sin prueba guardada y sin decisión) y lo ya decidido, para «Deshacer». */
export async function listarRevision(rubroId: string): Promise<{ pendientes: FilaCaptado[]; revisadas: FilaRevisada[]; migrada: boolean; error: string | null }> {
  const s = createAdminClient();
  const ev = await (s.from("capture_events") as any)
    .select("id, opportunity_id, evidence, call_quote, basis, actor, created_at, revoked_at, opportunities!inner(id, rubro_id, capture_state, contact_id, conversation_id, area, captured_at, post_derivation_state, contacts(full_name))")
    .eq("rubro_id", rubroId)
    .eq("opportunities.rubro_id", rubroId)
    .eq("opportunities.capture_state", "captado")
    .is("revoked_at", null)
    .is("basis", null)
    .order("created_at", { ascending: false })
    .limit(TOPE_REVISION);
  if (ev.error) {
    if (faltaColumna(ev.error)) return { pendientes: [], revisadas: [], migrada: false, error: null };
    return { pendientes: [], revisadas: [], migrada: true, error: String(ev.error.message ?? ev.error) };
  }
  const eventos = (ev.data ?? []) as any[];
  const rev = await (s.from("captados_revisiones") as any)
    .select("id, opportunity_id, capture_event_id, decision, created_at, opportunities!inner(rubro_id, contacts(full_name))")
    .eq("rubro_id", rubroId)
    .eq("opportunities.rubro_id", rubroId)
    .is("deshecho_at", null)
    .order("created_at", { ascending: false })
    .limit(TOPE_REVISION);
  if (rev.error) return { pendientes: [], revisadas: [], migrada: !faltaColumna(rev.error), error: faltaColumna(rev.error) ? null : String(rev.error.message ?? rev.error) };
  const revisadas = (rev.data ?? []) as any[];
  const yaDecididos = new Set(revisadas.map((r) => r.capture_event_id));
  const ids = eventos.map((e) => e.opportunity_id);
  const llamadas = await llamadasDe(s, ids);
  const pendientes = eventos
    .filter((e) => esCaptadoViejo(e, yaDecididos.has(e.id)))
    .map((e): FilaCaptado => {
      const o = e.opportunities ?? {};
      return {
        id: e.opportunity_id,
        contactId: o.contact_id ?? null,
        conversationId: o.conversation_id ?? null,
        nombre: o.contacts?.full_name?.trim() || "Sin nombre",
        area: o.area ?? null,
        capturadoEn: o.captured_at ?? e.created_at ?? null,
        cita: e.call_quote ?? null,
        evidencia: e.evidence ?? null,
        basis: e.basis ?? null,
        actor: e.actor ?? null,
        llamada: estadoLlamada(elegirLlamada(llamadas.get(e.opportunity_id) ?? []), o.post_derivation_state ?? null),
      };
    });
  return {
    pendientes: ordenarCaptados(pendientes),
    revisadas: revisadas.map((r) => ({
      revisionId: r.id,
      opportunityId: r.opportunity_id,
      nombre: r.opportunities?.contacts?.full_name?.trim() || "Sin nombre",
      decision: r.decision,
      decididoEn: r.created_at,
    })),
    migrada: true,
    error: null,
  };
}

/** Personas en «Interesado» del perfil (pidieron presupuesto o pasaron desde la revisión). */
export async function listarInteresados(rubroId: string, pagina = 1): Promise<{ filas: FilaInteresado[]; total: number; migrada: boolean; error: string | null }> {
  const s = createAdminClient();
  const from = (Math.max(1, pagina) - 1) * TAMANO_PAGINA_CAPTADOS;
  const { data, count, error } = await (s.from("opportunities") as any)
    .select("id, contact_id, conversation_id, area, interest_state_reason, interest_at, contacts!inner(full_name)", { count: "exact" })
    .eq("rubro_id", rubroId)
    .eq("interest_state", "interesado")
    .neq("capture_state", "captado")
    .neq("capture_state", "perdido")
    .order("interest_at", { ascending: false, nullsFirst: false })
    .order("id", { ascending: true })
    .range(from, from + TAMANO_PAGINA_CAPTADOS - 1);
  if (error) {
    if (faltaColumna(error)) return { filas: [], total: 0, migrada: false, error: null };
    return { filas: [], total: 0, migrada: true, error: String(error.message ?? error) };
  }
  const filas = ((data ?? []) as any[]).map((o) => ({
    id: o.id,
    contactId: o.contact_id ?? null,
    conversationId: o.conversation_id ?? null,
    nombre: o.contacts?.full_name?.trim() || "Sin nombre",
    area: o.area ?? null,
    motivo: o.interest_state_reason ?? null,
    desde: o.interest_at ?? null,
  }));
  return { filas, total: count ?? filas.length, migrada: true, error: null };
}
