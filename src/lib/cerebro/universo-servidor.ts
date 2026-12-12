/**
 * Universo del Cerebro · servidor (12/12). Lee con la clave de servicio lo que dibuja la pantalla:
 * las últimas órdenes (`cerebro_ordenes`, 0711) con sus votos (`cerebro_directorio_votos`), el
 * interruptor de cada rubro (`empresa_arnes_rubro`, 0710) y las acciones del arnés de los últimos 7
 * días (`empresa_arnes_acciones`). Solo columnas sin datos de personas: títulos, estados y conteos.
 * Cada lectura tiene su tope de tiempo; una tabla que falta o tarda devuelve `null` (sin dato).
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { conTope } from "@/lib/cifras/memoria";
import { taparDatosPersonales } from "@/lib/bandeja-claude";
import { readFile } from "node:fs/promises";
import { leerOficina } from "@/lib/oficina/servidor";
import { leerRanking } from "@/lib/oficina/empresa/resultados-servidor";
import { AREA_TO_RUBRO_ID } from "@/lib/rubros";
import { resumenGrafo } from "./anillo";
import { cifrasOficina } from "./tarjetas";
import { leerBitacora } from "./nucleo/bitacora-servidor";
import { ETIQUETA_PIEZA } from "./nucleo/bitacora";
import { pareceSecreto } from "./conocimiento";
import { armarUniverso, type Universo, type FilaAccion, type FilaArnesRubro, type FilaOrden, type FilaVoto } from "./universo";

const TOPE_MS = 2_500;
const LIMITE_ACCIONES = 300;
const db = () => createAdminClient() as any;

async function filas<T>(consulta: () => PromiseLike<{ data: unknown; error: unknown }>): Promise<T[] | null> {
  try {
    const r = await conTope(Promise.resolve(consulta()), TOPE_MS, { data: null, error: new Error("tope") });
    if (r.error || !Array.isArray(r.data)) return null;
    return r.data as T[];
  } catch {
    return null;
  }
}

export function taparTextoCerebro(s: string): string {
  return pareceSecreto(s) ? "•••" : taparDatosPersonales(s.replace(/https?:\/\/\S+/gi, "•••"));
}

const tapar = (s: string | null | undefined) => s ? taparTextoCerebro(s) : null;

/** Comienzo del día en Argentina (UTC−3), en ISO. */
export function inicioDiaArgentino(ahora: Date): string {
  const dia = new Date(ahora.getTime() - 3 * 3600_000).toISOString().slice(0, 10);
  return new Date(`${dia}T03:00:00.000Z`).toISOString();
}

export interface LecturaUniverso {
  ordenes: FilaOrden[] | null;
  votos: FilaVoto[] | null;
  arnesRubro: FilaArnesRubro[] | null;
  acciones: FilaAccion[] | null;
  ultimasFrenadas: FilaAccion[] | null;
}

/** Solo las órdenes y sus votos (lo que la pantalla vuelve a pedir cada minuto). */
export async function leerOrdenesCerebro(limite = 40): Promise<{ ordenes: FilaOrden[] | null; votos: FilaVoto[] | null }> {
  const ordenes = await filas<FilaOrden>(() =>
    db().from("cerebro_ordenes").select("id, tipo, organo, rubro, titulo, motivo, estado, quien, necesita_directorio, resultado, created_at").order("created_at", { ascending: false }).limit(limite)
  );
  if (!ordenes) return { ordenes: null, votos: null };
  const limpias = ordenes.map((o) => ({ ...o, titulo: tapar(o.titulo) ?? "", motivo: tapar(o.motivo), resultado: tapar(o.resultado) }));
  const conVoto = limpias.filter((o) => o.quien === "directorio").map((o) => o.id);
  const votos = conVoto.length ? await filas<FilaVoto>(() => db().from("cerebro_directorio_votos").select("orden_id, miembro, a_favor, porque").in("orden_id", conVoto).limit(200)) : [];
  return { ordenes: limpias, votos: votos ? votos.map((v) => ({ ...v, porque: tapar(v.porque) })) : null };
}

