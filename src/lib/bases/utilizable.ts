/**
 * ¿Una base sirve para armar destinatarios? (25/12). No sirve archivada, ni con la importación a medias, ni mientras se
 * está importando o extrayendo de Google Maps. Lo usan el servidor, los selectores y la ficha de la base.
 */
import { contar } from "@/lib/base/resultado";

export const COLUMNAS_PARA_CAMPANA = "id, area, name, file_name, created_at, archived_at, import_summary, total_rows, created_rows, duplicate_rows, invalid_rows";

export interface BaseParaCampana {
  area?: string | null;
  archived_at?: string | null;
  import_summary?: unknown;
  total_rows?: number | null;
  created_rows?: number | null;
  duplicate_rows?: number | null;
  invalid_rows?: number | null;
}

export const MOTIVO_BASE = {
  archivada: "Esa base está archivada y no se usa para campañas. Elegí una base activa.",
  cortada: "La importación de esa base quedó a medias: no se usa para campañas. Volvé a cargar el archivo.",
  importando: "Esa base todavía no terminó de importarse: no se usa para campañas. Esperá unos minutos; si sigue igual, archivala y volvé a cargarla.",
  extrayendo: "Esa extracción de Google Maps todavía está en curso: esperá a que termine o cancelala.",
} as const;

const resumen = (b: BaseParaCampana) => b.import_summary as { incompleta?: unknown } | null | undefined;

/** Sin resumen y con cuentas que no llegan al total: hay que mirar cuántas filas se guardaron. */
export function faltaContarFilas(b: BaseParaCampana): boolean {
  return !resumen(b) && (b.created_rows ?? 0) + (b.duplicate_rows ?? 0) + (b.invalid_rows ?? 0) < (b.total_rows ?? 0);
}

/** null = se puede usar. `filasGuardadas` solo hace falta cuando `faltaContarFilas`; sin ese dato no se da por buena. */
export function motivoBaseNoUsable(b: BaseParaCampana, filasGuardadas: number | null = null): string | null {
  if (b.archived_at) return MOTIVO_BASE.archivada;
  if (resumen(b)?.incompleta === true) return MOTIVO_BASE.cortada;
  if (faltaContarFilas(b) && (filasGuardadas === null || filasGuardadas < (b.total_rows ?? 0))) return MOTIVO_BASE.importando;
  return null;
}

/** El motivo, contando las filas solo si hace falta. Si una lectura falla, lanza `FallaDeBase`. */
export async function motivoDeLaBase(supabase: any, b: BaseParaCampana & { id: string }): Promise<string | null> {
  if (b.archived_at) return MOTIVO_BASE.archivada;
  // Una extracción guarda filas y cuentas zona por zona: entre una y otra parece terminada.
  if (b.area === "marketing") {
    const enCurso = contar(await supabase.from("marketing_extracciones").select("id", { count: "exact", head: true }).eq("base_id", b.id).in("estado", ["pendiente", "ejecutando"]), "contar las extracciones de la base");
    if (enCurso) return MOTIVO_BASE.extrayendo;
  }
  if (!faltaContarFilas(b)) return motivoBaseNoUsable(b);
  const filas = contar(await supabase.from("imported_base_rows").select("id", { count: "exact", head: true }).eq("base_id", b.id), "contar las filas de la base");
  return motivoBaseNoUsable(b, filas);
}

/** Para los selectores: solo las que se pueden usar. Una que no se pudo comprobar tampoco se ofrece. */
export async function basesUtilizables<T extends BaseParaCampana & { id: string }>(supabase: any, bases: readonly T[]): Promise<T[]> {
  const motivos = await Promise.all(
    bases.map((b) =>
      motivoDeLaBase(supabase, b).catch((e) => {
        console.error(`[bases] sin comprobar ${b.id}:`, (e as Error)?.message ?? e);
        return "sin comprobar";
      })
    )
  );
  return bases.filter((_, i) => !motivos[i]);
}
