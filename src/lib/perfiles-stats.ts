import { unstable_cache } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { getProfileMetrics } from "@/lib/metrics";
import { personasQueEscribieron } from "@/lib/estadisticas-personas";
import { leerQuienesEsperan } from "@/lib/cifras/servidor";
import { crearMemoriaCorta } from "@/lib/cifras/memoria";
import { exigir } from "@/lib/base/resultado";

/**
 * Vista previa de cada perfil (pantalla de perfiles y teléfono). Usa el
 * cálculo único de cifras (bloque 1.5): lo que se ve acá coincide con
 * Estadísticas y con Casos. Además (18/10): mensajes que llegaron en las
 * últimas 24 h, la campaña más reciente y las publicaciones programadas.
 * 24/12: en todas las cifras y listas, null = no se pudo leer; un 0 o una lista vacía son de verdad.
 */
export type RubroRow = {
  id: string;
  slug: string;
  name: string;
  emoji: string | null;
  description: string | null;
};

export type PerfilStats = RubroRow & {
  /** captados (unidad: oportunidad) */
  agendados: number | null;
  /** captados sin derivar */
  cerrados: number | null;
  /**
   * Qué requiere acción de una persona. `humano` = «Esperan respuesta» (la lista única de Hoy, Resumen, Activos y
   * Chats); null = no se pudo leer (se muestra «—», nunca otra cuenta ni cero).
   */
  accion: { humano: number | null; sin_derivar: number | null; revision: number | null };
  /** Últimos captados. */
  casos: { id: string; full_name: string | null; phone: string | null }[] | null;
  /** Personas que escribieron en las últimas 24 h (24/10; null = no se pudo leer). */
  recibidos24h: number | null;
  /** Campaña más reciente sin archivar (null = no hay o no se pudo leer; lo segundo deja `alDia` en null). */
  campana: { id: string; nombre: string; estado: string } | null;
  /** Publicaciones programadas que todavía no salieron. */
  programadas: number | null;
  /** «Todo al día»: true solo si se leyó todo y no hay nada pendiente ni nuevo; null = faltó leer algo y no se puede afirmar. */
  alDia: boolean | null;
};

const CASOS_PREVIEW_LIMIT = 8;

const AREAS: Record<string, string[]> = {
  juridico: ["civil", "penal"],
  agencia_0km: ["agencia_0km"],
  coberturas_medicas: ["coberturas_medicas"],
  marketing: ["marketing"],
};

/** Rubros activos en el orden de la pantalla (15/11: aparte, para empezar otras lecturas sin esperar las cifras). */
async function leerRubrosActivosSinCache(): Promise<RubroRow[]> {
  const r = await createAdminClient()
    .from("rubros")
    .select("id, slug, name, emoji, description")
    .eq("active", true)
    .order("sort_order", { ascending: true });
  // 24/12: si la base falla, error (así no se guarda 60 s una lista vacía que borraba las cuatro tarjetas).
  return (exigir(r, "leer los perfiles activos") ?? []) as RubroRow[];
}

/** 22/11 (velocidad): la lista de rubros casi no cambia; se guarda 60 s en el servidor (no lleva datos de personas ni cifras). La sesión se comprueba antes, en cada pantalla. */
export const leerRubrosActivos: () => Promise<RubroRow[]> = unstable_cache(leerRubrosActivosSinCache, ["rubros-activos"], { revalidate: 60, tags: ["rubros"] });

const memoriaPerfiles = crearMemoriaCorta<PerfilStats[]>(30_000, Date.now, { deCifras: true });

/**
 * Con `rubrosLeidos` no vuelve a leer los rubros (la pantalla de perfiles ya los tiene).
 * 05/12 (velocidad): se guarda 30 s en la memoria de la instancia (no en la caché de datos: lleva nombres).
 * La portada de Perfiles, el Resumen y el teléfono piden lo mismo en segundos: ahora leen la base una vez.
 * 06/12: es una memoria «de cifras»: las rutas que responden, derivan o toman un chat la vacían (`olvidarCifras`).
 */
export function loadPerfiles(rubrosLeidos?: RubroRow[], opciones: { fresco?: boolean } = {}): Promise<PerfilStats[]> {
  const clave = rubrosLeidos ? rubrosLeidos.map((r) => r.id).join(",") : "todos";
  // 10/12: después de pausar o lanzar desde la tarjeta, el navegador pide «fresco» (otra instancia puede tener la copia vieja).
  if (opciones.fresco) memoriaPerfiles.olvidar(clave);
  return memoriaPerfiles.leer(clave, () => loadPerfilesSinMemoria(rubrosLeidos));
}

async function loadPerfilesSinMemoria(rubrosLeidos?: RubroRow[]): Promise<PerfilStats[]> {
  const supabase = createAdminClient();
  const rubros = rubrosLeidos ?? (await leerRubrosActivos());
  const desde = new Date(Date.now() - 24 * 3600 * 1000).toISOString();

  return Promise.all(
    rubros.map(async (r) => {
      const areas = AREAS[r.slug] ?? [r.slug];
      const [metrics, ultimos, recibidos, camp, programadas, piden] = await Promise.all([
        getProfileMetrics(r.id),
        supabase
          .from("opportunities")
          .select("contact_id, contacts(full_name, phone)")
          .eq("rubro_id", r.id)
          .eq("capture_state", "captado")
          .order("captured_at", { ascending: false, nullsFirst: false })
          .limit(CASOS_PREVIEW_LIMIT),
        // 24/10: personas que escribieron en 24 h (no mensajes).
        personasQueEscribieron(areas, desde),
        supabase.from("campaigns").select("id, name, status").in("area", areas).is("archived_at", null).order("created_at", { ascending: false }).limit(1),
        supabase.from("content_pieces").select("id", { count: "exact", head: true }).eq("rubro_id", r.id).eq("estado", "programada"),
        // 05/12 · cifras únicas: «Esperan respuesta», la misma lista que Hoy, Resumen, Activos y Chats.
        leerQuienesEsperan(r.id, areas).then((q) => (q.lista ? q.lista.length : null)).catch(() => null),
      ]);
      const c: any = (camp.data ?? [])[0];
      const sinDerivar = metrics?.derivacion.no_derivado ?? null;
      const faltaLeer = sinDerivar === null || piden === null || recibidos === null || !!ultimos.error || !!camp.error || !!programadas.error;
      return {
        ...r,
        agendados: metrics?.captacion.captado ?? null,
        cerrados: sinDerivar,
        // 06/12 (revisión): si la lista no se pudo leer, null («—»). Antes caía en `requiere_humano`, otra cuenta
        // bajo el mismo rótulo «esperan respuesta».
        accion: { humano: piden, sin_derivar: sinDerivar, revision: metrics?.revision_pendiente ?? null },
        casos: ultimos.error
          ? null
          : ((ultimos.data ?? []) as any[]).map((o) => ({
              id: o.contact_id,
              full_name: o.contacts?.full_name ?? null,
              phone: o.contacts?.phone ?? null,
            })),
        recibidos24h: recibidos,
        campana: c ? { id: c.id, nombre: c.name, estado: c.status } : null,
        programadas: programadas.error ? null : programadas.count ?? 0,
        alDia: faltaLeer ? null : sinDerivar === 0 && piden === 0 && recibidos === 0,
      };
    })
  );
}
