/**
 * Grupo Seguimiento de Chats (25/12, plano 04 · 3.1): una fila por compromiso, de tres fuentes. `armarSeguimiento`
 * es pura y recibe `ahora`; `leerSeguimiento` lee. Una fuente en `null` no se pudo leer: las otras se muestran igual
 * y `sinLeer` la nombra.
 */
import { taparDatosPersonales } from "@/lib/bandeja-claude";
import { AREAS_DE_PERFIL } from "@/lib/cartera-servidor";
import { recortar } from "@/lib/cerebro/anillo";
import { leerTodasLasPaginas, type PaginaLeida } from "@/lib/cifras/paginar";
import { listaDeChats } from "@/lib/hoy/piden-persona";
import type { SlugPerfil } from "@/lib/marca";
import { conVolver, fichaDe } from "@/lib/navegacion";
import { rutaDePerfil } from "@/lib/perfil-ruta";
import { finDelDiaAR } from "@/lib/recordatorios/reglas";
import { SIN_TABLA, recordatoriosPendientesDelPerfil, type RecordatorioPendiente } from "@/lib/recordatorios/servidor";
import { RUBRO_IDS } from "@/lib/rubros";
import { FOLLOWUP_TASK_STATUS_LABEL } from "@/lib/seguimiento/circuito";
import { createAdminClient } from "@/lib/supabase/admin";
import { armarDireccion } from "./direccion";
import { COLUMNA_AVISOS, COLUMNA_BAJAS, frenoDe, soloFrenos, type ConFreno, type Freno } from "./freno";
import { esPenal, type LecturaDeGrupo } from "./servidor-tipos";
import type { FilaGrupo, GrupoChats } from "./tipos";

/** En el orden en que se muestran. */
const TRAMOS = ["Para resolver", "Vencidos", "Hoy", "Próximos"] as const;
const DIAS_CITA_VIEJA = 30;
/** Más que esto en una sola fuente no es una lista de trabajo: se dice que no se pudo leer, no se recorta. */
const TOPE_FUENTE = 3000;

/** Texto libre para una fila: sin teléfonos, correos ni documentos, y corto. */
export function textoDeFila(texto: unknown, max = 140): string | null {
  return typeof texto === "string" ? recortar(taparDatosPersonales(texto), max) || null : null;
}

/** Hay contactos guardados con el teléfono como nombre: en la fila van como «Sin nombre». */
export function nombreDeFila(nombre: unknown): string {
  const n = textoDeFila(nombre, 80);
  return n && /\p{L}/u.test(n) ? n : "Sin nombre";
}

export const atiendeChat = (ia: boolean | null | undefined): FilaGrupo["atiende"] => (typeof ia === "boolean" ? (ia ? "asistente" : "vos") : null);

/** Un enlace que después vuelve a este grupo. */
export const conVueltaAlGrupo = (href: string, perfil: SlugPerfil, grupo: GrupoChats) => conVolver(href, armarDireccion({ grupo }, listaDeChats(perfil)));

type ConArea = { area?: string | null } | null;

/** El área del contacto de una fila leída, esté en la fila o en su chat. */
const areaDelContacto = (f: object): string | null | undefined => {
  const { contacts, conversations } = f as { contacts?: ConArea; conversations?: { contacts?: ConArea } | null };
  return (contacts ?? conversations?.contacts)?.area;
};

/** Lo que apunta a un contacto de otro negocio no se muestra ni cuenta. Sin contacto, queda. Avisa sin datos personales. */
export function soloDelNegocio<T extends object>(perfil: SlugPerfil, nombre: string, filas: T[], area: (f: T) => string | null | undefined = areaDelContacto): T[] {
  const propias = filas.filter((f) => {
    const a = area(f);
    return !a || AREAS_DE_PERFIL[perfil].includes(a);
  });
  if (propias.length < filas.length) console.error(`[chats] «${nombre}» de ${perfil}: ${filas.length - propias.length} sin mostrar, con el contacto en otro negocio.`);
  return propias;
}

/**
 * Lee una fuente entera, o `null`. Si entra algo mientras se piden las páginas, una fila puede venir dos veces: queda una.
 */
export async function leerFuente<T extends { id: string | number }>(perfil: SlugPerfil, nombre: string, pedir: (desde: number, hasta: number) => PromiseLike<PaginaLeida<T>>, tope = TOPE_FUENTE): Promise<T[] | null> {
  try {
    const { filas, completa } = await leerTodasLasPaginas<T>(pedir, { tope });
    if (!completa) throw new Error(`hay ${tope} filas o más`);
    return soloDelNegocio(perfil, nombre, [...new Map(filas.map((f) => [f.id, f])).values()]);
  } catch (error) {
    console.error(`[chats] No se pudo leer «${nombre}»:`, (error as { message?: string } | null)?.message ?? error);
    return null;
  }
}

