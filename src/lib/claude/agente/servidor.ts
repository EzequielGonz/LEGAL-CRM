/**
 * Agente Claude del panel · base de datos (migración 0704). Solo en el
 * servidor, con la clave de servicio. Nunca guarda claves: solo los IDs que
 * devuelve Anthropic, el costo de cada sesión y las acciones del agente.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { anotarGastoClaude } from "@/lib/presupuesto/llamada";
import { vaciarCachePresupuestoClaude } from "@/lib/presupuesto/servidor";
import { precioDeModelo } from "@/lib/claude/precios";
import { deltaGastoCentavos, type PreferenciaIA } from "./reglas";
import { taparClaves, taparClavesProfundo } from "@/lib/seguridad/claves";

const db = () => createAdminClient() as any;

export function faltaMigracionAgente(error: { code?: string; message?: string } | null | undefined): boolean {
  return !!error && (error.code === "42P01" || error.code === "PGRST205" || error.code === "PGRST202" || error.code === "42883" || /claude_agente_(config|sesiones|acciones|sql_lectura)/.test(error.message ?? ""));
}

export const AVISO_FALTA_MIGRACION_AGENTE = "Falta aplicar la migración 0704 (agente Claude) en la base. La aplican los dueños; mientras tanto usá el Chat simple.";

class ErrorBase extends Error {
  constructor(public readonly code: string | undefined, message: string) {
    super(message);
    this.name = "ErrorBase";
  }
}
function lanzar(error: { code?: string; message?: string }): never {
  throw new ErrorBase(error.code, error.message ?? "Error de la base");
}

// ---------------------------------------------------------------------------
// Configuración (IDs de Anthropic)
// ---------------------------------------------------------------------------

export interface SkillSubida {
  id: string;
  version: string | null;
  huella: string;
}

export interface ConfigAgente {
  agente_id: string | null;
  agente_version: number | null;
  entorno_id: string | null;
  vault_id: string | null;
  credencial_id: string | null;
  skills: Record<string, SkillSubida>;
  modelo: string | null;
  huella: string | null;
  preparado_at: string | null;
  ultimo_error: string | null;
  /** Los IDs vienen de las variables de entorno (alternativa opcional a «Preparar agente»). */
  desdeVariables: boolean;
}

const VACIA: Omit<ConfigAgente, "desdeVariables"> = { agente_id: null, agente_version: null, entorno_id: null, vault_id: null, credencial_id: null, skills: {}, modelo: null, huella: null, preparado_at: null, ultimo_error: null };

/** Config guardada; las variables CLAUDE_AGENT_ID, CLAUDE_ENVIRONMENT_ID y CLAUDE_VAULT_ID, si están, mandan. */
export async function leerConfig(): Promise<ConfigAgente> {
  const { data, error } = await db().from("claude_agente_config").select("*").eq("clave", "principal").maybeSingle();
  if (error) lanzar(error);
  const g = { ...VACIA, ...(data ?? {}) } as Omit<ConfigAgente, "desdeVariables">;
  const env = { agente: process.env.CLAUDE_AGENT_ID?.trim(), entorno: process.env.CLAUDE_ENVIRONMENT_ID?.trim(), vault: process.env.CLAUDE_VAULT_ID?.trim() };
  const desdeVariables = Boolean(env.agente && env.entorno);
  return {
    ...g,
    skills: g.skills && typeof g.skills === "object" ? g.skills : {},
    agente_id: env.agente || g.agente_id,
    agente_version: env.agente ? null : g.agente_version,
    entorno_id: env.entorno || g.entorno_id,
    vault_id: env.vault || g.vault_id,
    desdeVariables,
  };
}

export async function guardarConfig(cambios: Partial<Omit<ConfigAgente, "desdeVariables">>): Promise<void> {
  const { error } = await db()
    .from("claude_agente_config")
    .upsert({ clave: "principal", ...cambios, updated_at: new Date().toISOString() }, { onConflict: "clave" });
  if (error) lanzar(error);
}

/** ¿Está listo para abrir sesiones? */
export function configLista(c: ConfigAgente): boolean {
  return Boolean(c.agente_id && c.entorno_id);
}

// ---------------------------------------------------------------------------
// Sesiones
// ---------------------------------------------------------------------------

