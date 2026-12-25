/**
 * Universo del Cerebro · servidor (12/12). Lee con la clave de servicio lo que dibuja la pantalla:
 * las últimas órdenes (`cerebro_ordenes`, 0711) con sus votos (`cerebro_directorio_votos`), el
 * interruptor de cada rubro (`empresa_arnes_rubro`, 0710) y las acciones del arnés de los últimos 7
 * días (`empresa_arnes_acciones`). Solo columnas sin datos de personas: títulos, estados y conteos.
 * Cada lectura tiene su tope de tiempo; una tabla que falta, falla o tarda devuelve `null` (sin dato) y deja
 * el motivo en el registro del servidor con «[cerebro/universo]». Falta el ranking de la empresa: si falla su tabla,
 * `leerRanking` devuelve un ranking vacío y acá queda sin dato, sin registro.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { contar as exigirConteo, exigir, esFallaDeBase, FallaDeBase, type ErrorBase } from "@/lib/base/resultado";
import { conTope } from "@/lib/cifras/memoria";
import { leerTodasLasPaginas } from "@/lib/cifras/paginar";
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
import { armarUniverso, linea, type Universo, type FilaAccion, type FilaArnesRubro, type FilaOrden, type FilaVoto } from "./universo";

const TOPE_MS = 2_500;
const db = () => createAdminClient() as any;

type Respuesta = { data: unknown; error: ErrorBase; status?: number };

/** Corre una lectura con su tope. Si falla o tarda, devuelve `null` y registra cuál fue y por qué. */
async function leer<T>(que: string, lectura: () => PromiseLike<T>): Promise<T | null> {
  const intento = Promise.resolve().then(lectura).then((valor) => ({ valor }), (falla: unknown) => ({ falla }));
  const r = await conTope<{ valor: T } | { falla: unknown } | null>(intento, TOPE_MS, null);
  if (r && "valor" in r) return r.valor;
  const motivo = r ? motivoDeFalla(r.falla) : `tardó más de ${TOPE_MS} ms`;
  console.error(`[cerebro/universo] No se pudo leer ${que}: ${motivo}`);
  return null;
}

/** Estado HTTP y código a la vista; el texto de la base, corto y con los datos personales tapados. */
function motivoDeFalla(e: unknown): string {
  const texto = (v: string | undefined) => linea(taparTextoCerebro(v || "error de la base"), 200);
  if (esFallaDeBase(e)) return [e.contexto, e.codigo, texto(e.causa.message)].filter(Boolean).join(" · ");
  return texto(e instanceof Error ? e.message : undefined);
}

/** El cliente convierte en 204 un 404 sin cuerpo (el de un conteo); estas lecturas nunca responden 204 de verdad. */
const estadoHttp = (status?: number) => (status === 204 ? "HTTP 404 (la tabla o la ruta no existe)" : `HTTP ${status}`);

function exigirFilas<T>(r: Respuesta): T[] {
  const data = exigir(r, estadoHttp(r.status));
  if (!Array.isArray(data)) throw new FallaDeBase(estadoHttp(r.status), { message: "la base no devolvió filas" });
  return data as T[];
}

const filas = <T>(tabla: string, consulta: () => PromiseLike<Respuesta>) => leer(tabla, async () => exigirFilas<T>(await consulta()));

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
  const ordenes = await filas<FilaOrden>("cerebro_ordenes", () =>
    db().from("cerebro_ordenes").select("id, tipo, organo, rubro, titulo, motivo, estado, quien, necesita_directorio, resultado, created_at").order("created_at", { ascending: false }).limit(limite)
  );
  if (!ordenes) return { ordenes: null, votos: null };
  const limpias = ordenes.map((o) => ({ ...o, titulo: tapar(o.titulo) ?? "", motivo: tapar(o.motivo), resultado: tapar(o.resultado) }));
  const conVoto = limpias.filter((o) => o.quien === "directorio").map((o) => o.id);
  const votos = conVoto.length ? await filas<FilaVoto>("cerebro_directorio_votos", () => db().from("cerebro_directorio_votos").select("orden_id, miembro, a_favor, porque").in("orden_id", conVoto).limit(200)) : [];
  return { ordenes: limpias, votos: votos ? votos.map((v) => ({ ...v, porque: tapar(v.porque) })) : null };
}

