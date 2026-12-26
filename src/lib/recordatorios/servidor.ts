import { createAdminClient } from "@/lib/supabase/admin";
import { esTablaFaltante } from "@/lib/base/falta-tabla";
import { esPenal } from "@/lib/chats/servidor-tipos";
import { leerTodasLasPaginas } from "@/lib/cifras/paginar";
import { TEXTO_RECORDATORIO_FORMULARIO } from "@/lib/landing-lead";
import { AREA_TO_RUBRO_ID, RUBRO_IDS } from "@/lib/rubros";
import type { SlugPerfil } from "@/lib/marca";
import { MENSAJE_MOTIVO, finDelDiaAR, motivoDeArchivo, posponer, proximoPorContacto, type OpcionPosponer, type OrigenRecordatorio } from "@/lib/recordatorios/reglas";

/**
 * Recordatorios por contacto (05/12, plan B2). Lectura y escritura con la clave de servicio; quien llama ya
 * comprobó la sesión. Rubros separados: cada operación recibe el perfil desde el que se pide y el servidor
 * comprueba que el contacto, el chat y el recordatorio sean de ese perfil. No se borra nada.
 */

export interface Recordatorio {
  id: string;
  rubro_id: string;
  contact_id: string;
  conversation_id: string | null;
  texto: string;
  vence_at: string;
  estado: "pendiente" | "hecho" | "archivado";
  pospuesto_veces: number;
  origen: OrigenRecordatorio;
}

export type RecordatorioConNombre = Recordatorio & { nombre: string | null };

const tabla = () => (createAdminClient() as any).from("recordatorios");
const CAMPOS = "id, rubro_id, contact_id, conversation_id, texto, vence_at, estado, pospuesto_veces, origen";

/** Texto para cuando el código llegó antes que la migración 0680 (11/12). */
export const MENSAJE_SIN_MIGRACION = "Falta aplicar la migración 0680 de la base: hasta entonces no se pueden anotar recordatorios. Nada se perdió.";

/** «Hoy» distingue «la tabla todavía no existe» de «no se pudo leer». */
export const SIN_TABLA = "sin-tabla" as const;

export class ErrorRecordatorio extends Error {
  constructor(
    mensaje: string,
    public estado = 400
  ) {
    super(mensaje);
  }
}

/** Crea un recordatorio, comprobando que el contacto (y el chat, si viene) sean del perfil pedido. */
export async function crearRecordatorio(e: { perfil: SlugPerfil; contactId: string; conversationId?: string | null; texto: string; vence: Date; origen: OrigenRecordatorio }): Promise<Recordatorio> {
  const s = createAdminClient();
  const rubroId = RUBRO_IDS[e.perfil];
  const { data: contacto } = await s.from("contacts").select("id, area").eq("id", e.contactId).maybeSingle();
  if (!contacto) throw new ErrorRecordatorio("No encontré ese contacto.", 404);
  if (AREA_TO_RUBRO_ID[(contacto as any).area] !== rubroId) throw new ErrorRecordatorio("Ese contacto es de otro perfil.", 403);
  if (e.conversationId) {
    const { data: chat } = await s.from("conversations").select("id, contact_id").eq("id", e.conversationId).maybeSingle();
    if (!chat || (chat as any).contact_id !== e.contactId) throw new ErrorRecordatorio("Ese chat no es de este contacto.", 403);
  }
  const { data, error } = await tabla()
    .insert({ rubro_id: rubroId, contact_id: e.contactId, conversation_id: e.conversationId ?? null, texto: e.texto, vence_at: e.vence.toISOString(), origen: e.origen })
    .select(CAMPOS)
    .single();
  if (error) throw esTablaFaltante(error) ? new ErrorRecordatorio(MENSAJE_SIN_MIGRACION, 503) : new ErrorRecordatorio("No se pudo guardar el recordatorio. Probá de nuevo en un rato.", 500);
  return data as Recordatorio;
}

/** Pendientes de un contacto (de ese perfil). */
export async function recordatoriosDelContacto(perfil: SlugPerfil, contactId: string): Promise<Recordatorio[]> {
  const { data, error } = await tabla().select(CAMPOS).eq("rubro_id", RUBRO_IDS[perfil]).eq("contact_id", contactId).eq("estado", "pendiente").order("vence_at", { ascending: true }).limit(20);
  if (error) throw esTablaFaltante(error) ? new ErrorRecordatorio(MENSAJE_SIN_MIGRACION, 503) : new ErrorRecordatorio("No se pudieron leer los recordatorios.", 500);
  return (data ?? []) as Recordatorio[];
}

/**
 * ¿Ya existe la tabla de recordatorios? (11/12). La ficha y el chat esconden «Anotar recordatorio» hasta que se
 * aplique la 0680: una función que se ve pero no anda confunde. Ante otro error, se muestra igual.
 */
export async function tablaRecordatoriosLista(): Promise<boolean> {
  try {
    const { error } = await tabla().select("id", { head: true, count: "exact" }).limit(1);
    return !esTablaFaltante(error);
  } catch {
    return true;
  }
}

/**
 * Pendientes del perfil que vencen hoy o ya vencieron, con el nombre del contacto. null = no se pudo leer;
 * SIN_TABLA = falta aplicar la 0680.
 * 25/12: son los 50 más viejos y, aparte, los del formulario web (los más nuevos primero, hasta 200), para que
 * los atrasados no los dejen afuera: a esa persona ya se le dijo que su consulta llegó.
 */
