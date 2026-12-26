/**
 * Lectura de la cartera (reorganización 2, 18/10). Solo lectura: no cambia
 * estados ni envía nada. Los grupos de oportunidades cuentan y listan con
 * los mismos indicadores que sus listas completas (`/oportunidades`).
 */
import { personasQueEscribieron } from "@/lib/estadisticas-personas";
import { createAdminClient } from "@/lib/supabase/admin";
import { cifrasIncompletas } from "@/lib/cifras/anterior";
import { crearMemoriaCorta } from "@/lib/cifras/memoria";
import { getCampaignMetrics } from "@/lib/campaign-metrics";
import { conTope } from "@/lib/cifras/memoria";
import { contarIndicadorCompartido } from "@/lib/cifras/conteos";
import { contarIndicador, indicadorPorClave, listarIndicador } from "@/lib/indicadores";
import { estadoCorto } from "@/lib/inicio";
import { VISTAS_CARTERA, cuandoCorto, inicioDeSemana, type FiltroCitas, type GrupoCartera, type VistaCartera } from "@/lib/cartera";

export interface FichaCartera {
  id: string;
  contactId: string | null;
  conversationId: string | null;
  nombre: string;
  telefono: string | null;
  estado: string;
  actividad: string | null;
  cita: { inicio: string; fase2: boolean; reagendada: boolean } | null;
  area: string | null;
  /** 13/11 · una frase que explica por qué está en este grupo (interés, motivo de la caída, próximo paso). */
  detalle?: string | null;
  /** Puntaje de interés 0-100, si se calculó. */
  interes?: number | null;
}

export const AREAS_DE_PERFIL: Record<string, string[]> = {
  juridico: ["civil", "penal"],
  agencia_0km: ["agencia_0km"],
  coberturas_medicas: ["coberturas_medicas"],
  marketing: ["marketing"],
};

async function leerCitas(rubroId: string, areas: string[], filtro: FiltroCitas, limite: number) {
  const s = createAdminClient();
  const ahora = new Date();
  let q: any = s
    .from("appointments")
    .select("*, contacts(full_name, phone)")
    .in("area", areas)
    .neq("status", "cancelada")
    .order("starts_at", { ascending: true })
    .limit(limite);
  if (filtro === "reagendadas") q = q.not("reschedule_of", "is", null).gte("starts_at", new Date(ahora.getTime() - 7 * 24 * 3600 * 1000).toISOString());
  else q = q.gte("starts_at", ahora.toISOString());
  if (filtro === "fase2") q = q.eq("kind", "ia");
  const { data, error } = await q;
  if (error) return { filas: [] as any[], error: String(error.message ?? error) };
  let filas = (data ?? []) as any[];
  if (filtro === "proximas_sin_derivar" && filas.length) {
    const ids = Array.from(new Set(filas.map((c) => c.contact_id).filter(Boolean)));
    const { data: derivados } = await s.from("opportunities").select("contact_id").eq("rubro_id", rubroId).eq("derivation_state", "derivado").in("contact_id", ids);
    const fuera = new Set(((derivados ?? []) as any[]).map((d) => d.contact_id));
    filas = filas.filter((c) => !fuera.has(c.contact_id));
  }
  return { filas, error: null as string | null };
}

/** Frase de cada ficha según el grupo en el que aparece (13/11). Pura. */
export function detalleDeFicha(indicador: string, o: { interest_reason?: string | null; followup_reason?: string | null; followup_next_at?: string | null; posible_captacion_reason?: string | null; capture_reason?: string | null }): string | null {
  if (indicador === "piden_persona") return o.interest_reason ?? null;
  if (indicador === "posible_captacion") return o.posible_captacion_reason ?? null;
  if (indicador === "seguimiento_caido") return o.followup_reason ?? "Dejó de responder";
  if (indicador === "dejaron_de_responder") {
    if (o.followup_next_at) return `El próximo mensaje sale ${cuandoCorto(o.followup_next_at)}`;
    return o.followup_reason ?? "En el plazo del seguimiento";
  }
  if (indicador === "perdido_comercial") return o.capture_reason ?? null;
  return null;
}

const LIMITE_CONTEO_CITAS = 500;

export async function contarGrupo(rubroId: string, areas: string[], g: GrupoCartera): Promise<number | null> {
  // 11/12 (velocidad): solo la cantidad, guardada 30 s y compartida entre instancias (sin nombres).
  if (g.fuente.tipo === "oportunidades") return contarIndicadorCompartido(rubroId, g.fuente.indicador);
  const r = await leerCitas(rubroId, areas, g.fuente.filtro, LIMITE_CONTEO_CITAS);
  return r.error ? null : r.filas.length;
}

const TOPE_CONTEOS_MS = 3_000;

export async function contarVista(rubroId: string, areas: string[], vista: VistaCartera): Promise<Record<string, number | null>> {
  const grupos = VISTAS_CARTERA[vista].grupos;
  // 26/12: con la base ocupada la pantalla no espera los conteos; los que no llegan salen «—» (la lectura sigue y queda guardada).
  const valores = await Promise.all(grupos.map((g) => conTope(contarGrupo(rubroId, areas, g), TOPE_CONTEOS_MS, null)));
  return Object.fromEntries(grupos.map((g, i) => [g.clave, valores[i]]));
}

