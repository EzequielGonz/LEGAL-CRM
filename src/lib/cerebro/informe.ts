/**
 * El Cerebro aprende solo: informe semanal del panel (06/12). Pedido del
 * dueño (05/12): que el Cerebro sume a su memoria, cada semana y sin pisar lo
 * anterior, cómo anduvo el panel: velocidad, bots y captados por rubro.
 *
 * SOLO cifras agregadas: ni nombres, ni teléfonos, ni textos de mensajes.
 * Funciones puras; el servidor junta los números y guarda el informe en
 * `cerebro_informes` (migración 0690), que nunca se pisa: si ya hay uno de
 * esa semana, se guarda como versión nueva.
 */
import type { CifrasPerfilSemana } from "@/lib/asistente/semana-reglas";
import { RUBRO_IDS, type RubroSlug } from "@/lib/rubros";
import { NOMBRE_RUBRO } from "@/lib/cerebro/salud-cerebro";
import { ddmm } from "@/lib/cerebro/memoria";

export interface FilaTurno {
  rubro_id: string | null;
  latencia_ms: number | null;
  resultado: string | null;
  uso: string | null;
  costo_usd: number | string | null;
}

export interface BotsRubro {
  turnos: number;
  enviados: number;
  errores: number;
  bloqueados: number;
  costoUsd: number;
  p50Ms: number | null;
  p90Ms: number | null;
}

export interface CaptacionRubro {
  enviados: number | null;
  respondieron: number | null;
  captados: number | null;
  captadosAntes: number | null;
  /** Citas nuevas de la semana (19/12: Gemini lee el informe y reclamaba las citas por rubro). */
  citas: number | null;
  citasAntes: number | null;
  derivados: number | null;
}

export interface DatosInforme {
  /**
   * Clave de la semana: el lunes (AAAA-MM-DD, hora de Argentina) en que EMPIEZA
   * el período medido (`semanaDelPeriodo(desde)`), no el lunes en que corre el
   * cron (revisión de Ingeniería del 06/12).
   */
  semana: string;
  desde: string;
  hasta: string;
  turnos: readonly FilaTurno[];
  captacion: readonly { perfil: RubroSlug; cifras: CifrasPerfilSemana }[];
  /** Duración del último latido del servidor, en ms (null si no se sabe). */
  latidoMs: number | null;
  rubrosActivos: readonly RubroSlug[];
}

export interface Informe {
  titulo: string;
  texto: string;
  cifras: Record<string, unknown>;
}

/** Percentil (0-100) de una lista de números; null si está vacía. */
export function percentil(valores: readonly number[], p: number): number | null {
  const v = valores.filter((x) => Number.isFinite(x)).slice().sort((a, b) => a - b);
  if (v.length === 0) return null;
  const k = Math.min(v.length - 1, Math.max(0, Math.ceil((p / 100) * v.length) - 1));
  return v[k];
}

const SLUG_DE_RUBRO: Record<string, RubroSlug> = Object.fromEntries(Object.entries(RUBRO_IDS).map(([slug, id]) => [id, slug as RubroSlug]));

/** Turnos de los bots agrupados por rubro (solo uso 'conversacion' cuenta para la velocidad). */
export function resumenTurnos(filas: readonly FilaTurno[]): Partial<Record<RubroSlug, BotsRubro>> {
  const grupos: Partial<Record<RubroSlug, { latencias: number[]; b: BotsRubro }>> = {};
  for (const f of filas) {
    const slug = f.rubro_id ? SLUG_DE_RUBRO[f.rubro_id] : undefined;
    if (!slug) continue;
    const g = (grupos[slug] ??= { latencias: [], b: { turnos: 0, enviados: 0, errores: 0, bloqueados: 0, costoUsd: 0, p50Ms: null, p90Ms: null } });
    g.b.costoUsd += Number(f.costo_usd) || 0;
    if ((f.uso ?? "conversacion") !== "conversacion") continue;
    g.b.turnos++;
    if (f.resultado === "enviado") g.b.enviados++;
    if (f.resultado === "error") g.b.errores++;
    if (f.resultado === "bloqueado") g.b.bloqueados++;
    if (typeof f.latencia_ms === "number" && f.latencia_ms > 0) g.latencias.push(f.latencia_ms);
  }
  const out: Partial<Record<RubroSlug, BotsRubro>> = {};
  for (const [slug, g] of Object.entries(grupos) as [RubroSlug, { latencias: number[]; b: BotsRubro }][]) {
    out[slug] = { ...g.b, costoUsd: Math.round(g.b.costoUsd * 100) / 100, p50Ms: percentil(g.latencias, 50), p90Ms: percentil(g.latencias, 90) };
  }
  return out;
}