/** Todas las acciones desde esa fecha, por páginas: con un recorte, los conteos de cada rubro serían falsos. */
async function leerAcciones(desde: string): Promise<FilaAccion[]> {
  const r = await leerTodasLasPaginas<FilaAccion>(async (a, b) => ({
    data: exigirFilas<FilaAccion>(await db().from("empresa_arnes_acciones").select("accion, rubro, permitida, motivo, created_at").gte("created_at", desde).order("created_at", { ascending: false }).order("id").range(a, b)),
    error: null,
  }));
  if (!r.completa) throw new Error(`hay más de ${r.filas.length} filas`);
  return r.filas;
}

export async function leerUniversoCerebro(ahora = new Date()): Promise<LecturaUniverso> {
  const desde = new Date(ahora.getTime() - 7 * 86_400_000).toISOString();
  const [ordenes, arnesRubro, acciones, ultimasFrenadas] = await Promise.all([
    leerOrdenesCerebro(),
    filas<FilaArnesRubro>("empresa_arnes_rubro", () => db().from("empresa_arnes_rubro").select("rubro, encendida, motivo, updated_at")),
    leer("empresa_arnes_acciones (7 días)", () => leerAcciones(desde)),
    filas<FilaAccion>("empresa_arnes_acciones (frenadas)", () => db().from("empresa_arnes_acciones").select("accion, rubro, permitida, motivo, created_at").eq("permitida", false).order("created_at", { ascending: false }).limit(5)),
  ]);
  return {
    ...ordenes,
    arnesRubro: arnesRubro ? arnesRubro.map((f) => ({ ...f, motivo: tapar(f.motivo) })) : null,
    acciones: acciones?.map((a) => ({ ...a, motivo: tapar(a.motivo) })) ?? null,
    ultimasFrenadas: ultimasFrenadas?.map((a) => ({ ...a, motivo: tapar(a.motivo) })) ?? null,
  };
}

const contar = (tabla: string, consulta: () => PromiseLike<{ count: number | null; error: ErrorBase; status?: number }>) =>
  leer(tabla, async () => {
    const r = await consulta();
    return exigirConteo(r, estadoHttp(r.status));
  });

/** La página y la actualización periódica usan la misma proyección. */
export async function leerEstadoUniverso(ahora = new Date(), oficina = leerOficina(), bitacora = leerBitacora(10)): Promise<Universo> {
  const desde = new Date(ahora.getTime() - 7 * 86_400_000).toISOString();
  const [lectura, anotaciones, grafo, aprendidos, propuestasJarvis, pedidosClaude, tareas, ranking, campanas, plantillas, redes, bot, empresa] = await Promise.all([
    leerUniversoCerebro(ahora),
    leer("cerebro_bitacora", async () => {
      const b = await bitacora;
      if (!b.disponible) throw new Error(b.aviso);
      return b.entradas;
    }),
    leer("el mapa del código", () => readFile("cerebro/mapa-codigo/GRAPH_REPORT.md", "utf8").then(resumenGrafo)),
    contar("cerebro_conocimiento", () => db().from("cerebro_conocimiento").select("id", { count: "exact", head: true }).is("archivada_at", null)),
    contar("asistente_acciones", () => db().from("asistente_acciones").select("id", { count: "exact", head: true }).eq("estado", "propuesta").gte("created_at", desde)),
    contar("bandeja_claude", () => db().from("bandeja_claude").select("id", { count: "exact", head: true }).in("estado", ["pendiente", "en_curso", "en_espera"])),
    leer("la Oficina", () => oficina),
    leer("el ranking de la empresa", () => leerRanking()),
    contar("campaigns", () => db().from("campaigns").select("id", { count: "exact", head: true }).eq("status", "en_curso").is("archived_at", null).in("area", Object.keys(AREA_TO_RUBRO_ID))),
    contar("whatsapp_templates", () => db().from("whatsapp_templates").select("id", { count: "exact", head: true }).eq("status", "APPROVED").is("missing_since", null)),
    contar("content_pieces", () => db().from("content_pieces").select("id", { count: "exact", head: true }).in("canal", ["instagram", "facebook"]).eq("estado", "programada").gte("programada_para", ahora.toISOString())),
    filas<{ rubro: string; version: number }>("bot_knowledge_assignment", () => db().from("bot_knowledge_assignment").select("rubro, version")),
    filas<{ encendida: boolean }>("oficina_empresa_config", () => db().from("oficina_empresa_config").select("encendida").eq("id", 1).limit(1)),
  ]);
  return armarUniverso({
    ...lectura,
    bitacora: anotaciones ? anotaciones.map((b) => ({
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
