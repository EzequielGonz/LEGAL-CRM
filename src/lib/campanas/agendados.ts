/**
 * Cuántas personas de cada campaña quedaron agendadas (26/12). Una sola consulta para toda la lista: antes eran nueve
 * conteos por campaña para mostrar este número. Misma regla que el embudo de `getCampaignFunnelCounts`.
 */
import type { createAdminClient } from "@/lib/supabase/admin";
import { enTandas, leerTodasLasPaginas } from "@/lib/cifras/paginar";

/** Lanza si no se pudo leer: un error no es un cero. */
export async function agendadosPorCampana(supabase: ReturnType<typeof createAdminClient>, ids: string[]): Promise<Map<string, number>> {
  const total = new Map(ids.map((id) => [id, 0]));
  for (const tanda of enTandas(ids)) {
    const { filas, completa } = await leerTodasLasPaginas<{ campaign_id: string }>((desde, hasta) =>
      supabase
        .from("campaign_contacts")
        .select("campaign_id, contacts!inner(status)")
        .in("campaign_id", tanda)
        .in("contacts.status", ["agendado", "cerrado_ganado"])
        .order("id")
        .range(desde, hasta)
    );
    if (!completa) throw new Error("demasiados agendados para contarlos de una vez");
    for (const f of filas) total.set(f.campaign_id, (total.get(f.campaign_id) ?? 0) + 1);
  }
  return total;
}
