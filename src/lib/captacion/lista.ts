/**
 * A6 (plan del 27/11): lecturas de Contactos → Captados, en el servidor con la
 * clave de servicio. Todo filtra por rubro: nada de un perfil se ve desde otro.
 * Si la migración 0670 todavía no está aplicada, se lee lo que hay y se avisa.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import {
  elegirLlamada,
  estadoLlamada,
  eventoVigente,
  necesitaRevision,
  ordenarCaptados,
  type CitaLlamada,
  type EstadoLlamada,
} from "@/lib/captacion/lista-reglas";

export const TAMANO_PAGINA_CAPTADOS = 50;
/** Tope de captados viejos que se revisan por pantalla (los más nuevos primero). */
export const TOPE_REVISION = 200;
/** Captados del perfil que se leen para armar la revisión (con o sin evento). */
export const TOPE_LECTURA_REVISION = 1000;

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
  /** Ya se le pasó al profesional: si pasa a Interesado sigue derivado, pero no cuenta en «Derivados». */
  derivado: boolean;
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
    .select("id, contact_id, conversation_id, area, captured_at, post_derivation_state, derivation_state, contacts!inner(full_name)", { count: "exact" })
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
        llamada: estadoLlamada(elegirLlamada(llamadas.get(o.id) ?? []), o.post_derivation_state ?? null, o.derivation_state === "derivado"),
        derivado: o.derivation_state === "derivado",
      };
    });
    return { filas: ordenarCaptados(filas), total: count ?? filas.length, migrada, error: null };
  } catch (e) {
    return { filas: [], total: 0, migrada: true, error: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * Captados viejos y lo ya decidido, para «Deshacer». Se arma desde las personas captadas
 * del perfil (no desde los eventos): así aparecen también las que quedaron captadas sin
 * evento (antes de los eventos o por la limpieza). Pendiente = sin evento vigente, o con
 * evento sin prueba guardada y sin decisión del dueño.
 */
export async function listarRevision(rubroId: string): Promise<{ pendientes: FilaCaptado[]; revisadas: FilaRevisada[]; migrada: boolean; error: string | null }> {
  const s = createAdminClient();
  const op = await (s.from("opportunities") as any)
    .select(
      "id, rubro_id, contact_id, conversation_id, area, captured_at, capture_reason, post_derivation_state, derivation_state, contacts(full_name), capture_events(id, evidence, call_quote, basis, actor, created_at, revoked_at)"
    )
    .eq("rubro_id", rubroId)
    .eq("capture_state", "captado")
    .order("captured_at", { ascending: false, nullsFirst: false })
    .order("id", { ascending: true })
    .limit(TOPE_LECTURA_REVISION);
  if (op.error) {
    if (faltaColumna(op.error)) return { pendientes: [], revisadas: [], migrada: false, error: null };
    return { pendientes: [], revisadas: [], migrada: true, error: String(op.error.message ?? op.error) };
  }
  const opps = ((op.data ?? []) as any[]).filter((o) => o.rubro_id === rubroId);
  const rev = await (s.from("captados_revisiones") as any)
    .select("id, opportunity_id, capture_event_id, decision, created_at, opportunities!inner(rubro_id, contacts(full_name))")
    .eq("rubro_id", rubroId)
    .eq("opportunities.rubro_id", rubroId)
    .is("deshecho_at", null)
    .order("created_at", { ascending: false })
    .limit(TOPE_REVISION);
  if (rev.error) return { pendientes: [], revisadas: [], migrada: !faltaColumna(rev.error), error: faltaColumna(rev.error) ? null : String(rev.error.message ?? rev.error) };
  const revisadas = (rev.data ?? []) as any[];
  const yaDecididos = new Set<string>(revisadas.map((r) => r.capture_event_id));
  const aRevisar = opps
    .map((o) => ({ o, e: eventoVigente((o.capture_events ?? []) as any[]) as any }))
    .filter(({ e }) => necesitaRevision(e, yaDecididos))
    .slice(0, TOPE_REVISION);
  const llamadas = await llamadasDe(s, aRevisar.map(({ o }) => o.id));
  const pendientes = aRevisar.map(({ o, e }): FilaCaptado => ({
    id: o.id,
    contactId: o.contact_id ?? null,
    conversationId: o.conversation_id ?? null,
    nombre: o.contacts?.full_name?.trim() || "Sin nombre",
    area: o.area ?? null,
    capturadoEn: o.captured_at ?? e?.created_at ?? null,
    cita: e?.call_quote ?? null,
    // Sin evento, lo único que quedó anotado es el motivo de la captación.
    evidencia: e?.evidence ?? o.capture_reason ?? null,
    basis: e?.basis ?? null,
    actor: e?.actor ?? null,
    llamada: estadoLlamada(elegirLlamada(llamadas.get(o.id) ?? []), o.post_derivation_state ?? null, o.derivation_state === "derivado"),
    derivado: o.derivation_state === "derivado",
  }));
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

/**
 * Cifra de cada pestaña de Captados (ola 2, 20/12). Una cifra que no se pudo leer queda en null: la pestaña
 * se muestra sin número, nunca con un cero inventado. Todo filtra por rubro.
 */
export async function contarPestanas(rubroId: string): Promise<Record<"captados" | "revisar" | "interesados", number | null>> {
  const s = createAdminClient();
  const contar = async (consulta: any): Promise<number | null> => {
    try {
      const { count, error } = await consulta;
      return error ? null : (count ?? 0);
    } catch {
      return null;
    }
  };
  const [captados, interesados, revision] = await Promise.all([
    // Mismo cruce con contacts que las listas (contacts!inner), para que la cifra y la lista coincidan.
    contar((s.from("opportunities") as any).select("id, contacts!inner(id)", { count: "exact", head: true }).eq("rubro_id", rubroId).eq("capture_state", "captado")),
    contar(
      (s.from("opportunities") as any)
        .select("id, contacts!inner(id)", { count: "exact", head: true })
        .eq("rubro_id", rubroId)
        .eq("interest_state", "interesado")
        .neq("capture_state", "captado")
        .neq("capture_state", "perdido")
    ),
    listarRevision(rubroId).then((r) => (r.error || !r.migrada ? null : r.pendientes.length)).catch(() => null),
  ]);
  return { captados, revisar: revision, interesados };
}

/** Quién cerró cada captación: el rol por oportunidad y si la base dejó leerlo. */
export interface CierresDeCaptacion {
  /** Falso si la base falló: la pantalla dice «No se pudo leer quién cerró», no «Sin identificar». */
  leido: boolean;
  actores: Map<string, string>;
}

/**
 * Quién cerró cada captación (19/12): solo el rol del evento vigente (`ia`, `operador` o
 * `sistema`), nunca el texto de la prueba. Del rubro pedido y nada más (rubros separados). Si la
 * base falla, el error queda registrado y vuelve `leido: false`, para que la pantalla avise que no
 * se pudo leer en vez de mostrar «Sin identificar» como si el CRM no tuviera el dato. `cliente` es
 * para las pruebas; en el panel se usa la clave de servicio.
 */
export async function responsablesDeCaptacion(rubroId: string, ids: string[], cliente?: { from(tabla: string): unknown }): Promise<CierresDeCaptacion> {
  const actores = new Map<string, string>();
  if (!rubroId || !ids.length) return { leido: true, actores };
  try {
    const s: { from(tabla: string): unknown } = cliente ?? createAdminClient();
    const consulta = () => (s.from("capture_events") as any).select("opportunity_id, actor").eq("rubro_id", rubroId).in("opportunity_id", ids);
    let resultado = await consulta().is("revoked_at", null);
    // Antes de la 0670 había un evento único por oportunidad y no existía la columna revoked_at.
    if (resultado.error && faltaColumna(resultado.error) && /revoked_at/i.test(String(resultado.error.message ?? ""))) resultado = await consulta();
    if (resultado.error) throw new Error(String(resultado.error.message ?? resultado.error));
    for (const e of (resultado.data ?? []) as { opportunity_id: string; actor: string }[]) actores.set(e.opportunity_id, e.actor);
    return { leido: true, actores };
  } catch (e) {
    // Solo el mensaje de la base: ni nombres ni frases de las personas.
    console.error("[captacion] No se pudo leer quién cerró cada captación:", e instanceof Error ? e.message : e);
    return { leido: false, actores: new Map() };
  }
}