export async function leerUniversoCerebro(ahora = new Date()): Promise<LecturaUniverso> {
  const desde = new Date(ahora.getTime() - 7 * 86_400_000).toISOString();
  const [ordenes, arnesRubro, acciones, ultimasFrenadas] = await Promise.all([
    leerOrdenesCerebro(),
    filas<FilaArnesRubro>(() => db().from("empresa_arnes_rubro").select("rubro, encendida, motivo, updated_at")),
    filas<FilaAccion>(() => db().from("empresa_arnes_acciones").select("accion, rubro, permitida, motivo, created_at").gte("created_at", desde).order("created_at", { ascending: false }).limit(LIMITE_ACCIONES + 1)),
    filas<FilaAccion>(() => db().from("empresa_arnes_acciones").select("accion, rubro, permitida, motivo, created_at").eq("permitida", false).order("created_at", { ascending: false }).limit(5)),
  ]);
  return {
    ...ordenes,
    arnesRubro: arnesRubro ? arnesRubro.map((f) => ({ ...f, motivo: tapar(f.motivo) })) : null,
    acciones: acciones && acciones.length <= LIMITE_ACCIONES ? acciones.map((a) => ({ ...a, motivo: tapar(a.motivo) })) : null,
    ultimasFrenadas: ultimasFrenadas?.map((a) => ({ ...a, motivo: tapar(a.motivo) })) ?? null,
  };
}

async function contar(consulta: () => PromiseLike<{ count: number | null; error: unknown }>): Promise<number | null> {
  try {
    const r = await conTope(Promise.resolve(consulta()), TOPE_MS, null);
    return r && !r.error ? r.count : null;
  } catch {
    return null;
  }
}

/** La página y la actualización periódica usan la misma proyección. */
export async function leerEstadoUniverso(ahora = new Date(), oficina = leerOficina(), bitacora = leerBitacora(10)): Promise<Universo> {
  const desde = new Date(ahora.getTime() - 7 * 86_400_000).toISOString();
  const [lectura, anotaciones, grafo, aprendidos, propuestasJarvis, pedidosClaude, tareas, ranking, campanas, plantillas, redes, bot, empresa] = await Promise.all([
    leerUniversoCerebro(ahora),
    conTope(bitacora, TOPE_MS, null),
    conTope(readFile("cerebro/mapa-codigo/GRAPH_REPORT.md", "utf8").then(resumenGrafo), TOPE_MS, null),
    contar(() => db().from("cerebro_conocimiento").select("id", { count: "exact", head: true }).is("archivada_at", null)),
    contar(() => db().from("asistente_acciones").select("id", { count: "exact", head: true }).eq("estado", "propuesta").gte("created_at", desde)),
    contar(() => db().from("bandeja_claude").select("id", { count: "exact", head: true }).in("estado", ["pendiente", "en_curso", "en_espera"])),
    conTope(oficina, TOPE_MS, null),
    conTope(leerRanking(), TOPE_MS, null),
    contar(() => db().from("campaigns").select("id", { count: "exact", head: true }).eq("status", "en_curso").is("archived_at", null).in("area", Object.keys(AREA_TO_RUBRO_ID))),
    contar(() => db().from("whatsapp_templates").select("id", { count: "exact", head: true }).eq("status", "APPROVED").is("missing_since", null)),
    contar(() => db().from("content_pieces").select("id", { count: "exact", head: true }).in("canal", ["instagram", "facebook"]).eq("estado", "programada").gte("programada_para", ahora.toISOString())),
    filas<{ rubro: string; version: number }>(() => db().from("bot_knowledge_assignment").select("rubro, version")),
    filas<{ encendida: boolean }>(() => db().from("oficina_empresa_config").select("encendida").eq("id", 1).limit(1)),
  ]);
  return armarUniverso({
    ...lectura,
    bitacora: anotaciones?.disponible ? anotaciones.entradas.map((b) => ({
      pieza: ETIQUETA_PIEZA[b.pieza] ?? "Panel",
      que_hizo: taparTextoCerebro(b.que_hizo),
      created_at: b.created_at,
      rubro_id: null,
      rol: null,
    })) : null,
    inicioDia: inicioDiaArgentino(ahora),
    aprendidos,
    nodosMapa: grafo?.nodos,
    fechaMapa: grafo?.fecha,
    propuestasJarvis,
    pedidosClaude,
    oficinaAbiertas: tareas ? cifrasOficina(tareas.tareas).abiertas : null,
    ranking: ranking?.medidos ? {
      medidos: ranking.medidos,
      agentes: ranking.agentes.flatMap((f) => f.puesto_ranking != null && typeof f.puntos === "number" ? [{ puesto: f.puesto_ranking, nombre: f.puesto, puntos: f.puntos }] : []).slice(0, 3),
      equipos: ranking.equipos.flatMap((f) => f.puesto_ranking != null && typeof f.puntos === "number" ? [{ puesto: f.puesto_ranking, nombre: f.nombre, puntos: f.puntos }] : []).slice(0, 3),
    } : null,
    manos: { campanas, plantillas, redes, bot },
    empresaEncendida: empresa?.[0]?.encendida ?? null,
  });
}
