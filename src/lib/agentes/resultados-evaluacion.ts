/**
 * 19/12 · Últimos resultados de evaluación de UN rubro (auditoría de Codex del 12/12).
 *
 * Antes la ruta traía los 300 resultados más recientes de todos los rubros y recién
 * después filtraba por las claves del perfil: si esos 300 eran de otro rubro, el
 * historial del perfil quedaba vacío aunque existiera. Ahora el filtro por claves va
 * EN LA CONSULTA, antes del límite, y un error de lectura se informa como error (no
 * como lista vacía). Cada rubro sigue viendo solo sus bots: las claves salen de
 * `clavesDelRubro` y el resultado se vuelve a filtrar con `filasDeClaves`.
 */
import type { createAdminClient } from "@/lib/supabase/admin";
import { clavesDelRubro, filasDeClaves } from "@/lib/agentes/rubro";

type Cliente = ReturnType<typeof createAdminClient>;

export const COLUMNAS_RESULTADOS =
  "id, agente_clave, version, variante, caso_id:case_id, modelo_identificador, comercial, naturalidad, fallos_criticos, created_at";

/** Falla de lectura de la base: la ruta la responde como error, nunca como lista vacía. */
export class LecturaEvaluacionError extends Error {
  constructor(
    mensaje: string,
    readonly causa?: unknown,
  ) {
    super(mensaje);
    this.name = "LecturaEvaluacionError";
  }
}

export async function resultadosEvaluacionDelRubro(s: Cliente, rubroId: string, limite = 100): Promise<any[]> {
  const ag = await s.from("agent_library").select("clave, rol, rubro_id");
  if (ag.error) throw new LecturaEvaluacionError("No se pudo leer la biblioteca de bots.", ag.error);
  const claves = clavesDelRubro((ag.data ?? []) as any[], rubroId);
  // Sin bots propios no hay nada que buscar (y un filtro «in» vacío no es válido en la base).
  if (claves.size === 0) return [];
  const r = await s
    .from("eval_results")
    .select(COLUMNAS_RESULTADOS)
    .in("agente_clave", [...claves])
    .order("created_at", { ascending: false })
    .limit(limite);
  if (r.error) throw new LecturaEvaluacionError("No se pudieron leer los resultados de evaluación.", r.error);
  return filasDeClaves((r.data ?? []) as any[], claves).slice(0, limite);
}
