/**
 * Presupuesto de la empresa de agentes (11/12). Regla dura de los dueños: los bots de WhatsApp tienen
 * prioridad sobre la Oficina.
 *
 *  - Gemini: la Oficina usa como máximo USD 5 por mes de los USD 30 (ORDENES 8).
 *  - Claude: como máximo USD 30 por mes de los USD 100 (ORDENES 19).
 *  - Los dos topes se cambian desde el panel, nunca por encima del total de cada proveedor.
 *  - Cupo diario = tope mensual / 30. Corte automático al 100 % del cupo y aviso al 80 %.
 *  - Si los bots ya gastaron el 70 % de Gemini del mes, la Oficina se pausa sola.
 *  - Cada tarea tiene un tope en USD que se estima antes de arrancar; si no entra, no arranca.
 *
 * Puro: sin base ni red. Lo usan el latido, el tablero y las pruebas.
 */

export type ProveedorEmpresa = "gemini" | "claude";

/** Lo que los dueños autorizaron por mes para todo el panel (bots + Oficina). */
export const TOTAL_MENSUAL_USD: Record<ProveedorEmpresa, number> = { gemini: 30, claude: 100 };
export const DIAS_CUPO = 30;
export const FRACCION_AVISO = 0.8;
export const FRACCION_PAUSA_BOTS = 0.7;

export interface TopesEmpresa {
  geminiMensualUsd: number;
  claudeMensualUsd: number;
  /** Máximo por tarea (producción + revisión, sumando los dos proveedores). */
  topeTareaUsd: number;
  /** Cuántas tareas nuevas puede asignar el Director en cada turno. */
  tareasPorTurno: number;
}

export const TOPES_POR_DEFECTO: TopesEmpresa = { geminiMensualUsd: 5, claudeMensualUsd: 30, topeTareaUsd: 0.4, tareasPorTurno: 2 };

export const LIMITES_TOPES = {
  topeTareaUsd: { min: 0.01, max: 2 },
  tareasPorTurno: { min: 1, max: 5 },
} as const;

const redondo = (v: number) => Math.round(v * 1_000_000) / 1_000_000;
const num = (v: unknown): number | null => {
  const n = typeof v === "string" ? Number(v.replace(",", ".")) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) ? n : null;
};
const entre = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Lleva lo guardado en la base (o cualquier cosa) a topes válidos. Nunca supera el total del proveedor. */
export function normalizarTopes(crudo: unknown): TopesEmpresa {
  const o = crudo && typeof crudo === "object" ? (crudo as Record<string, unknown>) : {};
  const g = num(o.geminiMensualUsd ?? o.gemini_mensual_usd);
  const c = num(o.claudeMensualUsd ?? o.claude_mensual_usd);
  const t = num(o.topeTareaUsd ?? o.tope_tarea_usd);
  const n = num(o.tareasPorTurno ?? o.tareas_por_turno);
  return {
    geminiMensualUsd: g === null ? TOPES_POR_DEFECTO.geminiMensualUsd : entre(g, 0, TOTAL_MENSUAL_USD.gemini),
    claudeMensualUsd: c === null ? TOPES_POR_DEFECTO.claudeMensualUsd : entre(c, 0, TOTAL_MENSUAL_USD.claude),
    topeTareaUsd: t === null ? TOPES_POR_DEFECTO.topeTareaUsd : entre(t, LIMITES_TOPES.topeTareaUsd.min, LIMITES_TOPES.topeTareaUsd.max),
    tareasPorTurno: n === null ? TOPES_POR_DEFECTO.tareasPorTurno : Math.round(entre(n, LIMITES_TOPES.tareasPorTurno.min, LIMITES_TOPES.tareasPorTurno.max)),
  };
}

/** Valida un cambio pedido desde el panel. A diferencia de `normalizarTopes`, rechaza en vez de recortar. */
export function validarCambioTopes(crudo: unknown, actuales: TopesEmpresa): { ok: true; topes: TopesEmpresa } | { ok: false; error: string } {
  if (!crudo || typeof crudo !== "object") return { ok: false, error: "No entendí los topes." };
  const o = crudo as Record<string, unknown>;
  const nuevo = { ...actuales };
  const leer = (clave: keyof TopesEmpresa, min: number, max: number, nombre: string): string | null => {
    if (o[clave] === undefined) return null;
    const v = num(o[clave]);
    if (v === null) return `${nombre}: escribí un número.`;
    if (v < min || v > max) return `${nombre}: tiene que estar entre ${min} y ${max}.`;
    (nuevo as Record<string, number>)[clave] = clave === "tareasPorTurno" ? Math.round(v) : redondo(v);
    return null;
  };
  const error =
    leer("geminiMensualUsd", 0, TOTAL_MENSUAL_USD.gemini, "Tope de Gemini por mes") ??
    leer("claudeMensualUsd", 0, TOTAL_MENSUAL_USD.claude, "Tope de Claude por mes") ??
    leer("topeTareaUsd", LIMITES_TOPES.topeTareaUsd.min, LIMITES_TOPES.topeTareaUsd.max, "Tope por tarea") ??
    leer("tareasPorTurno", LIMITES_TOPES.tareasPorTurno.min, LIMITES_TOPES.tareasPorTurno.max, "Tareas por turno");
  return error ? { ok: false, error } : { ok: true, topes: nuevo };
}