interface ConChat {
  contacts: { full_name: string | null; area?: string | null; qualification_data: Record<string, unknown> | null } | null;
  conversations: { ai_enabled: boolean; area: string | null } | null;
}

export interface CitaAbierta extends ConChat {
  contacts: (NonNullable<ConChat["contacts"]> & NonNullable<ConFreno["contacts"]>) | null;
  opportunities?: Pick<ConFreno, "avisos"> | null;
  id: string;
  contact_id: string;
  conversation_id: string | null;
  opportunity_id: string | null;
  area: string;
  kind: string;
  status: string;
  llamada_estado: string | null;
  consultation_type: string | null;
  starts_at: string;
  ends_at: string;
}

export interface TareaParaResolver extends ConChat {
  id: string;
  contact_id: string;
  conversation_id: string;
  opportunity_id: string;
  status: string;
  status_reason: string | null;
  scheduled_at: string | null;
  updated_at: string;
}

export interface FuentesSeguimiento {
  recordatorios: RecordatorioPendiente[] | null;
  citas: CitaAbierta[] | null;
  tareas: TareaParaResolver[] | null;
}

/** Vence cuando pasó `fin`: una cita que está en curso todavía es de hoy. */
function tramoPorFecha(inicio: string, fin: string, ahora: Date): (typeof TRAMOS)[number] {
  if (Date.parse(fin) <= ahora.getTime()) return "Vencidos";
  return Date.parse(inicio) < finDelDiaAR(ahora).getTime() ? "Hoy" : "Próximos";
}

function filaDeRecordatorio(r: RecordatorioPendiente, ahora: Date): FilaGrupo {
  return {
    clave: `recordatorio:${r.id}`,
    contactId: r.contact_id,
    conversationId: r.conversation_id,
    oportunidadId: null,
    nombre: nombreDeFila(r.nombre),
    detalle: textoDeFila(r.texto),
    motivo: "Recordatorio",
    tramo: tramoPorFecha(r.vence_at, r.vence_at, ahora),
    desde: null,
    vence: r.vence_at,
    responsable: "vos",
    atiende: atiendeChat(r.ia),
    penal: r.penal,
    cantidad: null,
    accion: null,
    recordatorioId: r.id,
  };
}

/** La llamada sigue abierta hasta que alguien del equipo la confirme o la cancele, pero ya no está en pie. */
const LLAMADA_FRENADA: Record<Freno, string> = { baja: "Llamada: pidió que no le escriban", llamada: "Llamada: dijo que no la quiere" };

function filaDeCita(perfil: SlugPerfil, c: CitaAbierta, ahora: Date): FilaGrupo {
  const llamada = c.kind === "llamada";
  const freno = llamada ? frenoDe({ contacts: c.contacts, avisos: c.opportunities?.avisos }) : null;
  const confirmada = c.status === "confirmada" || c.llamada_estado === "confirmado";
  return {
    clave: `cita:${c.id}`,
    contactId: c.contact_id,
    conversationId: c.conversation_id,
    oportunidadId: c.opportunity_id,
    nombre: nombreDeFila(c.contacts?.full_name),
    // En una llamada el tipo dice siempre «Llamada al captado»: ya está en el motivo.
    detalle: llamada ? null : textoDeFila(c.consultation_type),
    motivo: freno ? LLAMADA_FRENADA[freno] : llamada ? (confirmada ? "Llamada confirmada" : "Llamada a confirmar") : "Cita",
    alerta: !!freno,
    tramo: tramoPorFecha(c.starts_at, c.ends_at, ahora),
    desde: null,
    vence: c.starts_at,
    responsable: freno ? "vos" : c.kind === "ia" ? "asistente" : "profesional",
    atiende: atiendeChat(c.conversations?.ai_enabled),
    penal: esPenal(c),
    cantidad: null,
    // Sin chat, la fila ya abre la ficha.
    accion: c.conversation_id ? { texto: "Ver ficha", href: conVueltaAlGrupo(fichaDe(c.contact_id, c.area), perfil, "seguimiento") } : null,
    recordatorioId: null,
  };
}