export interface SesionAgente {
  id: string;
  ma_sesion_id: string;
  code_sesion_id: string | null;
  titulo: string;
  modelo: string | null;
  preferencia: PreferenciaIA;
  estado: "activa" | "archivada";
  presupuesto_centavos: number;
  costo_centavos: number;
  anotado_centavos: number;
  ultimo_evento_id: string | null;
  created_at: string;
  updated_at: string;
  /** De la sesión de Claude Code: la rama y su estado (activa, publicada, archivada). */
  rama: string | null;
  estado_code: string | null;
}

const COLUMNAS = "id, ma_sesion_id, code_sesion_id, titulo, modelo, preferencia, estado, presupuesto_centavos, costo_centavos, anotado_centavos, ultimo_evento_id, created_at, updated_at, claude_code_sesiones(rama, estado)";

function aSesion(f: any): SesionAgente {
  const code = Array.isArray(f.claude_code_sesiones) ? f.claude_code_sesiones[0] : f.claude_code_sesiones;
  const { claude_code_sesiones: _omitir, ...resto } = f;
  return { ...resto, rama: code?.rama ?? null, estado_code: code?.estado ?? null } as SesionAgente;
}

export async function crearSesionAgente(s: { ma_sesion_id: string; code_sesion_id: string | null; titulo: string; modelo: string | null; preferencia: PreferenciaIA; presupuesto_centavos: number }): Promise<SesionAgente> {
  const { data, error } = await db().from("claude_agente_sesiones").insert({ ...s, titulo: taparClaves(s.titulo) }).select(COLUMNAS).single();
  if (error) lanzar(error);
  return aSesion(data);
}

export async function leerSesionAgente(id: string): Promise<SesionAgente | null> {
  const { data, error } = await db().from("claude_agente_sesiones").select(COLUMNAS).eq("id", id).maybeSingle();
  if (error) lanzar(error);
  return data ? aSesion(data) : null;
}

export async function listarSesionesAgente(archivadas = false): Promise<SesionAgente[]> {
  let q = db().from("claude_agente_sesiones").select(COLUMNAS).order("updated_at", { ascending: false }).limit(50);
  q = archivadas ? q.not("archivado_at", "is", null) : q.is("archivado_at", null);
  const { data, error } = await q;
  if (error) lanzar(error);
  return ((data ?? []) as any[]).map(aSesion);
}