export function mensualDe(proveedor: ProveedorEmpresa, topes: TopesEmpresa): number {
  return proveedor === "gemini" ? topes.geminiMensualUsd : topes.claudeMensualUsd;
}

/** Cupo diario = mensual / 30. */
export function cupoDiarioUsd(mensualUsd: number): number {
  return redondo(Math.max(0, mensualUsd) / DIAS_CUPO);
}

export interface GastoProveedor {
  diaUsd: number;
  mesUsd: number;
}

export type EstadoCupo = "libre" | "aviso" | "cortado";

export interface CupoEvaluado {
  proveedor: ProveedorEmpresa;
  mensualUsd: number;
  cupoDiaUsd: number;
  diaUsd: number;
  mesUsd: number;
  restanteDiaUsd: number;
  restanteMesUsd: number;
  /** Lo que queda hoy sin pasar ni el cupo del día ni el tope del mes. */
  restanteUsd: number;
  /** 0 a 1 (puede pasar de 1 si una llamada se pasó un poco). */
  fraccionDia: number;
  fraccionMes: number;
  estado: EstadoCupo;
  motivo: string;
}

const NOMBRE: Record<ProveedorEmpresa, string> = { gemini: "Gemini", claude: "Claude" };
const usd = (v: number) => `USD ${v.toFixed(2)}`;

/** Corte al 100 % del cupo del día o del tope del mes; aviso al 80 % de cualquiera de los dos. */
export function evaluarCupo(proveedor: ProveedorEmpresa, gasto: GastoProveedor, topes: TopesEmpresa): CupoEvaluado {
  const mensualUsd = mensualDe(proveedor, topes);
  const cupoDiaUsd = cupoDiarioUsd(mensualUsd);
  const diaUsd = Math.max(0, Number(gasto.diaUsd) || 0);
  const mesUsd = Math.max(0, Number(gasto.mesUsd) || 0);
  const restanteDiaUsd = redondo(Math.max(0, cupoDiaUsd - diaUsd));
  const restanteMesUsd = redondo(Math.max(0, mensualUsd - mesUsd));
  const fraccionDia = cupoDiaUsd > 0 ? diaUsd / cupoDiaUsd : 1;
  const fraccionMes = mensualUsd > 0 ? mesUsd / mensualUsd : 1;
  const base = { proveedor, mensualUsd, cupoDiaUsd, diaUsd: redondo(diaUsd), mesUsd: redondo(mesUsd), restanteDiaUsd, restanteMesUsd, restanteUsd: Math.min(restanteDiaUsd, restanteMesUsd), fraccionDia, fraccionMes };
  const n = NOMBRE[proveedor];
  if (mensualUsd <= 0) return { ...base, estado: "cortado", motivo: `${n} de la Oficina tiene tope 0: está apagado.` };
  if (fraccionMes >= 1) return { ...base, estado: "cortado", motivo: `${n} de la Oficina llegó al tope del mes (${usd(mensualUsd)}).` };
  if (fraccionDia >= 1) return { ...base, estado: "cortado", motivo: `${n} de la Oficina llegó al cupo de hoy (${usd(cupoDiaUsd)}). Sigue mañana.` };
  if (fraccionMes >= FRACCION_AVISO) return { ...base, estado: "aviso", motivo: `${n} de la Oficina va por el ${Math.round(fraccionMes * 100)} % del tope del mes.` };
  if (fraccionDia >= FRACCION_AVISO) return { ...base, estado: "aviso", motivo: `${n} de la Oficina va por el ${Math.round(fraccionDia * 100)} % del cupo de hoy.` };
  return { ...base, estado: "libre", motivo: "" };
}

/** Suma un gasto ya hecho y vuelve a evaluar (para cortar en medio de un turno). */
export function sumarGasto(c: CupoEvaluado, usdGastado: number, topes: TopesEmpresa): CupoEvaluado {
  const extra = Math.max(0, Number(usdGastado) || 0);
  return evaluarCupo(c.proveedor, { diaUsd: c.diaUsd + extra, mesUsd: c.mesUsd + extra }, topes);
}

