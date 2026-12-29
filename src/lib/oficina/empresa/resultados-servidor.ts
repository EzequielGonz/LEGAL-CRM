/**
 * Lectura del tablero de plata y del ranking de la empresa (12/12). Solo lectura, con la clave de servicio.
 * Sin datos de personas: solo fechas y rubros de las oportunidades, contados por semana.
 * Lo que no se mide dice «sin medir» (resultados.ts); nada se inventa.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { RUBRO_IDS } from "@/lib/rubros";
import { TODOS_LOS_RUBROS, type Slug } from "@/lib/alcance";
import { armarTablero, ultimasSemanas, type Evento, type FilaTablero, type Indicador } from "./resultados";
import { armarRanking, type AtribucionDeAgente, type MejoraAprobada, type Ranking } from "./ranking";
import { SIN_MEDIR } from "./resultados";

const db = () => createAdminClient() as any;

const SLUG_DE_RUBRO_ID = new Map<string, Slug>(Object.entries(RUBRO_IDS).map(([slug, id]) => [String(id), slug as Slug]));

/** Tablero de las últimas `semanas` semanas: captados, derivados y ventas cerradas por rubro. */
export async function leerTablero(ahora: Date = new Date(), semanas = 6): Promise<{ semanas: string[]; filas: FilaTablero[]; fallas: string[] }> {
  const lista = ultimasSemanas(ahora, semanas);
  const desde = `${lista[0]}T03:00:00Z`;
  const fallas: string[] = [];
  const eventos: Evento[] = [];
  const medido = new Map<string, boolean>();
  const leer = async (indicador: Indicador, columnaFecha: string, filtro: (q: any) => any) => {
    const { data, error } = await filtro(db().from("opportunities").select(`rubro_id, ${columnaFecha}`)).gte(columnaFecha, desde).limit(20_000);
    if (error) {
      fallas.push(`${indicador}: ${error.message}`);
      return false;
    }
    for (const f of (data ?? []) as any[]) {
      const rubro = SLUG_DE_RUBRO_ID.get(String(f.rubro_id));
      if (rubro && f[columnaFecha]) eventos.push({ rubro, indicador, at: f[columnaFecha] });
    }
    return true;
  };
  const okCaptados = await leer("captados", "captured_at", (q) => q.eq("capture_state", "captado"));
  const okDerivados = await leer("derivados", "derived_at", (q) => q.eq("derivation_state", "derivado"));
  const okVentas = await leer("ventas", "post_derivation_at", (q) => q.eq("derivation_state", "derivado").eq("post_derivation_state", "operacion_concretada"));
  // Ventas: solo se miden en el rubro donde alguien ya carga el resultado de las derivaciones.
  // 24/12: como en Hoy y en Cartera, una derivación deshecha no cuenta.
  for (const r of TODOS_LOS_RUBROS) {
    const { count, error } = await db().from("opportunities").select("id", { count: "exact", head: true }).eq("rubro_id", RUBRO_IDS[r]).eq("derivation_state", "derivado").not("post_derivation_state", "is", null);
    medido.set(r, !error && (count ?? 0) > 0);
  }
  const filas = armarTablero({
    eventos,
    semanas: lista,
    rubros: TODOS_LOS_RUBROS,
    medidos: (rubro, ind) => (ind === "captados" ? okCaptados : ind === "derivados" ? okDerivados : okVentas && medido.get(rubro) === true),
  });
  return { semanas: lista, filas, fallas };
}

/**
 * Ranking de agentes y equipos (para el tablero y la escena 3D). Sale de las ejecuciones de la 0712: cargo
 * que produjo, estado y resultado contra el grupo de control. Sin la 0712 o sin mediciones, todo «sin medir».
 */
export async function leerRanking(): Promise<Ranking> {
  const { data, error } = await db().from("oficina_empresa_ejecuciones").select("id, cargo, accion, rubro, estado, resultado").in("estado", ["ejecutada", "aprobada_auditoria", "deshecha"]).limit(5_000);
  if (error) {
    // 24/12: queda anotado; si no, «sin medir» y «no se pudo leer» se ven igual.
    console.error("[oficina/ranking] No se pudieron leer las ejecuciones:", error.message);
    return armarRanking({ atribuciones: [], mejoras: [] });
  }
  const atribuciones: AtribucionDeAgente[] = [];
  const mejoras: MejoraAprobada[] = [];
  for (const e of (data ?? []) as any[]) {
    if (!e.cargo) continue;
    const r = e.resultado && typeof e.resultado === "object" ? e.resultado : null;
    const veredicto = r?.veredicto === "funciona" || r?.veredicto === "no_funciona" ? r.veredicto : "sin_datos";
    if (e.estado !== "deshecha") mejoras.push({ cargo: e.cargo, movioResultados: veredicto === "sin_datos" ? null : veredicto === "funciona" });
    if (veredicto !== "sin_datos" && e.rubro) {
      const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : SIN_MEDIR);
      atribuciones.push({ id: e.id, cargo: e.cargo, rubro: e.rubro, accion: e.accion, titulo: e.accion, veredicto, diferencia: typeof r.diferencia === "number" ? r.diferencia : null, captadosDeMas: num(r.captadosDeMas), ventasDeMas: num(r.ventasDeMas), texto: "" });
    }
  }
  return armarRanking({ atribuciones, mejoras });
}