export async function listarGrupo(rubroId: string, areas: string[], g: GrupoCartera, limite = 24): Promise<{ fichas: FichaCartera[]; error: string | null }> {
  if (g.fuente.tipo === "oportunidades") {
    const ind = indicadorPorClave(g.fuente.indicador);
    if (!ind) return { fichas: [], error: "Lista desconocida" };
    const clave = g.fuente.indicador;
    const r = await listarIndicador(rubroId, ind);
    const filas = r.filas.slice(0, limite);
    // Cita próxima de cada uno (si tiene).
    const ids = filas.map((f: any) => f.contact_id).filter(Boolean);
    const { data: citas } = ids.length
      ? await createAdminClient().from("appointments").select("contact_id, starts_at, kind, reschedule_of, status").in("contact_id", ids).gte("starts_at", new Date().toISOString()).neq("status", "cancelada").order("starts_at", { ascending: true })
      : { data: [] as any[] };
    const citaDe = new Map<string, any>();
    for (const c of (citas ?? []) as any[]) if (!citaDe.has(c.contact_id)) citaDe.set(c.contact_id, c);
    return {
      error: r.error,
      fichas: filas.map((o: any) => {
        const c = citaDe.get(o.contact_id);
        return {
          id: o.id,
          contactId: o.contact_id ?? null,
          conversationId: o.conversation_id ?? null,
          nombre: o.contacts?.full_name ?? "Sin nombre",
          telefono: o.contacts?.phone ?? null,
          estado: estadoCorto(o).texto,
          actividad: o.last_inbound_at ?? o.updated_at ?? null,
          cita: c ? { inicio: c.starts_at, fase2: c.kind === "ia", reagendada: !!c.reschedule_of } : null,
          area: o.area ?? null,
          detalle: detalleDeFicha(clave, o),
          interes: clave === "piden_persona" ? (o.interest_score ?? null) : null,
        };
      }),
    };
  }
  const r = await leerCitas(rubroId, areas, g.fuente.filtro, limite);
  return {
    error: r.error,
    fichas: r.filas.map((c: any) => ({
      id: c.id,
      contactId: c.contact_id ?? null,
      conversationId: c.conversation_id ?? null,
      nombre: c.contacts?.full_name ?? "Sin nombre",
      telefono: c.contacts?.phone ?? null,
      estado: c.kind === "ia" ? "Fase 2 con la IA" : c.reschedule_of ? "Cita reagendada" : c.consultation_type ?? "Cita",
      actividad: c.created_at ?? null,
      cita: { inicio: c.starts_at, fase2: c.kind === "ia", reagendada: !!c.reschedule_of },
      area: c.area ?? null,
    })),
  };
}

/** Quejas y pedidos de no contacto (se muestran aparte, chicos). */
export async function contarDetenidos(rubroId: string): Promise<number | null> {
  const ind = indicadorPorClave("detencion_reciente");
  return ind ? (await contarIndicador(rubroId, ind)).count : null;
}

export interface ResumenCifras {
  /**
   * 22/10: lo que está trabajando el perfil. Si hay una campaña enviando, esa
   * campaña (con su base); si no, lo más reciente entre la última campaña y
   * la última base cargada. 24/12: en las cifras, null = no se pudo leer; un 0 es de verdad.
   */
  ultimaBase: {
    nombre: string;
    fecha: string;
    cargados: number | null;
    contactados: number | null;
    respondieron: number | null;
    captados: number | null;
    tipo?: "campana" | "base";
    /** Estado de la campaña (en_curso, pausada, finalizada…). */
    estado?: string | null;
    /** Base de la campaña, si se conoce. */
    base?: string | null;
    campanaId?: string | null;
  } | null;
  /** 24/12: true = `ultimaBase` es null porque falló la lectura, no porque no haya bases ni campañas. */
  ultimaBaseSinLeer: boolean;
  /** respuestas = personas distintas que escribieron (24/10; antes, mensajes). */
  semana: { desde: string; respuestas: number | null; captados: number | null; citas: number | null; derivados: number | null };
}

/** Cifras chicas del Inicio: la última base cargada y la semana en curso. */
// 25/12: se vacía junto con las demás cifras al derivar o responder, y una lectura incompleta dura unos segundos, no el minuto.
const memoriaResumen = crearMemoriaCorta<ResumenCifras>(60_000, Date.now, { deCifras: true });

/**
 * «Esta semana» de un perfil con memoria de 60 s por instancia (05/12, velocidad): la portada de Perfiles, su
 * sondeo y Activos piden lo mismo en segundos. Son cantidades y nombres de bases o campañas, sin personas.
 */
export function resumenCifrasConMemoria(rubroId: string, areas: string[]): Promise<ResumenCifras> {
  const clave = `${rubroId}|${areas.join(",")}`;
  return memoriaResumen.leer(clave, () =>
    resumenCifras(rubroId, areas).then((c) => {
      if (cifrasIncompletas(c)) memoriaResumen.acortar(clave, 5_000);
      return c;
    })
  );
}

