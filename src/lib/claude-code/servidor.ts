/**
 * Sesiones del agente programador, lado servidor (11/12, ORDENES 20). Acceso a
 * datos con la clave de servicio (tablas de la migración 0701). Nada se borra:
 * «Descartar» archiva la sesión con fecha y motivo, y la rama queda en GitHub.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import type { Esfuerzo } from "@/lib/claude/modelos";
import { taparClaves } from "@/lib/seguridad/claves";

export type EstadoSesion = "activa" | "publicada" | "archivada";

export interface SesionCode {
  id: string;
  titulo: string;
  rama: string;
  base_sha: string | null;
  modelo: string | null;
  esfuerzo: Esfuerzo | null;
  estado: EstadoSesion;
  respaldo_ref: string | null;
  merge_sha: string | null;
  publicada_at: string | null;
  archivado_at: string | null;
  created_at: string;
  updated_at: string;
}

/** Resumen de una herramienta usada en un turno (sin contenido de archivos). */
export interface HerramientaUsada {
  nombre: string;
  resumen: string;
  ok: boolean;
}

export interface MensajeCode {
  id: string;
  rol: "usuario" | "claude";
  texto: string;
  herramientas: HerramientaUsada[];
  modelo: string | null;
  esfuerzo: Esfuerzo | null;
  estado: "ok" | "cortado" | "error";
  costo_usd: number;
  created_at: string;
}

const COLUMNAS_SESION = "id, titulo, rama, base_sha, modelo, esfuerzo, estado, respaldo_ref, merge_sha, publicada_at, archivado_at, created_at, updated_at";
const COLUMNAS_MENSAJE = "id, rol, texto, herramientas, modelo, esfuerzo, estado, costo_usd, created_at";

/** ¿El error es porque falta aplicar la migración 0701? */
export function faltaMigracionCode(error: { code?: string; message?: string } | null | undefined): boolean {
  return !!error && (error.code === "42P01" || error.code === "PGRST205" || error.code === "42703" || /claude_code_(sesiones|mensajes)|code_sesion_id/.test(error.message ?? ""));
}

export const AVISO_FALTA_MIGRACION_CODE = "Falta aplicar la migración 0701 (sesiones de Claude Code) en la base. La aplican los dueños.";

const db = () => createAdminClient() as any;
const lanzar = (error: { message: string; code?: string }) => {
  throw Object.assign(new Error(error.message), { code: error.code });
};

export async function listarSesiones(archivadas: boolean): Promise<SesionCode[]> {
  let q = db().from("claude_code_sesiones").select(COLUMNAS_SESION);
  q = archivadas ? q.not("archivado_at", "is", null).order("archivado_at", { ascending: false }) : q.is("archivado_at", null).order("updated_at", { ascending: false });
  const { data, error } = await q.limit(200);
  if (error) lanzar(error);
  return (data ?? []) as SesionCode[];
}

export async function crearSesion(s: { titulo: string; rama: string; baseSha: string; modelo: string | null; esfuerzo: Esfuerzo | null }): Promise<SesionCode> {
  const { data, error } = await db().from("claude_code_sesiones").insert({ titulo: taparClaves(s.titulo), rama: s.rama, base_sha: s.baseSha, modelo: s.modelo, esfuerzo: s.esfuerzo }).select(COLUMNAS_SESION).single();
  if (error) lanzar(error);
  return data as SesionCode;
}

export async function leerSesion(id: string): Promise<{ sesion: SesionCode; mensajes: MensajeCode[] } | null> {
  const { data: sesion, error } = await db().from("claude_code_sesiones").select(COLUMNAS_SESION).eq("id", id).maybeSingle();
  if (error) lanzar(error);
  if (!sesion) return null;
  const m = await db().from("claude_code_mensajes").select(COLUMNAS_MENSAJE).eq("sesion_id", id).order("created_at", { ascending: true }).limit(1000);
  if (m.error) lanzar(m.error);
  return {
    sesion: sesion as SesionCode,
    mensajes: ((m.data ?? []) as any[]).map((x) => ({ ...x, costo_usd: Number(x.costo_usd) || 0, herramientas: Array.isArray(x.herramientas) ? x.herramientas : [] })),
  };
}

export async function actualizarSesion(
  id: string,
  cambios: Partial<{ titulo: string; modelo: string | null; esfuerzo: Esfuerzo | null; estado: EstadoSesion; respaldo_ref: string | null; merge_sha: string | null; publicada_at: string | null; archivado_at: string | null; archivado_motivo: string | null }>
): Promise<SesionCode | null> {
  const { data, error } = await db()
    .from("claude_code_sesiones")
    .update({ ...cambios, ...(typeof cambios.titulo === "string" ? { titulo: taparClaves(cambios.titulo) } : {}), updated_at: new Date().toISOString() })
    .eq("id", id)
    .select(COLUMNAS_SESION)
    .maybeSingle();
  if (error) lanzar(error);
  return (data as SesionCode) ?? null;
}

export async function guardarMensajeCode(m: {
  sesionId: string;
  rol: "usuario" | "claude";
  texto: string;
  herramientas?: HerramientaUsada[];
  modelo?: string | null;
  esfuerzo?: Esfuerzo | null;
  estado?: "ok" | "cortado" | "error";
  tokensEntrada?: number;
  tokensSalida?: number;
  costoUsd?: number;
  error?: string | null;
}): Promise<void> {
  const { error } = await db()
    .from("claude_code_mensajes")
    .insert({
      sesion_id: m.sesionId,
      rol: m.rol,
      // 12/12: las claves nunca quedan guardadas en texto (ORDENES 12).
      texto: taparClaves(m.texto).slice(0, 400_000),
      herramientas: (m.herramientas ?? []).slice(0, 200).map((h) => ({ nombre: h.nombre.slice(0, 40), resumen: taparClaves(h.resumen).slice(0, 300), ok: h.ok })),
      modelo: m.modelo ?? null,
      esfuerzo: m.esfuerzo ?? null,
      estado: m.estado ?? "ok",
      tokens_entrada: Math.max(0, Math.round(m.tokensEntrada ?? 0)),
      tokens_salida: Math.max(0, Math.round(m.tokensSalida ?? 0)),
      costo_usd: Math.max(0, m.costoUsd ?? 0),
      error: m.error ? taparClaves(m.error).slice(0, 500) : null,
    });
  if (error) console.error("[claude-code/mensaje] No se pudo guardar:", error.message);
}
