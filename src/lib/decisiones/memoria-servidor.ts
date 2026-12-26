import { createAdminClient } from "@/lib/supabase/admin";
import type { SeccionCerebro } from "@/lib/jarvis/cerebro-memoria";
import type { SlugPerfil } from "@/lib/marca";
import { seccionesDeDecisiones, type FilaDecisionMemoria } from "./memoria";
import { esTablaFaltante, type PerfilDecision } from "./reglas";

export const COLUMNAS_DECISION = "perfil, clave, tipo, titulo, detalle, estado, firma, origen, decidido_at, decidido_por, historial";
/** Con lo que suma la migración 0723. */
export const COLUMNAS_DECISION_0723 = `${COLUMNAS_DECISION}, motivo, vigente_hasta`;

type ErrorDb = { code?: string; message: string } | null;

/** Consulta con las columnas de la 0723 y, si todavía no están, sin ellas. */
export async function conColumnas0723<T>(consulta: (columnas: string) => PromiseLike<{ data: T; error: ErrorDb }>): Promise<{ data: T; error: ErrorDb }> {
  const r = await consulta(COLUMNAS_DECISION_0723);
  return r.error && (r.error.code === "42703" || r.error.code === "PGRST204") ? consulta(COLUMNAS_DECISION) : r;
}

/**
 * Las propuestas que el dueño ya decidió, para que el Cerebro las cite. Sin negocio, solo las generales.
 * `fallo: true` si no se pudo leer (que falte la tabla no es una falla: todavía no hay decisiones).
 */
export async function leerDecisionesParaMemoria(perfil: SlugPerfil | null, ahora: Date = new Date()): Promise<{ secciones: SeccionCerebro[]; fallo: boolean }> {
  try {
    // El tope es holgado: las vencidas se sacan después y no tienen que dejar afuera a una vigente.
    const perfiles: PerfilDecision[] = perfil ? ["general", perfil] : ["general"];
    const { data, error } = await conColumnas0723<FilaDecisionMemoria[] | null>((columnas) =>
      (createAdminClient() as any).from("decisiones_dueno").select(columnas).in("perfil", perfiles).eq("tipo", "propuesta").neq("estado", "pendiente").order("decidido_at", { ascending: false }).limit(500),
    );
    if (error) {
      if (esTablaFaltante(error)) return { secciones: [], fallo: false };
      console.error("[decisiones] No se pudieron leer para la memoria:", error.message);
      return { secciones: [], fallo: true };
    }
    return { secciones: seccionesDeDecisiones(data ?? [], perfil, ahora), fallo: false };
  } catch (e) {
    console.error("[decisiones] No se pudieron leer para la memoria:", e instanceof Error ? e.message : e);
    return { secciones: [], fallo: true };
  }
}