function filaDeTarea(perfil: SlugPerfil, t: TareaParaResolver, ahora: Date): FilaGrupo {
  // La hora de un conflicto ya no vale como vencimiento. Si quedó en el futuro tampoco sirve como «desde».
  const desde = t.scheduled_at && Date.parse(t.scheduled_at) <= ahora.getTime() ? t.scheduled_at : t.updated_at;
  return {
    clave: `seguimiento:${t.id}`,
    contactId: t.contact_id,
    conversationId: t.conversation_id,
    oportunidadId: t.opportunity_id,
    nombre: nombreDeFila(t.contacts?.full_name),
    detalle: textoDeFila(t.status_reason),
    motivo: FOLLOWUP_TASK_STATUS_LABEL[t.status] ?? t.status,
    tramo: "Para resolver",
    desde,
    vence: null,
    responsable: "vos",
    atiende: atiendeChat(t.conversations?.ai_enabled),
    penal: esPenal({ ...t, area: t.contacts?.area ?? null }),
    cantidad: null,
    accion: { texto: "Resolver", href: conVueltaAlGrupo(rutaDePerfil(perfil, "seguimiento"), perfil, "seguimiento") },
    recordatorioId: null,
  };
}

/** Para resolver, Vencidos, Hoy y Próximos; adentro, lo más viejo primero. Pura. */
export function armarSeguimiento(perfil: SlugPerfil, f: FuentesSeguimiento, ahora: Date): LecturaDeGrupo {
  const orden = (x: FilaGrupo) => TRAMOS.findIndex((t) => t === x.tramo);
  const fecha = (x: FilaGrupo) => Date.parse(x.vence ?? x.desde ?? "") || 0;
  const filas = [
    ...(f.tareas ?? []).map((t) => filaDeTarea(perfil, t, ahora)),
    ...(f.recordatorios ?? []).map((r) => filaDeRecordatorio(r, ahora)),
    ...(f.citas ?? []).map((c) => filaDeCita(perfil, c, ahora)),
  ].sort((a, b) => orden(a) - orden(b) || fecha(a) - fecha(b) || a.clave.localeCompare(b.clave));
  const sinLeer = [f.recordatorios ? null : "Recordatorios", f.citas ? null : "Citas y llamadas", f.tareas ? null : "Seguimientos para resolver"].filter((x): x is string => !!x);
  return { filas, sinLeer };
}

/** `null` = no se pudo leer. No suma a la cifra ni pide nada: es el renglón plegado del final. */
async function contarProgramados(rubroId: string): Promise<number | null> {
  try {
    const { count, error } = await createAdminClient().from("followup_tasks").select("id", { count: "exact", head: true }).eq("rubro_id", rubroId).in("status", ["programada", "enviando"]);
    return error ? null : count;
  } catch {
    return null;
  }
}

export async function leerSeguimiento(perfil: SlugPerfil, ahora: Date = new Date()): Promise<LecturaDeGrupo & { programadosDelAsistente: number | null }> {
  const s = createAdminClient();
  const rubroId = RUBRO_IDS[perfil];
  const citasDesde = new Date(ahora.getTime() - DIAS_CITA_VIEJA * 86_400_000).toISOString();
  const [recordatorios, citas, tareas, programadosDelAsistente] = await Promise.all([
    recordatoriosPendientesDelPerfil(rubroId),
    leerFuente<CitaAbierta>(perfil, "Citas y llamadas", (desde, hasta) =>
      soloFrenos(
        (s.from("appointments") as any).select(
          `id, contact_id, conversation_id, opportunity_id, area, kind, status, llamada_estado, consultation_type, starts_at, ends_at, contacts(full_name, area, qualification_data, ${COLUMNA_BAJAS}), conversations(ai_enabled, area), opportunities(${COLUMNA_AVISOS})`
        ),
        "opportunities."
      )
        .in("area", AREAS_DE_PERFIL[perfil])
        .in("status", ["pendiente", "confirmada"])
        .gte("starts_at", citasDesde)
        .order("starts_at", { ascending: true })
        .order("id", { ascending: true })
        .range(desde, hasta)
    ),
    leerFuente<TareaParaResolver>(perfil, "Seguimientos para resolver", (desde, hasta) =>
      (s.from("followup_tasks") as any)
        .select("id, contact_id, conversation_id, opportunity_id, status, status_reason, scheduled_at, updated_at, contacts(full_name, area, qualification_data), conversations(ai_enabled, area)")
        .eq("rubro_id", rubroId)
        .in("status", ["conflicto", "pendiente", "a_revisar", "fallida"])
        .is("resolved_at", null)
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(desde, hasta)
    ),
    contarProgramados(rubroId),
  ]);
  const propios = recordatorios === SIN_TABLA || !recordatorios ? null : soloDelNegocio(perfil, "Recordatorios", recordatorios, (r) => r.area);
  return { ...armarSeguimiento(perfil, { recordatorios: propios, citas, tareas }, ahora), programadosDelAsistente };
}
