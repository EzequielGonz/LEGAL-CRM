import { createAdminClient } from "@/lib/supabase/admin";
import { BusquedaSinTerminar, searchGooglePlaces } from "./google-places";
import { importScrapedPlaces } from "./import-scrape";
import { anotar, contar, DETALLE_SIN_LEER, esFallaDeBase } from "@/lib/base/resultado";
import { conReintento } from "./reintento";

/**
 * Cola de búsquedas de Google Maps para el barrido a nivel nacional.
 * Cada búsqueda (rubro + ciudad) es un "job". El cron corre UNO por vez
 * (cada búsqueda puede tardar hasta ~45 s) y solo cuando la cola de
 * análisis no está saturada, así los negocios nuevos se van analizando a
 * medida que entran y no se acumulan miles sin analizar.
 */

const MAX_ATTEMPTS = 2;
const ANALYSIS_BACKLOG_LIMIT = 20;
const STALE_MINUTES = 5;
const CORTADA_SIN_CONFIRMAR = "Se cortó mientras buscaba en Google Maps (sin confirmar): no se repite sola para no pagar dos veces";

export async function hasRunnableScrapeJob(): Promise<boolean> {
  const supabase = createAdminClient();

  const staleBefore = new Date(Date.now() - STALE_MINUTES * 60 * 1000).toISOString();
  // 19/12 (plan de errores de Supabase): una búsqueda que se cortó con la marca `result.buscando_desde`
  // ya pudo cobrarse en Outscraper: no se repite sola, queda en error visible.
  await anotar(
    supabase
      .from("marketing_scrape_jobs")
      .update({ status: "error", error: CORTADA_SIN_CONFIRMAR, finished_at: new Date().toISOString() })
      .eq("status", "ejecutando")
      .lt("started_at", staleBefore)
      .not("result->>buscando_desde", "is", null),
    "cerrar las búsquedas cortadas mientras buscaban"
  );
  await anotar(
    supabase
      .from("marketing_scrape_jobs")
      .update({ status: "pendiente" })
      .eq("status", "ejecutando")
      .lt("started_at", staleBefore)
      .lt("attempts", MAX_ATTEMPTS)
      .is("result->>buscando_desde", null),
    "reencolar las búsquedas cortadas"
  );
  await anotar(
    supabase
      .from("marketing_scrape_jobs")
      .update({ status: "error", error: "Se cortó la ejecución varias veces", finished_at: new Date().toISOString() })
      .eq("status", "ejecutando")
      .lt("started_at", staleBefore)
      .gte("attempts", MAX_ATTEMPTS),
    "cerrar las búsquedas cortadas varias veces"
  );

  // 19/12: si no se pueden leer las colas, no se corre la búsqueda (se reintenta en el próximo latido).
  try {
    const backlog = contar(
      await supabase.from("marketing_leads").select("*", { count: "exact", head: true }).in("analysis_status", ["pendiente", "analizando"]),
      "contar la cola de análisis de Marketing"
    );
    if (backlog >= ANALYSIS_BACKLOG_LIMIT) return false;

    const pending = contar(
      await supabase.from("marketing_scrape_jobs").select("*", { count: "exact", head: true }).eq("status", "pendiente"),
      "contar las búsquedas pendientes"
    );
    return pending > 0;
  } catch (e) {
    if (!esFallaDeBase(e)) throw e;
    console.error(`[base] ${e.message} (${DETALLE_SIN_LEER})`);
    return false;
  }
}

/** Corre la búsqueda pendiente más vieja. Devuelve un texto con lo que pasó. */
export async function runNextScrapeJob(): Promise<string> {
  const supabase = createAdminClient();

  const { data: next } = await supabase
    .from("marketing_scrape_jobs")
    .select("*")
    .eq("status", "pendiente")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!next) return "sin búsquedas pendientes";

  // Reclamar: si otra ejecución lo tomó primero, esta no devuelve fila.
  // 19/12: el reclamo deja la marca `result.buscando_desde` antes de pagar la búsqueda; si la ejecución se
  // corta, el recuperador no la repite.
  const desde = new Date().toISOString();
  const { data: claimed } = await supabase
    .from("marketing_scrape_jobs")
    .update({ status: "ejecutando", started_at: desde, attempts: next.attempts + 1, result: { buscando_desde: desde } })
    .eq("id", next.id)
    .eq("status", "pendiente")
    .select("id")
    .maybeSingle();
  if (!claimed) return "otra ejecución tomó la búsqueda";

  // 19/12: se vuelve verdadero apenas Outscraper contesta (ya cobró). Desde ahí una falla nunca reencola.
  let pagada = false;
  try {
    const places = await searchGooglePlaces({
      query: `${next.rubro} en ${next.zona}`,
      maxResults: next.cantidad,
      siNoTermina: "error",
    });
    pagada = true;

    const summary =
      places.length > 0
        ? await importScrapedPlaces({ rubroBuscado: next.rubro, zona: next.zona, places })
        : { base_id: null, total: 0, creados: 0, duplicados: 0, invalidos: 0, new_contact_ids: [] as string[] };

    // 19/12: Outscraper ya cobró. El guardado se reintenta una vez y una falla nunca cae en el catch (que
    // reencolaría la búsqueda pagada): queda «ejecutando» con la marca y el recuperador la cierra sin repetirla.
    const guardado = await anotar(
      conReintento(() =>
        supabase
          .from("marketing_scrape_jobs")
          .update({
            status: "listo",
            finished_at: new Date().toISOString(),
            result: {
              base_id: summary.base_id,
              total: summary.total,
              creados: summary.creados,
              duplicados: summary.duplicados,
              invalidos: summary.invalidos,
            },
          })
          .eq("id", next.id)
      ),
      `marcar como lista la búsqueda ${next.id}`
    );
    if (!guardado) return `${next.rubro} en ${next.zona}: no se pudo marcar la búsqueda como lista (se trajeron ${summary.creados}; queda sin confirmar y no se repite sola)`;
    return `${next.rubro} en ${next.zona}: ${summary.creados} negocios nuevos`;
  } catch (err: any) {
    const message = String(err?.message ?? err).slice(0, 500);
    // Con la búsqueda ya pagada (falló el alta de la base o de los contactos) no se reencola: error visible.
    // 25/12: tampoco si Outscraper tomó el pedido y no lo entregó a tiempo: repetirlo puede cobrarse otra vez.
    const finalFailure = pagada || err instanceof BusquedaSinTerminar || next.attempts + 1 >= MAX_ATTEMPTS;
    if (pagada) console.error(`[marketing] La búsqueda ${next.id} ya se pagó y falló al importar: queda en error, no se repite (${message})`);
    // 19/12: nunca lanza acá (saldría de runNextScrapeJob). Si sigue fallando, queda «ejecutando» con la marca
    // y el recuperador la cierra en error visible.
    await anotar(
      conReintento(() =>
        supabase
          .from("marketing_scrape_jobs")
          .update(
            finalFailure
              ? { status: "error", error: message, finished_at: new Date().toISOString() }
              : { status: "pendiente", error: message }
          )
          .eq("id", next.id)
      ),
      `anotar el error de la búsqueda ${next.id}`
    );
    return `error en ${next.rubro} en ${next.zona}: ${message}`;
  }
}
