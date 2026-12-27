/**
 * Etapa del latido de campañas (19/12): vuelve a la cola, solos, a los limitados por Meta (131049) cuando
 * pasaron 4 días. Las reglas están en `reintento-131049.ts` (puras y probadas); acá solo se lee y se escribe.
 *
 * - No manda mensajes: deja filas en «pendiente» en su misma campaña; el motor de campañas las envía con la
 *   ventana, el calendario, los topes, la calidad de la línea y la pausa general de siempre.
 * - Con la pausa general puesta no toca nada.
 * - Cada tanda queda en ops_change_log, solo con conteos e ids de campañas (sin datos de personas).
 * - Nada se borra: el error anterior queda dentro de la nota de la fila y en su historial de estados.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { getAutomationPause } from "@/lib/automation-pause";
import { motivoFrenoAutomatico } from "@/lib/whatsapp/freno-spam-servidor";
import { ARNES } from "@/lib/oficina/empresa/arnes";
import type { Slug } from "@/lib/alcance";
import { consumoHoyDelPerfil, PREFIJO_CAMPANA_CEREBRO } from "@/lib/cerebro/manos/linea-servidor";
import {
  ACCION_REINTENTO_AUTOMATICO,
  decisionDeCampana,
  esElegibleReintento131049,
  notaReintentoAutomatico,
  planDeReintento,
  REINTENTO_131049,
  rubroDeAreaCampana,
  turnoDeReintento,
  type CandidataReintento,
  type FilaLimitada,
} from "./reintento-131049";

export interface ResumenReintento131049 {
  /** Por qué no corrió (pausa general). */
  omitido?: string;
  /** Filas elegibles leídas en esta tanda. */
  elegibles: number;
  vueltosALaCola: number;
  campanas: number;
  /** Campañas terminadas que se reabrieron solo para sus reintentos. */
  reabiertas: number;
  /** Elegibles de campañas de la empresa que no entraron (sin cupo del perfil hoy o tope de la tanda). */
  esperanCupo: number;
}

interface FilaLeida extends FilaLimitada {
  id: string;
  campaign_id: string;
}

interface CampanaLeida {
  id: string;
  name: string | null;
  area: string | null;
  status: string | null;
  archived_at: string | null;
  proveedor: string | null;
  /** Solo se lee (para saber si está frenada): el reintento no mueve nada de línea. */
  line_id?: string | null;
}

/** Filas que se leen como mucho por tanda (las elegibles salen primero: las más viejas). */
const LECTURA = 400;
/** Escrituras en paralelo. */
const EN_PARALELO = 10;