export interface PausaBots {
  pausada: boolean;
  /** Gasto de Gemini del mes que no es de la Oficina (bots y demás), o null si no se pudo medir. */
  botsMesUsd: number | null;
  totalMensualUsd: number;
  fraccion: number | null;
  motivo: string;
}

/**
 * Los bots tienen prioridad: si ya gastaron el 70 % de Gemini del mes, la Oficina se pausa sola.
 * Si no se pudo medir, también se pausa (por las dudas, como el resto de la Oficina).
 */
export function pausaPorBots(botsMesUsd: number | null, totalMensualUsd: number = TOTAL_MENSUAL_USD.gemini): PausaBots {
  if (botsMesUsd === null || !Number.isFinite(botsMesUsd)) {
    return { pausada: true, botsMesUsd: null, totalMensualUsd, fraccion: null, motivo: "No pude medir lo que gastaron los bots en Gemini este mes: por las dudas la empresa no trabaja." };
  }
  const fraccion = totalMensualUsd > 0 ? botsMesUsd / totalMensualUsd : 1;
  if (fraccion >= FRACCION_PAUSA_BOTS) {
    return { pausada: true, botsMesUsd: redondo(botsMesUsd), totalMensualUsd, fraccion, motivo: `Los bots ya usaron el ${Math.round(fraccion * 100)} % de Gemini del mes: la empresa se pausa para dejarles el resto.` };
  }
  return { pausada: false, botsMesUsd: redondo(botsMesUsd), totalMensualUsd, fraccion, motivo: "" };
}

export type OrigenTurno = "cron" | "panel";

export interface DecisionTurno {
  corre: boolean;
  motivo: string;
  /** Qué proveedores se pueden usar en este turno. */
  usaGemini: boolean;
  usaClaude: boolean;
  avisos: string[];
}

/**
 * ¿Corre este turno? El latido automático necesita la empresa encendida y el horario (8 a 22 de
 * Argentina); el botón «Correr un turno ahora» es del dueño y corre igual, con los mismos topes.
 * Toda tarea necesita la revisión de Claude: sin Claude no hay turno. Sin Gemini solo hay código.
 */
export function decidirTurno(i: { encendida: boolean; origen: OrigenTurno; dentroDeHorario: boolean; gemini: CupoEvaluado; claude: CupoEvaluado; pausaBots: PausaBots }): DecisionTurno {
  const avisos = [i.gemini, i.claude].filter((c) => c.estado === "aviso").map((c) => c.motivo);
  const no = (motivo: string): DecisionTurno => ({ corre: false, motivo, usaGemini: false, usaClaude: false, avisos });
  if (i.origen === "cron" && !i.encendida) return no("La empresa está apagada.");
  if (i.origen === "cron" && !i.dentroDeHorario) return no(`Fuera de horario: ${HORARIO.texto.toLowerCase()}.`);
  if (i.pausaBots.pausada) return no(i.pausaBots.motivo);
  if (i.claude.estado === "cortado") return no(`${i.claude.motivo} Sin Claude no hay revisión, así que no se trabaja.`);
  const usaGemini = i.gemini.estado !== "cortado";
  if (!usaGemini) avisos.push(`${i.gemini.motivo} Este turno solo puede proponer código.`);
  return { corre: true, motivo: "", usaGemini, usaClaude: true, avisos };
}

// --- Estimación por tarea -----------------------------------------------------------------------

export interface PrecioMillon {
  entradaMillon: number;
  salidaMillon: number;
}

/** Tokens que se reservan por paso (cota alta: se estima antes de arrancar). */
export const TOKENS_ESTIMADOS = {
  texto: { entrada: 6_000, salida: 2_500 },
  analisis: { entrada: 8_000, salida: 3_000 },
  revision: { entrada: 7_000, salida: 1_800 },
  revisionCodigo: { entrada: 14_000, salida: 1_800 },
} as const;

export function costoTokensUsd(t: { entrada: number; salida: number }, p: PrecioMillon): number {
  return redondo((Math.max(0, t.entrada) * p.entradaMillon + Math.max(0, t.salida) * p.salidaMillon) / 1_000_000);
}

export interface EstimacionTarea {
  tipo: "texto" | "analisis" | "codigo";
  produccion: { proveedor: ProveedorEmpresa; usd: number };
  revision: { proveedor: "claude"; usd: number };
  porProveedor: Record<ProveedorEmpresa, number>;
  totalUsd: number;
}

