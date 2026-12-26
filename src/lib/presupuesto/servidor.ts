/**
 * Tope de gasto de Gemini: lectura del gasto y decisión (22/11). Acceso a
 * datos con la clave de servicio; las reglas están en ./reglas (puras).
 *
 * Si no se puede leer el gasto (11/12 noche, auditoría B4): decide con la
 * última lectura buena (hasta 6 horas, mismo mes); sin ninguna, lo de fondo
 * espera y lo que tiene a una persona esperando sigue con un máximo de
 * llamadas por minuto (`decidirSinLectura`). Ya no deja pasar todo.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { AREA_TO_RUBRO_ID, RUBRO_IDS } from "@/lib/rubros";
import { startOfArgentinaDay } from "@/lib/horario";
import {
  calcularGasto,
  decidirSinLectura,
  CLAVE_PRESUPUESTO_CLAUDE,
  CLAVE_PRESUPUESTO_GEMINI,
  CONFIG_PRESUPUESTO_CLAUDE_POR_DEFECTO,
  CONFIG_PRESUPUESTO_POR_DEFECTO,
  evaluarPresupuesto,
  inicioDeMesArgentina,
  mesAr,
  normalizarConfig,
  textoAvisoPresupuesto,
  textoAvisoPresupuestoClaude,
  type ConfigPresupuesto,
  type DecisionPresupuesto,
  type FilaGasto,
  type GastoCalculado,
  type ModoTope,
} from "./reglas";

const VIGENCIA_CACHE_MS = 60_000;
// La memoria guarda la última lectura buena aunque venza: si la base falla, el tope decide con ella.
let _cache: { at: number; config: ConfigPresupuesto; gasto: GastoCalculado } | null = null;
/** Momentos de las llamadas en vivo que pasaron sin medir el gasto (último minuto). */
const _sinMedir: number[] = [];

/** Solo pruebas: vacía la memoria. */
export function vaciarCachePresupuesto() {
  _cache = null;
  _sinMedir.length = 0;
}

export async function leerConfigPresupuesto(): Promise<ConfigPresupuesto> {
  const { data } = await createAdminClient().from("system_settings").select("value").eq("key", CLAVE_PRESUPUESTO_GEMINI).maybeSingle();
  return normalizarConfig((data as any)?.value ?? null);
}

/** Gasto del día (por perfil) y del mes, calculado en la base con una sola consulta agregada. */
export async function leerGastoGemini(ahora: Date = new Date(), config?: ConfigPresupuesto): Promise<{ config: ConfigPresupuesto; gasto: GastoCalculado }> {
  const cfg = config ?? (await leerConfigPresupuesto());
  const { data, error } = await (createAdminClient() as any).rpc("gasto_gemini_resumen", {
    p_desde_dia: startOfArgentinaDay(ahora).toISOString(),
    p_desde_mes: inicioDeMesArgentina(ahora).toISOString(),
  });
  if (error) throw new Error(`No se pudo leer el gasto de Gemini: ${error.message}`);
  return { config: cfg, gasto: calcularGasto((data ?? []) as FilaGasto[], cfg) };
}

async function leerConCache(ahora: Date) {
  if (_cache && ahora.getTime() - _cache.at < VIGENCIA_CACHE_MS) return _cache;
  const { config, gasto } = await leerGastoGemini(ahora);
  _cache = { at: ahora.getTime(), config, gasto };
  return _cache;
}

/**
 * Lectura del gasto con la memoria de un minuto, para pantallas que consultan
 * seguido (la Oficina refresca cada 8 s): 27/11, auditoría.
 */
export async function leerGastoGeminiConCache(ahora: Date = new Date()): Promise<{ config: ConfigPresupuesto; gasto: GastoCalculado }> {
  const { config, gasto } = await leerConCache(ahora);
  return { config, gasto };
}

/**
 * ¿Puede este perfil llamar a la IA ahora? `area` o `rubroId` identifican el
 * perfil. Con la memoria de un minuto: el gasto de un turno se ve en el
 * siguiente minuto, y el margen de los topes absorbe esa demora.
 * `modo`: «en_vivo» si hay una persona esperando (el bot, Jarvis, el
 * asistente); por defecto «fondo», que espera si no se puede medir.
 */
export async function chequearTopeGemini(quien: { area?: string | null; rubroId?: string | null }, ahora: Date = new Date(), modo: ModoTope = "fondo"): Promise<DecisionPresupuesto> {
  const rubro = quien.rubroId ?? (quien.area ? AREA_TO_RUBRO_ID[quien.area] : null) ?? null;
  try {
    const { config, gasto } = await leerConCache(ahora);
    return evaluarPresupuesto({ mesUsd: gasto.mesUsd, diaPerfilUsd: rubro ? gasto.porRubro[rubro]?.diaUsd ?? 0 : 0 }, config);
  } catch (err) {
    const t = ahora.getTime();
    while (_sinMedir.length && t - _sinMedir[0] > 60_000) _sinMedir.shift();
    const anterior = _cache ? { at: _cache.at, config: _cache.config, mesUsd: _cache.gasto.mesUsd, diaPerfilUsd: rubro ? _cache.gasto.porRubro[rubro]?.diaUsd ?? 0 : 0 } : null;
    const { decision, cuenta } = decidirSinLectura({ ahora, anterior, modo, llamadasSinMedirUltimoMinuto: _sinMedir.length });
    if (cuenta) _sinMedir.push(t);
    console.error(`[presupuesto] No se pudo medir el gasto de Gemini (${modo}); ${decision.bloquea ? "frena" : cuenta ? "sigue con límite por minuto" : "decide con la última lectura"}:`, (err as any)?.message ?? err);
    return decision;
  }
}