export async function resumenCifras(rubroId: string, areas: string[], ahora = new Date()): Promise<ResumenCifras> {
  const s = createAdminClient();
  const desde = inicioDeSemana(ahora).toISOString();
  const cuenta = async (q: any) => {
    const { count, error } = await q;
    return error ? null : count ?? 0;
  };
  // 15/11: las campañas se piden en la misma tanda (antes, recién al terminar las cifras de la semana).
  const [{ data: base, error: errorBase }, respuestas, captados, citas, derivados, { data: camps, error: errorCamps }] = await Promise.all([
    // 20/10: la última base con contactos nuevos (un archivo repetido queda con 0 y no cuenta).
    s.from("imported_bases").select("id, name, file_name, created_at, created_rows, total_rows").in("area", areas).is("archived_at", null).gt("created_rows", 0).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    // 24/10: personas que escribieron (no mensajes).
    personasQueEscribieron(areas, desde),
    cuenta(s.from("opportunities").select("id", { count: "exact", head: true }).eq("rubro_id", rubroId).eq("capture_state", "captado").gte("captured_at", desde)),
    cuenta(s.from("appointments").select("id", { count: "exact", head: true }).in("area", areas).gte("created_at", desde).neq("status", "cancelada")),
    cuenta(s.from("opportunities").select("id", { count: "exact", head: true }).eq("rubro_id", rubroId).eq("derivation_state", "derivado").gte("derived_at", desde)),
    // Campaña enviando (o la última campaña, si es más nueva que la última base).
    s.from("campaigns").select("id, name, status, started_at, created_at").in("area", areas).is("archived_at", null).not("started_at", "is", null).order("started_at", { ascending: false }).limit(10),
  ]);
  let ultimaBase: ResumenCifras["ultimaBase"] = null;
  const lista = (camps ?? []) as { id: string; name: string; status: string; started_at: string; created_at: string }[];
  const camp = lista.find((c) => c.status === "en_curso") ?? lista[0] ?? null;
  // 24/12: sin las campañas (o sin la base, si no hay una enviando) no se sabe cuál es la última: no se afirma nada.
  const ultimaBaseSinLeer = !!errorCamps || (!!errorBase && camp?.status !== "en_curso");
  if (ultimaBaseSinLeer) return { ultimaBase, ultimaBaseSinLeer, semana: { desde, respuestas, captados, citas, derivados } };
  const usarCampana = !!camp && (camp.status === "en_curso" || !base || new Date(camp.started_at) >= new Date((base as any).created_at));
  if (camp && usarCampana) {
    // 20/12 (ola 1, velocidad): el nombre de la base sale en la misma tanda que las cifras de la campaña
    // (contacto de ejemplo y, con él, su base, encadenados). Antes era una tercera espera en serie.
    const [m, nombreBase] = await Promise.all([
      // 11/12 noche (C7): por la caché de 60 s (antes, cálculo directo en cada carga de la cartera).
      getCampaignMetrics(camp.id),
      (async (): Promise<string | null> => {
        const { data: fila } = await s.from("campaign_contacts").select("contact_id").eq("campaign_id", camp.id).limit(1).maybeSingle();
        const contactoEj = (fila as any)?.contact_id as string | undefined;
        if (!contactoEj) return null;
        const { data: o } = await s.from("opportunities").select("imported_base_id, imported_bases(name, file_name)").eq("contact_id", contactoEj).not("imported_base_id", "is", null).limit(1).maybeSingle();
        return ((o as any)?.imported_bases?.name || (o as any)?.imported_bases?.file_name) ?? null;
      })(),
    ]);
    ultimaBase = {
      nombre: camp.name || "Campaña sin nombre",
      fecha: camp.started_at ?? camp.created_at,
      cargados: m?.prospectos ?? null,
      contactados: m?.enviados ?? null,
      respondieron: m?.personas_responden ?? null,
      captados: m?.cierres ?? null,
      tipo: "campana",
      estado: camp.status,
      base: nombreBase,
      campanaId: camp.id,
    };
    return { ultimaBase, ultimaBaseSinLeer, semana: { desde, respuestas, captados, citas, derivados } };
  }
  if (base) {
    const b: any = base;
    const deBase = () => s.from("opportunities").select("id", { count: "exact", head: true }).eq("rubro_id", rubroId).eq("imported_base_id", b.id);
    const [cargados, contactados, respondieron, capt] = await Promise.all([
      cuenta(deBase()),
      cuenta(deBase().neq("contact_state", "sin_contactar")),
      cuenta(deBase().eq("contact_state", "respondio")),
      cuenta(deBase().eq("capture_state", "captado")),
    ]);
    ultimaBase = {
      nombre: b.name || b.file_name || "Base sin nombre",
      fecha: b.created_at,
      cargados: cargados ?? b.created_rows ?? null,
      contactados,
      respondieron,
      captados: capt,
      tipo: "base",
    };
  }
  return { ultimaBase, ultimaBaseSinLeer, semana: { desde, respuestas, captados, citas, derivados } };
}