/**
 * Presupuesto de una tarea antes de arrancar. Texto y análisis: Gemini produce y Claude revisa. Código:
 * el agente programador de Claude tiene como techo todo lo que queda del tope de la tarea después de
 * reservar la revisión (se estima el peor caso: que lo use entero).
 */
export function estimarTarea(tipo: "texto" | "analisis" | "codigo", precios: { gemini: PrecioMillon; claude: PrecioMillon }, topeTareaUsd: number): EstimacionTarea {
  if (tipo === "codigo") {
    const revision = costoTokensUsd(TOKENS_ESTIMADOS.revisionCodigo, precios.claude);
    const produccion = redondo(Math.max(0, topeTareaUsd - revision));
    return { tipo, produccion: { proveedor: "claude", usd: produccion }, revision: { proveedor: "claude", usd: revision }, porProveedor: { gemini: 0, claude: redondo(produccion + revision) }, totalUsd: redondo(produccion + revision) };
  }
  const produccion = costoTokensUsd(TOKENS_ESTIMADOS[tipo], precios.gemini);
  const revision = costoTokensUsd(TOKENS_ESTIMADOS.revision, precios.claude);
  return { tipo, produccion: { proveedor: "gemini", usd: produccion }, revision: { proveedor: "claude", usd: revision }, porProveedor: { gemini: produccion, claude: revision }, totalUsd: redondo(produccion + revision) };
}

/** ¿Entra la tarea? Tope por tarea, cupo del día y tope del mes de cada proveedor que usa. */
export function admitirTarea(est: EstimacionTarea, cupos: { gemini: CupoEvaluado; claude: CupoEvaluado }, topeTareaUsd: number): { ok: true } | { ok: false; motivo: string } {
  if (est.tipo === "codigo" && est.produccion.usd <= 0) return { ok: false, motivo: `El tope por tarea (${usd(topeTareaUsd)}) no alcanza ni para la revisión.` };
  if (est.totalUsd > topeTareaUsd + 1e-9) return { ok: false, motivo: `Se estima en ${usd(est.totalUsd)} y el tope por tarea es ${usd(topeTareaUsd)}.` };
  for (const p of ["gemini", "claude"] as const) {
    const necesita = est.porProveedor[p];
    if (necesita <= 0) continue;
    const c = cupos[p];
    if (c.estado === "cortado") return { ok: false, motivo: c.motivo };
    if (necesita > c.restanteUsd + 1e-9) return { ok: false, motivo: `${NOMBRE[p]} necesita ${usd(necesita)} y hoy quedan ${usd(c.restanteUsd)}.` };
  }
  return { ok: true };
}

/**
 * Corte duro dentro de una llamada: cuántos tokens de salida se pueden pedir sin pasar lo que queda.
 * Devuelve 0 si ni la entrada entra.
 */
export function tokensSalidaParaTope(restanteUsd: number, entradaTokens: number, p: PrecioMillon, maximo: number): number {
  const libre = restanteUsd - (Math.max(0, entradaTokens) * p.entradaMillon) / 1_000_000;
  if (libre <= 0 || p.salidaMillon <= 0) return 0;
  return Math.max(0, Math.min(maximo, Math.floor((libre * 1_000_000) / p.salidaMillon)));
}

// --- Horario -----------------------------------------------------------------------------------

/** Argentina está en UTC−3 todo el año (sin horario de verano desde 2009). */
const DESFASE_AR_MS = -3 * 60 * 60_000;

/** Minutos desde la medianoche en Argentina. */
export function minutosArgentina(ahora: Date): number {
  const ms = ahora.getTime() + DESFASE_AR_MS;
  return ((Math.floor(ms / 60_000) % 1440) + 1440) % 1440;
}

// 12/12 (dueño): «que trabajen 24/7». Los topes de gasto siguen cortando igual.
export const HORARIO = { desde: 0, hasta: 24 * 60, texto: "Las 24 horas, cada 30 minutos" } as const;

/** Dentro del horario de la empresa (hoy, las 24 horas; con 4 minutos de gracia por si el latido llega tarde). */
export function dentroDeHorario(ahora: Date): boolean {
  const m = minutosArgentina(ahora);
  return m >= HORARIO.desde && m <= HORARIO.hasta + 4;
}

/** Próximo latido programado (en punto o y media, dentro del horario), después de `ahora`. */
export function proximoLatido(ahora: Date): Date {
  const media = 30 * 60_000;
  let d = new Date(Math.floor(ahora.getTime() / media) * media + media);
  for (let i = 0; i < 48; i++, d = new Date(d.getTime() + media)) {
    const m = minutosArgentina(d);
    if (m >= HORARIO.desde && m <= HORARIO.hasta) return d;
  }
  return d;
}