export async function actualizarSesionAgente(
  id: string,
  cambios: Partial<{ titulo: string; preferencia: PreferenciaIA; estado: "activa" | "archivada"; ultimo_evento_id: string | null; archivado_at: string | null; archivado_motivo: string | null; costo_centavos: number }>
): Promise<void> {
  const { error } = await db().from("claude_agente_sesiones").update({ ...cambios, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) lanzar(error);
}

/**
 * Anota en claude_gasto la parte nueva del costo de lista de la sesión
 * (cuenta contra los USD 100 del mes, con el aviso al 80 %). Atómico: solo
 * anota si nadie lo anotó antes (actualización condicionada). Nunca lanza.
 */
export async function anotarCostoSesion(s: Pick<SesionAgente, "id" | "code_sesion_id" | "modelo" | "anotado_centavos">, costoCentavos: number): Promise<number> {
  try {
    const delta = deltaGastoCentavos(s.anotado_centavos, costoCentavos);
    if (delta <= 0) return 0;
    const nuevo = s.anotado_centavos + delta;
    const { data, error } = await db()
      .from("claude_agente_sesiones")
      .update({ anotado_centavos: nuevo, costo_centavos: Math.max(nuevo, Math.floor(costoCentavos)), updated_at: new Date().toISOString() })
      .eq("id", s.id)
      .eq("anotado_centavos", s.anotado_centavos)
      .select("id");
    if (error || !data || data.length === 0) return 0;
    const modelo = s.modelo ?? "agente";
    await anotarGastoClaude({ origen: "code", modelo, precio: precioDeModelo(null, modelo), uso: { entrada: 0, salida: 0 }, extraUsd: delta / 100, codeSesionId: s.code_sesion_id, latenciaMs: 0, resultado: "enviado" });
    vaciarCachePresupuestoClaude();
    s.anotado_centavos = nuevo;
    return delta;
  } catch (err) {
    console.error("[gasto-sin-registrar] No se pudo anotar el costo del agente:", err instanceof Error ? err.message : err);
    return 0;
  }
}

// ---------------------------------------------------------------------------
// Acciones (pedidos del agente que responde el servidor o confirma el dueño)
// ---------------------------------------------------------------------------

export type EstadoAccion = "pendiente" | "permitida" | "denegada" | "ejecutando" | "hecha" | "error";

export interface AccionAgente {
  id: string;
  sesion_id: string;
  evento_id: string;
  tipo: "comando" | "herramienta";
  nombre: string;
  resumen: string;
  motivo: string | null;
  estado: EstadoAccion;
  resultado: unknown;
  created_at: string;
}

const COLUMNAS_ACCION = "id, sesion_id, evento_id, tipo, nombre, resumen, motivo, estado, resultado, created_at";

/** Toma el pedido para este servidor. Null si otra pestaña ya lo tomó (el id del evento es único). */
export async function reclamarAccion(a: { sesion_id: string; evento_id: string; tipo: "comando" | "herramienta"; nombre: string; resumen: string; motivo: string | null; estado: EstadoAccion }): Promise<AccionAgente | null> {
  const { data, error } = await db()
    .from("claude_agente_acciones")
    // 12/12: las claves nunca quedan guardadas en texto (ORDENES 12).
    .insert({ ...a, resumen: taparClaves(a.resumen).slice(0, 2000), motivo: a.motivo ? taparClaves(a.motivo).slice(0, 300) : null })
    .select(COLUMNAS_ACCION)
    .single();
  if (error) {
    if (error.code === "23505") return null;
    lanzar(error);
  }
  return data as AccionAgente;
}

export async function leerAccion(sesionId: string, accionId: string): Promise<AccionAgente | null> {
  const { data, error } = await db().from("claude_agente_acciones").select(COLUMNAS_ACCION).eq("id", accionId).eq("sesion_id", sesionId).maybeSingle();
  if (error) lanzar(error);
  return (data as AccionAgente) ?? null;
}

export async function leerAccionPorEvento(eventoId: string): Promise<AccionAgente | null> {
  const { data, error } = await db().from("claude_agente_acciones").select(COLUMNAS_ACCION).eq("evento_id", eventoId).maybeSingle();
  if (error) lanzar(error);
  return (data as AccionAgente) ?? null;
}

/** Cambia el estado solo si sigue en `desde` (dos clics no hacen dos cosas). Devuelve si cambió. */
export async function moverAccion(id: string, desde: EstadoAccion[], hacia: EstadoAccion, extra: { resultado?: unknown } = {}): Promise<boolean> {
  const { data, error } = await db()
    .from("claude_agente_acciones")
    .update({ estado: hacia, ...(extra.resultado !== undefined ? { resultado: taparClavesProfundo(extra.resultado) } : {}), ...(hacia === "permitida" || hacia === "denegada" ? { decidida_at: new Date().toISOString() } : {}), updated_at: new Date().toISOString() })
    .eq("id", id)
    .in("estado", desde)
    .select("id");
  if (error) lanzar(error);
  return Array.isArray(data) && data.length > 0;
}

export async function accionesPendientes(sesionId: string): Promise<AccionAgente[]> {
  const { data, error } = await db().from("claude_agente_acciones").select(COLUMNAS_ACCION).eq("sesion_id", sesionId).eq("estado", "pendiente").order("created_at", { ascending: true }).limit(20);
  if (error) lanzar(error);
  return (data ?? []) as AccionAgente[];
}

/** Propuestas del panel que dejó el agente en esta sesión (para mostrarlas con su botón al volver). */
export async function propuestasDeLaSesion(sesionId: string): Promise<string[]> {
  const { data, error } = await db().from("claude_agente_acciones").select("resultado").eq("sesion_id", sesionId).eq("tipo", "herramienta").not("resultado", "is", null).order("created_at", { ascending: true }).limit(200);
  if (error) lanzar(error);
  const ids: string[] = [];
  for (const f of (data ?? []) as any[]) for (const id of Array.isArray(f.resultado?.propuestas) ? f.resultado.propuestas : []) if (typeof id === "string") ids.push(id);
  return ids;
}

/** Estado de propuestas del asistente (tabla de siempre). */
export async function leerPropuestas(ids: string[]): Promise<any[]> {
  if (ids.length === 0) return [];
  const { data, error } = await db().from("asistente_acciones").select("id, tipo, titulo, resumen, estado, payload, resultado").in("id", ids.slice(0, 100));
  if (error) lanzar(error);
  const orden = new Map(ids.map((id, i) => [id, i]));
  return ((data ?? []) as any[]).sort((a, b) => (orden.get(a.id) ?? 0) - (orden.get(b.id) ?? 0));
}