const NOMBRE_PERFIL: Record<keyof typeof RUBRO_IDS, string> = {
  juridico: "Jurídico",
  coberturas_medicas: "Coberturas",
  agencia_0km: "Autos 0 km",
  marketing: "Marketing",
};

export interface ResumenPresupuesto {
  config: ConfigPresupuesto;
  mesUsd: number;
  porcentajeMes: number;
  estadoMes: DecisionPresupuesto["estado"];
  perfiles: { slug: keyof typeof RUBRO_IDS; nombre: string; diaUsd: number; topeDiaUsd: number; topeado: boolean; turnosFrenadosHoy: number }[];
}

/** Resumen para Salud y para el aviso. Lanza si no se puede leer (quien llama decide). */
export async function resumenPresupuesto(ahora: Date = new Date()): Promise<ResumenPresupuesto> {
  const { config, gasto } = await leerGastoGemini(ahora);
  const mes = evaluarPresupuesto({ mesUsd: gasto.mesUsd, diaPerfilUsd: 0 }, config);
  const perfiles = (Object.keys(RUBRO_IDS) as (keyof typeof RUBRO_IDS)[]).map((slug) => {
    const g = gasto.porRubro[RUBRO_IDS[slug]] ?? { diaUsd: 0, mesUsd: 0, topeadosDia: 0 };
    return { slug, nombre: NOMBRE_PERFIL[slug], diaUsd: g.diaUsd, topeDiaUsd: config.topeDiarioPorPerfilUsd, topeado: g.diaUsd >= config.topeDiarioPorPerfilUsd, turnosFrenadosHoy: g.topeadosDia };
  });
  return { config, mesUsd: gasto.mesUsd, porcentajeMes: mes.porcentajeMes, estadoMes: mes.estado, perfiles };
}

/**
 * Lo corre el latido cada diez minutos: avisa a los dispositivos del equipo
 * cuando el mes llega al 80 %, al tope del mes o cuando un perfil llega a su
 * tope del día. Un aviso por tipo y por día/mes (el aviso no se repite).
 * No le escribe a ningún contacto.
 */
export async function vigilarPresupuesto(ahora: Date = new Date()): Promise<{ avisados: number; estadoMes: string }> {
  const r = await resumenPresupuesto(ahora);
  const { sendToDevices } = await import("@/lib/push");
  const dia = new Date(ahora.getTime() - 3 * 3_600_000).toISOString().slice(0, 10);
  let avisados = 0;
  // 25/12: el tope diario es de un negocio: avisa a los dispositivos de ese negocio y abre su Salud. El del mes es de todos.
  const enviar = async (clave: string, d: DecisionPresupuesto, perfil?: { slug: keyof typeof RUBRO_IDS; nombre: string }) => {
    const t = textoAvisoPresupuesto(d, perfil?.nombre);
    const { results } = await sendToDevices({
      ...t,
      ...(perfil ? { url: `/salud?perfil=${perfil.slug}` } : {}),
      tag: perfil ? `presupuesto-gemini:${perfil.slug}` : "presupuesto-gemini",
      kind: "aviso",
      eventKey: clave,
      rubroId: perfil ? RUBRO_IDS[perfil.slug] : null,
    });
    if (results.some((x) => x.status === "enviado")) avisados++;
  };
  const mesDecision = evaluarPresupuesto({ mesUsd: r.mesUsd, diaPerfilUsd: 0 }, r.config);
  if (mesDecision.estado === "tope_mes") await enviar(`presupuesto:gemini:tope_mes:${mesAr(ahora)}`, mesDecision);
  else if (mesDecision.estado === "aviso") await enviar(`presupuesto:gemini:80:${mesAr(ahora)}`, mesDecision);
  for (const p of r.perfiles) {
    if (!p.topeado) continue;
    const d = evaluarPresupuesto({ mesUsd: r.mesUsd, diaPerfilUsd: p.diaUsd }, r.config);
    if (d.estado === "tope_dia") await enviar(`presupuesto:gemini:tope_dia:${p.slug}:${dia}`, d, p);
  }
  return { avisados, estadoMes: mesDecision.estado };
}

// --- Claude (11/12, ORDENES 19): el mismo sistema, otro proveedor y otro tope ------------
//
// Diferencia con Gemini: si no se puede medir el gasto de Claude (por ejemplo,
// falta aplicar la migración 0700), Claude NO se llama. Es un gasto a pedido de
// los dueños, no la respuesta de un bot a una persona (mismo criterio que la Oficina).