export async function reintentarLimitadosSolos(ahora: Date = new Date()): Promise<ResumenReintento131049> {
  const vacio: ResumenReintento131049 = { elegibles: 0, vueltosALaCola: 0, campanas: 0, reabiertas: 0, esperanCupo: 0 };
  const pausa = await getAutomationPause();
  if (pausa.outboundPaused) return { ...vacio, omitido: "La pausa general está activa." };

  const db = createAdminClient() as any;
  const desde = new Date(ahora.getTime() - REINTENTO_131049.ventanaDias * 86_400_000).toISOString();
  const corte = new Date(ahora.getTime() - REINTENTO_131049.horas * 3_600_000).toISOString();
  // Solo filas de campañas que pueden reintentar (sin archivar, de Meta, en curso, pausadas o terminadas): así
  // las de campañas que nunca entran no ocupan la lectura de cada tanda.
  const { data, error } = await db
    .from("campaign_contacts")
    .select("id, campaign_id, status, error, sent_at, send_started_at, attempts, campaigns!inner(id)")
    .is("campaigns.archived_at", null)
    .eq("campaigns.proveedor", "meta")
    .in("campaigns.status", ["en_curso", "pausada", "finalizada"])
    .eq("status", "fallo")
    .ilike("error", "%131049%")
    .lte("attempts", REINTENTO_131049.maxReintentos)
    .gte("send_started_at", desde)
    .lte("send_started_at", corte)
    .order("send_started_at", { ascending: true })
    .limit(LECTURA);
  if (error) throw new Error(`limitados por Meta: ${error.message}`);
  const filas = ((data ?? []) as FilaLeida[]).filter((f) => esElegibleReintento131049(f, ahora));
  if (!filas.length) return vacio;

  // Campañas de esas filas, en el orden de su fila más vieja.
  const porCampana = new Map<string, FilaLeida[]>();
  for (const f of filas) porCampana.set(f.campaign_id, [...(porCampana.get(f.campaign_id) ?? []), f]);
  const { data: camps, error: e2 } = await db.from("campaigns").select("id, name, area, status, archived_at, proveedor, line_id").in("id", [...porCampana.keys()]);
  if (e2) throw new Error(`campañas de los limitados: ${e2.message}`);
  const campana = new Map<string, CampanaLeida>(((camps ?? []) as CampanaLeida[]).map((c) => [c.id, c]));

  const candidatas: CandidataReintento[] = [];
  const reabrir = new Set<string>();
  for (const [id, fs] of porCampana) {
    const c = campana.get(id);
    if (!c) continue;
    const d = decisionDeCampana(c);
    if (!d.reintenta) continue;
    const deLaEmpresa = String(c.name ?? "").startsWith(PREFIJO_CAMPANA_CEREBRO);
    // Una campaña de la empresa pausada no se toca: `consumoHoyDelPerfil` solo cuenta la cola de las que están
    // en curso, así que lo que se vuelva a «pendiente» acá no bajaría el cupo del perfil y, al reanudarla, saldría
    // todo junto pasando el tope por perfil y por día. Reintenta cuando se reanude.
    if (deLaEmpresa && c.status === "pausada") continue;
    if (d.reabrir) reabrir.add(id);
    candidatas.push({ campanaId: id, rubro: rubroDeAreaCampana(c.area), deLaEmpresa, elegibles: fs.length });
  }

  // 26/12: una campaña terminada no se reabre sola sobre una línea frenada por spam (volvería a enviar sin que nadie
  // la reanude). Sus filas siguen en «fallo» y vuelven en otra tanda.
  const lineasAReabrir = [...new Set([...reabrir].map((id) => campana.get(id)!.line_id).filter((l): l is string => !!l))];
  const frenadas = new Set((await Promise.all(lineasAReabrir.map(async (l) => ((await motivoFrenoAutomatico(l, db, ahora)) ? l : null)))).filter(Boolean));
  const enLineaFrenada = (id: string) => reabrir.has(id) && frenadas.has(campana.get(id)!.line_id ?? null);

  // Cupo de hoy de cada perfil con campañas de la empresa en la tanda (cada rubro por su lado).
  const posibles = candidatas.filter((c) => !enLineaFrenada(c.campanaId));
  const cupoPorPerfil: Partial<Record<Slug, number>> = {};
  const rubrosEmpresa = [...new Set(posibles.filter((c) => c.deLaEmpresa && c.rubro).map((c) => c.rubro as Slug))];
  await Promise.all(
    rubrosEmpresa.map(async (r) => {
      // Sin saber cuánto usó hoy el perfil, no se le suma nada (esperan al próximo latido).
      const usado = await consumoHoyDelPerfil(r, ahora).catch(() => ARNES.topePorPerfilDia);
      cupoPorPerfil[r] = Math.max(0, ARNES.topePorPerfilDia - usado);
    })
  );

  const plan = planDeReintento(posibles, cupoPorPerfil);
  const enPlan = new Map(plan.map((p) => [p.campanaId, p.cantidad]));
  const esperanCupo = posibles.filter((c) => c.deLaEmpresa).reduce((t, c) => t + c.elegibles - (enPlan.get(c.campanaId) ?? 0), 0);

  let vueltos = 0;
  let reabiertas = 0;
  const campanasTocadas: string[] = [];
  for (const p of plan) {
    // Una campaña terminada se reabre ANTES de volver las filas: si después algo falla, el motor la vuelve a
    // finalizar solo (no queda nada pendiente en una campaña cerrada).
    if (reabrir.has(p.campanaId)) {
      const { data: ab, error: e3 } = await db.from("campaigns").update({ status: "en_curso", finished_at: null }).eq("id", p.campanaId).eq("status", "finalizada").is("archived_at", null).select("id");
      if (e3) continue;
      if ((ab ?? []).length) reabiertas++;
    }
    const elegidas = (porCampana.get(p.campanaId) ?? []).slice(0, p.cantidad);
    let enEsta = 0;
    for (let i = 0; i < elegidas.length; i += EN_PARALELO) {
      const res = await Promise.all(
        elegidas.slice(i, i + EN_PARALELO).map((f) =>
          db
            .from("campaign_contacts")
            .update({ status: "pendiente", claim_token: null, claimed_at: null, send_started_at: null, send_uncertain: false, error: notaReintentoAutomatico(f.error, f.attempts), queued_at: turnoDeReintento(ahora) })
            .eq("id", f.id)
            .eq("campaign_id", p.campanaId)
            .eq("status", "fallo")
            .select("id")
            .then((r: { data: unknown[] | null; error: unknown }) => (r.error ? 0 : (r.data ?? []).length))
        )
      );
      enEsta += res.reduce((t: number, n: number) => t + n, 0);
    }
    if (enEsta) campanasTocadas.push(p.campanaId);
    vueltos += enEsta;
  }

  const resumen: ResumenReintento131049 = { elegibles: filas.length, vueltosALaCola: vueltos, campanas: campanasTocadas.length, reabiertas, esperanCupo: Math.max(0, esperanCupo) };
  if (vueltos > 0) {
    await db
      .from("ops_change_log")
      .insert({
        actor: "latido",
        action: ACCION_REINTENTO_AUTOMATICO,
        target: "campaign_contacts",
        before: { elegibles: filas.length },
        after: { vueltos_a_la_cola: vueltos, campanas: campanasTocadas, reabiertas, esperan_cupo_del_perfil: resumen.esperanCupo },
        note: "Volvieron solos a la cola los destinatarios que Meta había limitado (131049) hace 4 días o más (máximo 2 reintentos por persona).",
      })
      .then(
        () => undefined,
        () => undefined
      );
  }
  return resumen;
}