export async function recordatoriosDeHoyDelPerfil(rubroId: string, ahora: Date = new Date()): Promise<RecordatorioConNombre[] | null | typeof SIN_TABLA> {
  const pendientes = () => tabla().select(`${CAMPOS}, contacts(full_name)`).eq("rubro_id", rubroId).eq("estado", "pendiente").lt("vence_at", finDelDiaAR(ahora).toISOString());
  const [viejos, delFormulario] = await Promise.all([
    pendientes().order("vence_at", { ascending: true }).limit(50),
    pendientes().eq("texto", TEXTO_RECORDATORIO_FORMULARIO).order("vence_at", { ascending: false }).limit(200),
  ]);
  const error = viejos.error ?? delFormulario.error;
  if (error) return esTablaFaltante(error) ? SIN_TABLA : null;
  const unicos = new Map<string, any>([...(viejos.data ?? []), ...(delFormulario.data ?? [])].map((r: any) => [r.id, r]));
  return [...unicos.values()]
    .sort((a, b) => Date.parse(a.vence_at) - Date.parse(b.vence_at))
    .map((r) => ({ ...r, nombre: r.contacts?.full_name ?? null, contacts: undefined }));
}

export type RecordatorioPendiente = RecordatorioConNombre & { area: string | null; penal: boolean; ia: boolean | null };

/**
 * Todos los pendientes del perfil, también los que vencen más adelante (25/12, grupo Seguimiento de Chats), con el
 * nombre y el área del contacto, si es una consulta penal y si el chat lo atiende el asistente (`ia`; null = sin chat).
 * null = no se pudo leer entera; SIN_TABLA = falta aplicar la 0680.
 */
export async function recordatoriosPendientesDelPerfil(rubroId: string): Promise<RecordatorioPendiente[] | null | typeof SIN_TABLA> {
  try {
    const { filas, completa } = await leerTodasLasPaginas<any>((desde, hasta) =>
      tabla()
        .select(`${CAMPOS}, contacts(full_name, area, qualification_data), conversations(ai_enabled, area)`)
        .eq("rubro_id", rubroId)
        .eq("estado", "pendiente")
        .order("vence_at", { ascending: true })
        .order("id", { ascending: true })
        .range(desde, hasta)
    );
    if (!completa) return null;
    return filas.map(({ contacts, conversations, ...r }) => ({ ...r, nombre: contacts?.full_name ?? null, area: contacts?.area ?? null, penal: esPenal({ area: contacts?.area ?? null, contacts, conversations }), ia: conversations?.ai_enabled ?? null }));
  } catch (error) {
    return esTablaFaltante(error as any) ? SIN_TABLA : null;
  }
}

/** Marca hecho, pospone o archiva. El recordatorio tiene que ser del perfil desde el que se pide. */
export async function cambiarRecordatorio(e: { perfil: SlugPerfil; id: string; accion: "hecho" | "posponer" | "archivar"; opcion?: OpcionPosponer; motivo?: string | null; ahora?: Date }): Promise<Recordatorio> {
  const ahora = e.ahora ?? new Date();
  const { data: actual, error: errorLectura } = await tabla().select(CAMPOS).eq("id", e.id).maybeSingle();
  if (esTablaFaltante(errorLectura)) throw new ErrorRecordatorio(MENSAJE_SIN_MIGRACION, 503);
  if (!actual) throw new ErrorRecordatorio("No encontré ese recordatorio.", 404);
  if ((actual as Recordatorio).rubro_id !== RUBRO_IDS[e.perfil]) throw new ErrorRecordatorio("Ese recordatorio es de otro perfil.", 403);
  if ((actual as Recordatorio).estado !== "pendiente") throw new ErrorRecordatorio("Ese recordatorio ya no está pendiente.", 409);
  const cambios: Record<string, unknown> = { updated_at: ahora.toISOString() };
  if (e.accion === "hecho") Object.assign(cambios, { estado: "hecho", hecho_at: ahora.toISOString() });
  else if (e.accion === "posponer") Object.assign(cambios, { vence_at: posponer(e.opcion ?? "manana", ahora).toISOString(), pospuesto_veces: (actual as Recordatorio).pospuesto_veces + 1 });
  else {
    const motivo = motivoDeArchivo(e.motivo);
    if (!motivo) throw new ErrorRecordatorio(MENSAJE_MOTIVO);
    Object.assign(cambios, { estado: "archivado", archivado_at: ahora.toISOString(), motivo_archivo: motivo });
  }
  const { data, error } = await tabla().update(cambios).eq("id", e.id).eq("estado", "pendiente").select(CAMPOS).single();
  if (error) throw new ErrorRecordatorio("No se pudo guardar el cambio.", 500);
  return data as Recordatorio;
}

/**
 * El próximo recordatorio pendiente de cada contacto de la lista, solo de ese rubro (lista de Captados).
 * null = no se pudo leer; SIN_TABLA = falta aplicar la 0680. Una sola consulta para toda la página.
 */
export async function proximosRecordatoriosDeContactos(rubroId: string, contactIds: string[]): Promise<Map<string, Recordatorio> | null | typeof SIN_TABLA> {
  const ids = [...new Set(contactIds.filter(Boolean))].slice(0, 200);
  if (ids.length === 0) return new Map();
  const { data, error } = await tabla().select(CAMPOS).eq("rubro_id", rubroId).eq("estado", "pendiente").in("contact_id", ids).order("vence_at", { ascending: true }).limit(500);
  if (error) return esTablaFaltante(error) ? SIN_TABLA : null;
  return proximoPorContacto((data ?? []) as Recordatorio[]);
}
