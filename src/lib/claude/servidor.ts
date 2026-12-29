/**
 * Chats de la pantalla Claude, lado servidor (11/12, ORDENES 19). Acceso a
 * datos con la clave de servicio (tablas de la migración 0700). Nada se borra:
 * los chats se archivan con fecha y motivo, y se pueden volver a abrir.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import type { Esfuerzo } from "./modelos";
import type { AdjuntoDatos, AdjuntoMeta } from "./adjuntos";
import type { Cita } from "./busqueda";
import type { EstiloRespuesta } from "./estilos";
import { limpiarBusqueda } from "./mensajes";
import { desempacarHerramientas, empacarHerramientas, type Colaboracion } from "./colaboracion";
import { taparClaves } from "@/lib/seguridad/claves";

export interface ChatClaude {
  id: string;
  titulo: string;
  modelo: string | null;
  esfuerzo: Esfuerzo | null;
  instrucciones: string | null;
  estilo: EstiloRespuesta;
  fijado_at: string | null;
  busqueda_web: boolean;
  archivado_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface MensajeChatClaude {
  id: string;
  rol: "usuario" | "claude";
  texto: string;
  modelo: string | null;
  esfuerzo: Esfuerzo | null;
  estado: "ok" | "cortado" | "error";
  costo_usd: number;
  tokens_entrada: number;
  tokens_salida: number;
  pensamiento: string | null;
  citas: Cita[] | null;
  herramientas: string[] | null;
  /** Quién hizo qué (Claude y Gemini), la propuesta de «Pensar juntos» y las acciones propuestas (12/12). */
  colaboracion: Colaboracion | null;
  busquedas: number;
  adjuntos: AdjuntoMeta[] | null;
  created_at: string;
}

const COLUMNAS_CHAT = "id, titulo, modelo, esfuerzo, instrucciones, estilo, fijado_at, busqueda_web, archivado_at, created_at, updated_at";
const COLUMNAS_MENSAJE = "id, rol, texto, modelo, esfuerzo, estado, costo_usd, tokens_entrada, tokens_salida, pensamiento, citas, herramientas, busquedas, adjuntos, created_at";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function esIdValido(id: unknown): id is string {
  return typeof id === "string" && UUID.test(id);
}

/** ¿El error es porque falta aplicar la migración 0700 o la 0703? */
export function faltaMigracion(error: { code?: string; message?: string } | null | undefined): boolean {
  return !!error && (error.code === "42P01" || error.code === "42703" || error.code === "PGRST205" || error.code === "PGRST204" || /claude_(chats|mensajes|gasto)/.test(error.message ?? ""));
}

export const AVISO_FALTA_MIGRACION = "Falta aplicar la migración 0700 y la 0703 (chats de Claude) en la base.";

const db = () => createAdminClient() as any;

/** Ids de chats cuyos mensajes contienen el texto buscado. */
async function chatsConTexto(q: string): Promise<string[]> {
  const { data, error } = await db().from("claude_mensajes").select("chat_id").ilike("texto", `%${q}%`).is("reemplazado_at", null).limit(300);
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  return [...new Set(((data ?? []) as any[]).map((x) => String(x.chat_id)).filter(esIdValido))];
}

/** Chats activos (fijados primero) o archivados; con `busqueda`, los que la tienen en el título o en algún mensaje. */
export async function listarChats(archivados: boolean, busqueda?: string): Promise<ChatClaude[]> {
  let q = db().from("claude_chats").select(COLUMNAS_CHAT);
  q = archivados
    ? q.not("archivado_at", "is", null).order("archivado_at", { ascending: false })
    : q.is("archivado_at", null).order("fijado_at", { ascending: false, nullsFirst: false }).order("updated_at", { ascending: false });
  const texto = limpiarBusqueda(busqueda);
  if (texto) {
    const ids = await chatsConTexto(texto);
    q = q.or(ids.length ? `titulo.ilike.%${texto}%,id.in.(${ids.join(",")})` : `titulo.ilike.%${texto}%`);
  }
  const { data, error } = await q.limit(200);
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  return (data ?? []) as ChatClaude[];
}

export async function crearChat(c: { titulo: string; modelo: string | null; esfuerzo: Esfuerzo | null; instrucciones?: string | null; estilo?: EstiloRespuesta; busquedaWeb?: boolean }): Promise<ChatClaude> {
  const { data, error } = await db()
    .from("claude_chats")
    // 12/12: las claves nunca quedan guardadas en texto (ORDENES 12).
    .insert({ titulo: taparClaves(c.titulo), modelo: c.modelo, esfuerzo: c.esfuerzo, instrucciones: c.instrucciones ? taparClaves(c.instrucciones) : null, estilo: c.estilo ?? "normal", busqueda_web: c.busquedaWeb ?? false })
    .select(COLUMNAS_CHAT).single();
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  return data as ChatClaude;
}

export async function leerChat(id: string): Promise<{ chat: ChatClaude; mensajes: MensajeChatClaude[] } | null> {
  const { data: chat, error } = await db().from("claude_chats").select(COLUMNAS_CHAT).eq("id", id).maybeSingle();
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  if (!chat) return null;
  const m = await db().from("claude_mensajes").select(COLUMNAS_MENSAJE).eq("chat_id", id).is("reemplazado_at", null).order("created_at", { ascending: true }).limit(1000);
  if (m.error) throw Object.assign(new Error(m.error.message), { code: m.error.code });
  return {
    chat: chat as ChatClaude,
    mensajes: ((m.data ?? []) as any[]).map((x) => {
      const h = desempacarHerramientas(x.herramientas);
      return { ...x, herramientas: h.consultas.length ? h.consultas : null, colaboracion: h.colaboracion, costo_usd: Number(x.costo_usd) || 0, busquedas: Number(x.busquedas) || 0 };
    }),
  };
}