/** Lunes de la semana (hora de Argentina) de una fecha. */
export function lunesDe(ahora: Date): string {
  const ar = new Date(ahora.getTime() - 3 * 3_600_000);
  const dia = (ar.getUTCDay() + 6) % 7; // 0 = lunes
  const lunes = new Date(Date.UTC(ar.getUTCFullYear(), ar.getUTCMonth(), ar.getUTCDate() - dia));
  return lunes.toISOString().slice(0, 10);
}

/**
 * La semana que mide un informe: el lunes en que empieza el período. El cron
 * del lunes 07/12 mide del 30/11 al 07/12, así que su semana es la del 30/11.
 */
export function semanaDelPeriodo(desde: string | Date): string {
  return lunesDe(typeof desde === "string" ? new Date(desde) : desde);
}

/** Título del informe con el período en dd/mm, como el resto del panel. */
export function tituloInforme(desde: string, hasta: string): string {
  const a = ddmm(desde);
  const b = ddmm(hasta);
  return a && b ? `Informe semanal del panel · del ${a} al ${b}` : "Informe semanal del panel";
}

function seg(ms: number | null): string {
  if (ms == null) return "sin dato";
  return ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1).replace(".", ",")} s`;
}

function num(n: number | null | undefined): string {
  return n == null ? "sin dato" : n.toLocaleString("es-AR");
}

function comparacion(actual: number | null, antes: number | null): string {
  if (actual == null || antes == null) return "";
  if (antes === 0) return actual > 0 ? " (la semana anterior: 0)" : "";
  const d = Math.round(((actual - antes) / antes) * 100);
  return d === 0 ? " (igual que la semana anterior)" : ` (${d > 0 ? "+" : "−"}${Math.abs(d)} % contra la semana anterior)`;
}

/** Arma el informe: texto para la memoria y cifras para comparar semanas. Sin datos de personas. */
export function armarInforme(d: DatosInforme): Informe {
  const bots = resumenTurnos(d.turnos);
  const lineas: string[] = [];
  const cifras: Record<string, unknown> = { desde: d.desde, hasta: d.hasta, latidoMs: d.latidoMs, rubros: {} as Record<string, unknown> };
  const porRubro = cifras.rubros as Record<string, unknown>;

  lineas.push(`Semana del ${ddmm(d.desde) || d.desde.slice(0, 10)} al ${ddmm(d.hasta) || d.hasta.slice(0, 10)}. Solo cifras agregadas, sin datos de personas.`);
  lineas.push("");
  lineas.push("## Velocidad");
  lineas.push(`- Latido del servidor (tareas automáticas): ${seg(d.latidoMs)} la última vuelta.`);

  const activos = d.rubrosActivos.length ? d.rubrosActivos : (Object.keys(RUBRO_IDS) as RubroSlug[]);
  let totalCaptados = 0;
  let conDatos = 0;
  for (const slug of activos) {
    const b = bots[slug];
    if (b && b.turnos > 0) lineas.push(`- ${NOMBRE_RUBRO[slug]}: el bot responde en ${seg(b.p50Ms)} la mitad de las veces y en ${seg(b.p90Ms)} el 90 %.`);
  }

  lineas.push("");
  lineas.push("## Bots");
  for (const slug of activos) {
    const b = bots[slug];
    if (!b || b.turnos === 0) {
      lineas.push(`- ${NOMBRE_RUBRO[slug]}: el bot no respondió en la semana.`);
      continue;
    }
    const tasaError = b.turnos ? Math.round((b.errores / b.turnos) * 100) : 0;
    lineas.push(`- ${NOMBRE_RUBRO[slug]}: ${num(b.turnos)} respuestas, ${num(b.errores)} con error (${tasaError} %), ${num(b.bloqueados)} frenadas por las reglas; IA: USD ${b.costoUsd.toFixed(2)}.`);
  }

  lineas.push("");
  lineas.push("## Captación por rubro");
  for (const slug of activos) {
    const c = d.captacion.find((x) => x.perfil === slug)?.cifras;
    const cap: CaptacionRubro = {
      enviados: c?.enviados.actual ?? null,
      respondieron: c?.respondieron.actual ?? null,
      captados: c?.captados.actual ?? null,
      captadosAntes: c?.captados.anterior ?? null,
      citas: c?.citas.actual ?? null,
      citasAntes: c?.citas.anterior ?? null,
      derivados: c?.derivados.actual ?? null,
    };
    if (cap.captados != null) {
      totalCaptados += cap.captados;
      conDatos++;
    }
    porRubro[slug] = { bots: bots[slug] ?? null, captacion: cap };
    lineas.push(
      // Mismo renglón para los cuatro rubros: envíos, respuestas, captados, citas y derivados (sin dato: «sin dato»).
      `- ${NOMBRE_RUBRO[slug]}: ${num(cap.enviados)} enviados, ${num(cap.respondieron)} respondieron, ${num(cap.captados)} captados${comparacion(cap.captados, cap.captadosAntes)}, ${num(cap.citas)} citas${comparacion(cap.citas, cap.citasAntes)}, ${num(cap.derivados)} derivados.`,
    );
  }

  const aprendizajes = aprendizajesDe(d, bots);
  if (aprendizajes.length) {
    lineas.push("");
    lineas.push("## Lo que aprendí esta semana");
    for (const a of aprendizajes) lineas.push(`- ${a}`);
  }
  cifras.aprendizajes = aprendizajes;
  cifras.totalCaptados = conDatos ? totalCaptados : null;

  return {
    titulo: tituloInforme(d.desde, d.hasta),
    texto: lineas.join("\n").slice(0, 8000),
    cifras,
  };
}

/** Conclusiones simples con reglas fijas (sin IA): qué cambió y qué mirar. */
export function aprendizajesDe(d: DatosInforme, bots: Partial<Record<RubroSlug, BotsRubro>>): string[] {
  const out: string[] = [];
  for (const slug of d.rubrosActivos) {
    const b = bots[slug];
    const c = d.captacion.find((x) => x.perfil === slug)?.cifras;
    if (b && b.turnos >= 10 && b.errores / b.turnos >= 0.1) out.push(`${NOMBRE_RUBRO[slug]}: más del 10 % de las respuestas del bot dieron error. Revisar en Salud.`);
    if (b && b.p90Ms != null && b.p90Ms > 30_000) out.push(`${NOMBRE_RUBRO[slug]}: el bot tarda más de 30 s en el 10 % más lento de las respuestas.`);
    if (c && c.enviados.actual === 0) out.push(`${NOMBRE_RUBRO[slug]}: no salió ningún mensaje de campaña en la semana.`);
    const ca = c?.captados.actual;
    const cb = c?.captados.anterior;
    if (ca != null && cb != null && cb >= 3 && ca <= cb / 2) out.push(`${NOMBRE_RUBRO[slug]}: los captados cayeron a la mitad o menos (${ca} contra ${cb}).`);
    if (ca != null && cb != null && ca >= 3 && ca >= cb * 2) out.push(`${NOMBRE_RUBRO[slug]}: los captados se duplicaron (${ca} contra ${cb}): ver qué campaña funcionó.`);
  }
  if (d.latidoMs != null && d.latidoMs > 45_000) out.push("El latido del servidor tarda más de 45 s: está cerca del límite de un minuto.");
  return out;
}

/** Siguiente versión libre para la semana (nunca se pisa un informe). */
export function siguienteVersion(existentes: readonly number[]): number {
  return existentes.length ? Math.max(...existentes) + 1 : 1;
}
