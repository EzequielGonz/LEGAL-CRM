/**
 * Pausar no frena lo que ya se mandó a Metricool (25/12): esas publicaciones salen solas en su fecha. Acá se cuentan
 * y, si la persona lo pide, se sacan de Metricool y vuelven a «lista». En el panel no se borra ninguna.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { contar, exigir } from "@/lib/base/resultado";
import { politica } from "@/lib/contenido/cola";
import type { Canal } from "@/lib/contenido/politica";
import { borrarEnMetricool } from "@/lib/redes/metricool";

const REDES: Canal[] = ["instagram", "facebook"];
/** Una persona la sacó a propósito: no vuelve a salir sola, hay que programarla de nuevo. */
export const MOTIVO_SACADA = "Se sacó de Metricool con el calendario en pausa.";
/** Para `.or(...)`: todas menos esas. */
export const FILTRO_NO_SACADAS = `motivo.is.null,motivo.neq."${MOTIVO_SACADA}"`;

/** Cuántas ya están en Metricool con fecha futura. null = no se pudo leer (nunca se toma como «ninguna»). */
export async function enMetricoolAFuturo(rubroId: string, ahora = new Date()): Promise<number | null> {
  try {
    return contar(
      await createAdminClient()
        .from("content_pieces")
        .select("id", { count: "exact", head: true })
        .eq("rubro_id", rubroId)
        .in("canal", REDES)
        .eq("estado", "programada")
        .eq("proveedor", "metricool")
        .not("proveedor_id", "is", null)
        .gt("programada_para", ahora.toISOString()),
      "contar las publicaciones que ya están en Metricool"
    );
  } catch (err) {
    console.error(`[redes/pausa] ${String((err as Error)?.message ?? err)}`);
    return null;
  }
}

export interface ResultadoSacar {
  /** Borradas en Metricool y guardadas como listas. */
  sacadas: number;
  /** Metricool no confirmó el borrado: siguen programadas allá y salen igual. */
  siguen: number;
  /** Borradas en Metricool, pero el panel no pudo anotarlo. */
  sinAnotar: number;
  /** No se llegó a intentar en esta vuelta. */
  faltan: number;
}

/** Todas las redes del perfil están en pausa o apagadas. */
export async function calendarioEnPausa(rubroId: string): Promise<boolean> {
  const pols = await Promise.all(REDES.map((c) => politica(rubroId, c)));
  return pols.every((p) => p.calendario_pausado || !p.habilitada);
}

export async function sacarDeMetricool(rubroId: string, opts: { ahora?: Date; presupuestoMs?: number } = {}): Promise<ResultadoSacar> {
  const inicio = Date.now();
  const presupuesto = opts.presupuestoMs ?? 40_000;
  const s = createAdminClient();
  const piezas =
    exigir(
      await s
        .from("content_pieces")
        .select("id, canal, proveedor_id")
        .eq("rubro_id", rubroId)
        .in("canal", REDES)
        .eq("estado", "programada")
        .eq("proveedor", "metricool")
        .not("proveedor_id", "is", null)
        .gt("programada_para", (opts.ahora ?? new Date()).toISOString())
        .order("programada_para", { ascending: true })
        .limit(500),
      "leer las publicaciones que ya están en Metricool"
    ) ?? [];
  const destino = new Map<string, string | null>();
  for (const c of REDES) destino.set(c, (await politica(rubroId, c)).destino_ref);
  const r: ResultadoSacar = { sacadas: 0, siguen: 0, sinAnotar: 0, faltan: 0 };
  const cola = [...piezas];
  const sacarUna = async (p: { id: string; canal: string; proveedor_id: string | null }) => {
    const blogId = destino.get(p.canal);
    if (!blogId || !p.proveedor_id || !(await borrarEnMetricool(blogId, p.proveedor_id))) {
      r.siguen++;
      return;
    }
    const guardar = () =>
      s
        .from("content_pieces")
        .update({ estado: "lista", proveedor_id: null, url_publicada: null, motivo: MOTIVO_SACADA, updated_at: new Date().toISOString() })
        .eq("id", p.id)
        .eq("estado", "programada")
        .eq("proveedor_id", p.proveedor_id!);
    let g = await guardar();
    if (g.error) g = await guardar();
    if (g.error) {
      console.error(`[redes/pausa] la pieza ${p.id} se borró en Metricool sin anotar: ${g.error.message ?? "error de la base"}`);
      r.sinAnotar++;
    } else r.sacadas++;
  };
  // De a cuatro: un calendario de 30 días junta más de cien y de a una no entra en el tiempo de la función.
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (cola.length && Date.now() - inicio < presupuesto) await sacarUna(cola.shift()!);
    })
  );
  r.faltan = cola.length;
  return r;
}