/** El historial que se manda a Claude: mensajes vigentes con los archivos adjuntos (solo servidor). */
export async function leerHistorial(id: string): Promise<{ id: string; rol: "usuario" | "claude"; texto: string; estado: string; adjuntos: AdjuntoDatos[] }[]> {
  const { data, error } = await db().from("claude_mensajes").select("id, rol, texto, estado, adjuntos_datos").eq("chat_id", id).is("reemplazado_at", null).order("created_at", { ascending: true }).limit(1000);
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  return ((data ?? []) as any[]).map((m) => ({ id: m.id, rol: m.rol, texto: m.texto, estado: m.estado, adjuntos: Array.isArray(m.adjuntos_datos) ? (m.adjuntos_datos as AdjuntoDatos[]) : [] }));
}

/**
 * Deja de mostrar un mensaje y todos los que le siguen (editar el último mensaje
 * o volver a generar). Nada se borra: quedan guardados con la fecha del reemplazo.
 */
export async function marcarReemplazados(chatId: string, desdeMensajeId: string, incluirDesde: boolean): Promise<void> {
  const ref = await db().from("claude_mensajes").select("created_at").eq("id", desdeMensajeId).eq("chat_id", chatId).maybeSingle();
  if (ref.error) throw Object.assign(new Error(ref.error.message), { code: ref.error.code });
  if (!ref.data) return;
  let q = db().from("claude_mensajes").update({ reemplazado_at: new Date().toISOString() }).eq("chat_id", chatId).is("reemplazado_at", null);
  q = incluirDesde ? q.gte("created_at", ref.data.created_at) : q.gt("created_at", ref.data.created_at);
  const { error } = await q;
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
}

export async function actualizarChat(id: string, cambios: Partial<{ titulo: string; modelo: string | null; esfuerzo: Esfuerzo | null; instrucciones: string | null; estilo: EstiloRespuesta; fijado_at: string | null; busqueda_web: boolean; archivado_at: string | null; archivado_motivo: string | null }>): Promise<ChatClaude | null> {
  const { data, error } = await db()
    .from("claude_chats")
    .update({
      ...cambios,
      ...(typeof cambios.titulo === "string" ? { titulo: taparClaves(cambios.titulo) } : {}),
      ...(typeof cambios.instrucciones === "string" ? { instrucciones: taparClaves(cambios.instrucciones) } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select(COLUMNAS_CHAT)
    .maybeSingle();
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  return (data as ChatClaude) ?? null;
}

export async function guardarMensaje(m: {
  chatId: string;
  rol: "usuario" | "claude";
  texto: string;
  modelo?: string | null;
  esfuerzo?: Esfuerzo | null;
  estado?: "ok" | "cortado" | "error";
  tokensEntrada?: number;
  tokensSalida?: number;
  costoUsd?: number;
  error?: string | null;
  adjuntos?: AdjuntoDatos[];
  pensamiento?: string | null;
  citas?: Cita[] | null;
  herramientas?: string[] | null;
  colaboracion?: Colaboracion | null;
  busquedas?: number;
}): Promise<string | null> {
  const { data, error } = await db()
    .from("claude_mensajes")
    .insert({
      chat_id: m.chatId,
      rol: m.rol,
      // 12/12: las claves que pegue el dueño (o que escriba el modelo) no quedan guardadas en texto.
      texto: taparClaves(m.texto).slice(0, 400_000),
      modelo: m.modelo ?? null,
      esfuerzo: m.esfuerzo ?? null,
      estado: m.estado ?? "ok",
      tokens_entrada: Math.max(0, Math.round(m.tokensEntrada ?? 0)),
      tokens_salida: Math.max(0, Math.round(m.tokensSalida ?? 0)),
      costo_usd: Math.max(0, m.costoUsd ?? 0),
      error: m.error ? taparClaves(m.error).slice(0, 500) : null,
      adjuntos: m.adjuntos?.length ? m.adjuntos.map((a) => ({ nombre: a.nombre, tipo: a.tipo, bytes: Math.floor((a.datos.length * 3) / 4) })) : null,
      adjuntos_datos: m.adjuntos?.length ? m.adjuntos : null,
      pensamiento: m.pensamiento ? taparClaves(m.pensamiento).slice(0, 200_000) : null,
      citas: m.citas?.length ? m.citas : null,
      herramientas: empacarHerramientas(m.herramientas ?? [], m.colaboracion ?? null),
      busquedas: Math.max(0, Math.round(m.busquedas ?? 0)),
    })
    .select("id")
    .single();
  if (error) {
    console.error("[claude/mensaje] No se pudo guardar:", error.message);
    return null;
  }
  return (data as any)?.id ?? null;
}

/** Lo guardado en `herramientas` de un mensaje de Claude de un chat (para confirmar acciones). */
export async function leerHerramientasMensaje(chatId: string, mensajeId: string): Promise<unknown | undefined> {
  const { data, error } = await db().from("claude_mensajes").select("herramientas").eq("id", mensajeId).eq("chat_id", chatId).eq("rol", "claude").maybeSingle();
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  return data ? (data as any).herramientas : undefined;
}

export async function guardarHerramientasMensaje(chatId: string, mensajeId: string, herramientas: unknown[]): Promise<void> {
  const { error } = await db().from("claude_mensajes").update({ herramientas }).eq("id", mensajeId).eq("chat_id", chatId);
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
}
