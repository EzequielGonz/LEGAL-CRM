/**
 * Informe semanal del Cerebro, lado servidor (06/12). Junta las cifras de la
 * semana (velocidad de los bots, sus errores y gasto, captados por rubro y el
 * latido del servidor), arma el informe con `armarInforme` y lo agrega a
 * `cerebro_informes` sin pisar ninguno anterior. Solo cifras agregadas.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { resumenSemana } from "@/lib/asistente/semana";
import { leerRubrosActivos } from "@/lib/perfiles-stats";
import { CLAVE_LATIDO } from "@/lib/salud";
import { RUBRO_IDS, type RubroSlug } from "@/lib/rubros";
import { armarInforme, semanaDelPeriodo, siguienteVersion, type FilaTurno } from "@/lib/cerebro/informe";

const SEMANA_MS = 7 * 86_400_000;
const PAGINA = 1000;
const MAX_FILAS = 30_000;

async function turnosDeLaSemana(desde: string): Promise<FilaTurno[]> {
  const db = createAdminClient();
  const out: FilaTurno[] = [];
  for (let de = 0; de < MAX_FILAS; de += PAGINA) {
    const { data, error } = await db
      .from("agent_turn_logs" as any)
      .select("rubro_id, latencia_ms, resultado, uso, costo_usd")
      .gte("created_at", desde)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true }) // created_at se repite: con id, las páginas no repiten ni saltean filas.
      .range(de, de + PAGINA - 1);
    if (error) throw error;
    const filas = (data ?? []) as unknown as FilaTurno[];
    out.push(...filas);
    if (filas.length < PAGINA) break;
  }
  return out;
}

async function latidoMs(): Promise<number | null> {
  try {
    const { data } = await createAdminClient().from("system_settings" as any).select("value").eq("key", CLAVE_LATIDO).maybeSingle();
    const ms = Number((data as any)?.value?.ms);
    return Number.isFinite(ms) && ms > 0 ? ms : null;
  } catch {
    return null;
  }
}

/** Arma y guarda el informe de la semana. Devuelve lo guardado (o el motivo si falta la 0690). */
export async function generarInformeSemanal(origen: "cron" | "panel", ahora: Date = new Date()): Promise<{ ok: true; id: string; semana: string; version: number; titulo: string } | { ok: false; error: string; status: number }> {
  const desde = new Date(ahora.getTime() - SEMANA_MS).toISOString();
  const [turnos, semana, latido, rubros] = await Promise.all([
    turnosDeLaSemana(desde),
    resumenSemana(ahora),
    latidoMs(),
    leerRubrosActivos().catch(() => []),
  ]);
  const activos = rubros.map((r) => r.slug).filter((s): s is RubroSlug => s in RUBRO_IDS);
  // Clave = lunes en que empieza lo medido (el cron del lunes 07/12 guarda la semana del 30/11).
  const lunes = semanaDelPeriodo(desde);
  const informe = armarInforme({ semana: lunes, desde, hasta: ahora.toISOString(), turnos, captacion: semana.perfiles, latidoMs: latido, rubrosActivos: activos });

  const db = createAdminClient();
  const { data: previos, error: errPrevios } = await db.from("cerebro_informes" as any).select("version").eq("tipo", "semanal").eq("semana", lunes);
  if (errPrevios) {
    const falta = /does not exist|relation|schema cache/i.test(errPrevios.message);
    return { ok: false, error: falta ? "Falta aplicar la migración 0690 del Cerebro." : "No se pudo leer los informes.", status: falta ? 503 : 500 };
  }
  // Nunca se pisa: si ya hay uno de esta semana, va como versión nueva (con un reintento si dos corren a la vez).
  let version = siguienteVersion(((previos ?? []) as { version: number }[]).map((p) => p.version));
  for (let intento = 0; intento < 3; intento++) {
    const { data, error } = await db
      .from("cerebro_informes" as any)
      .insert({ tipo: "semanal", semana: lunes, version, titulo: informe.titulo, texto: informe.texto, cifras: informe.cifras, origen })
      .select("id")
      .single();
    if (!error) return { ok: true, id: String((data as any).id), semana: lunes, version, titulo: informe.titulo };
    // 23514: el límite de 50 versiones por semana (0690). Se avisa claro en vez de un 500 genérico.
    if ((error as any).code === "23514" || version > 50) {
      return { ok: false, error: "Ya hay 50 versiones de esta semana: no se pueden generar más hasta la semana que viene.", status: 409 };
    }
    if ((error as any).code !== "23505") {
      console.error("[cerebro/informe]", error.message);
      return { ok: false, error: "No se pudo guardar el informe.", status: 500 };
    }
    version++;
  }
  return { ok: false, error: "No se pudo guardar el informe (versiones en conflicto).", status: 409 };
}
