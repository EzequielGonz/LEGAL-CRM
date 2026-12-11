/**
 * Chats de la pantalla Claude, lado servidor (11/12, ORDENES 19). Acceso a
 * datos con la clave de servicio (tablas de la migración 0700). Nada se borra:
 * los chats se archivan con fecha y motivo, y se pueden volver a abrir.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import type { Esfuerzo } from "./modelos";

export interface ChatClaude {
  id: string;
  titulo: string;
  modelo: string | null;
  esfuerzo: Esfuerzo | null;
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
  created_at: string;
}

const COLUMNAS_CHAT = "id, titulo, modelo, esfuerzo, archivado_at, created_at, updated_at";
const COLUMNAS_MENSAJE = "id, rol, texto, modelo, esfuerzo, estado, costo_usd, created_at";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function esIdValido(id: unknown): id is string {
  return typeof id === "string" && UUID.test(id);
}

/** ¿El error es porque falta aplicar la migración 0700? */
export function faltaMigracion(error: { code?: string; message?: string } | null | undefined): boolean {
  return !!error && (error.code === "42P01" || error.code === "PGRST205" || /claude_(chats|mensajes|gasto)/.test(error.message ?? ""));
}

export const AVISO_FALTA_MIGRACION = "Falta aplicar la migración 0700 (chats de Claude) en la base.";

const db = () => createAdminClient() as any;

export async function listarChats(archivados: boolean): Promise<ChatClaude[]> {
  let q = db().from("claude_chats").select(COLUMNAS_CHAT);
  q = archivados ? q.not("archivado_at", "is", null).order("archivado_at", { ascending: false }) : q.is("archivado_at", null).order("updated_at", { ascending: false });
  const { data, error } = await q.limit(200);
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  return (data ?? []) as ChatClaude[];
}

export async function crearChat(c: { titulo: string; modelo: string | null; esfuerzo: Esfuerzo | null }): Promise<ChatClaude> {
  const { data, error } = await db().from("claude_chats").insert({ titulo: c.titulo, modelo: c.modelo, esfuerzo: c.esfuerzo }).select(COLUMNAS_CHAT).single();
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  return data as ChatClaude;
}

export async function leerChat(id: string): Promise<{ chat: ChatClaude; mensajes: MensajeChatClaude[] } | null> {
  const { data: chat, error } = await db().from("claude_chats").select(COLUMNAS_CHAT).eq("id", id).maybeSingle();
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  if (!chat) return null;
  const m = await db().from("claude_mensajes").select(COLUMNAS_MENSAJE).eq("chat_id", id).order("created_at", { ascending: true }).limit(1000);
  if (m.error) throw Object.assign(new Error(m.error.message), { code: m.error.code });
  return { chat: chat as ChatClaude, mensajes: ((m.data ?? []) as any[]).map((x) => ({ ...x, costo_usd: Number(x.costo_usd) || 0 })) };
}

export async function actualizarChat(id: string, cambios: Partial<{ titulo: string; modelo: string | null; esfuerzo: Esfuerzo | null; archivado_at: string | null; archivado_motivo: string | null }>): Promise<ChatClaude | null> {
  const { data, error } = await db()
    .from("claude_chats")
    .update({ ...cambios, updated_at: new Date().toISOString() })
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
}): Promise<string | null> {
  const { data, error } = await db()
    .from("claude_mensajes")
    .insert({
      chat_id: m.chatId,
      rol: m.rol,
      texto: m.texto.slice(0, 400_000),
      modelo: m.modelo ?? null,
      esfuerzo: m.esfuerzo ?? null,
      estado: m.estado ?? "ok",
      tokens_entrada: Math.max(0, Math.round(m.tokensEntrada ?? 0)),
      tokens_salida: Math.max(0, Math.round(m.tokensSalida ?? 0)),
      costo_usd: Math.max(0, m.costoUsd ?? 0),
      error: m.error ? m.error.slice(0, 500) : null,
    })
    .select("id")
    .single();
  if (error) {
    console.error("[claude/mensaje] No se pudo guardar:", error.message);
    return null;
  }
  return (data as any)?.id ?? null;
}