export async function leerConfigPresupuestoClaude(): Promise<ConfigPresupuesto> {
  const { data } = await createAdminClient().from("system_settings").select("value").eq("key", CLAVE_PRESUPUESTO_CLAUDE).maybeSingle();
  return normalizarConfig((data as any)?.value ?? null, CONFIG_PRESUPUESTO_CLAUDE_POR_DEFECTO);
}

/** Gasto de Claude del mes (USD), de la tabla claude_gasto. Lanza si no se puede leer. */
export async function leerGastoClaude(ahora: Date = new Date()): Promise<{ config: ConfigPresupuesto; mesUsd: number }> {
  const [config, r] = await Promise.all([
    leerConfigPresupuestoClaude().catch(() => CONFIG_PRESUPUESTO_CLAUDE_POR_DEFECTO),
    (createAdminClient() as any).rpc("gasto_claude_resumen", { p_desde_mes: inicioDeMesArgentina(ahora).toISOString() }),
  ]);
  if (r.error) throw new Error(`No se pudo leer el gasto de Claude: ${r.error.message}`);
  const mesUsd = Number(r.data);
  return { config, mesUsd: Number.isFinite(mesUsd) ? mesUsd : 0 };
}

let _cacheClaude: { at: number; config: ConfigPresupuesto; mesUsd: number } | null = null;

/** Solo pruebas y después de anotar un gasto grande: vacía la memoria del tope de Claude. */
export function vaciarCachePresupuestoClaude() {
  _cacheClaude = null;
}

/**
 * ¿Se puede llamar a Claude ahora? Memoria de 20 s (el chat consulta en cada
 * mensaje). Si no se puede medir, frena con el motivo.
 */
export async function chequearTopeClaude(ahora: Date = new Date()): Promise<DecisionPresupuesto> {
  try {
    if (!_cacheClaude || ahora.getTime() - _cacheClaude.at >= 20_000) {
      const { config, mesUsd } = await leerGastoClaude(ahora);
      _cacheClaude = { at: ahora.getTime(), config, mesUsd };
    }
    return evaluarPresupuesto({ mesUsd: _cacheClaude.mesUsd, diaPerfilUsd: 0 }, _cacheClaude.config);
  } catch (err) {
    console.error("[presupuesto/claude] No se pudo medir el gasto; Claude no corre:", (err as any)?.message ?? err);
    return { estado: "tope_mes", bloquea: true, gastoMesUsd: 0, gastoDiaPerfilUsd: 0, porcentajeMes: 0, motivo: "No pude medir el gasto de Claude (¿falta aplicar la migración 0700?)." };
  }
}

export interface ResumenPresupuestoClaude {
  mensualUsd: number;
  mesUsd: number;
  porcentajeMes: number;
  estado: DecisionPresupuesto["estado"];
  bloquea: boolean;
  motivo: string;
  medido: boolean;
}

/** Resumen para la pantalla Claude y los interruptores. Nunca lanza. */
export async function resumenPresupuestoClaude(ahora: Date = new Date()): Promise<ResumenPresupuestoClaude> {
  try {
    const { config, mesUsd } = await leerGastoClaude(ahora);
    const d = evaluarPresupuesto({ mesUsd, diaPerfilUsd: 0 }, config);
    return { mensualUsd: config.mensualUsd, mesUsd, porcentajeMes: d.porcentajeMes, estado: d.estado, bloquea: d.bloquea, motivo: d.motivo, medido: true };
  } catch {
    const d = CONFIG_PRESUPUESTO_CLAUDE_POR_DEFECTO;
    return { mensualUsd: d.mensualUsd, mesUsd: 0, porcentajeMes: 0, estado: "tope_mes", bloquea: true, motivo: "No pude medir el gasto de Claude (¿falta aplicar la migración 0700?).", medido: false };
  }
}

/** Lo corre el latido junto con el de Gemini: aviso al 80 % y al tope del mes de Claude (uno por mes). */
export async function vigilarPresupuestoClaude(ahora: Date = new Date()): Promise<{ avisados: number; estadoMes: string }> {
  if (!process.env.ANTHROPIC_API_KEY) return { avisados: 0, estadoMes: "sin_clave" };
  const { config, mesUsd } = await leerGastoClaude(ahora);
  const d = evaluarPresupuesto({ mesUsd, diaPerfilUsd: 0 }, config);
  if (d.estado !== "aviso" && d.estado !== "tope_mes") return { avisados: 0, estadoMes: d.estado };
  const { sendToDevices } = await import("@/lib/push");
  const clave = `presupuesto:claude:${d.estado === "tope_mes" ? "tope_mes" : "80"}:${mesAr(ahora)}`;
  const { results } = await sendToDevices({ ...textoAvisoPresupuestoClaude(d), tag: "presupuesto-claude", kind: "aviso", eventKey: clave });
  return { avisados: results.some((x) => x.status === "enviado") ? 1 : 0, estadoMes: d.estado };
}

export { CONFIG_PRESUPUESTO_POR_DEFECTO };
