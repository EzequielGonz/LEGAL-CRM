/**
 * Llamada al captado (05/12, pedido del dueño, los 4 rubros). Funciones puras:
 * día y franja de la llamada, cuándo salen los dos recordatorios, qué entiende
 * de la respuesta de la persona y los textos. La hora es la de Argentina
 * (UTC-3, sin horario de verano).
 *
 * Flujo: al captar se crea la cita (próximo día hábil a la mañana, «día a
 * confirmar») y sale una pregunta: qué día (lunes a viernes) y si mañana o
 * tarde. Con la respuesta se corre la cita. Un día antes sale el primer
 * recordatorio y una hora antes el segundo. En cualquier momento la persona
 * puede pedir otro día y todo se reprograma solo.
 */
import type { Area } from "@/lib/supabase/database.types";

export type Franja = "manana" | "tarde";
/** 1 = lunes … 5 = viernes. */
export type DiaHabil = 1 | 2 | 3 | 4 | 5;

export const DIAS_HABILES: { n: DiaHabil; nombre: string }[] = [
  { n: 1, nombre: "Lunes" },
  { n: 2, nombre: "Martes" },
  { n: 3, nombre: "Miércoles" },
  { n: 4, nombre: "Jueves" },
  { n: 5, nombre: "Viernes" },
];

/** Hora de Argentina de cada franja. El equipo la ajusta en Citas. */
export const HORA_FRANJA: Record<Franja, number> = { manana: 10, tarde: 16 };
export const FRANJA_LABEL: Record<Franja, string> = { manana: "a la mañana", tarde: "a la tarde" };
export const LLAMADA_DURACION_MIN = 30;
/** Margen mínimo entre ahora y la llamada para tomar un día como válido. */
const MARGEN_MIN_HORAS = 3;

export const KINDS_LLAMADA = ["llamada_pregunta", "recordatorio_dia_antes", "recordatorio_1h"] as const;
export type KindLlamada = (typeof KINDS_LLAMADA)[number];
export function esKindLlamada(v: unknown): v is KindLlamada {
  return typeof v === "string" && (KINDS_LLAMADA as readonly string[]).includes(v);
}

/**
 * Plantillas de Meta (categoría «utilidad») para cuando la ventana de 24 h está cerrada.
 * Día antes: {{1}} cuándo («el martes 8 a la tarde»), {{2}} quién llama. Una hora: {{1}} quién llama.
 */
export const PLANTILLA_RECORDATORIO: Record<Exclude<KindLlamada, "llamada_pregunta">, string> = {
  recordatorio_dia_antes: "recordatorio_llamada_dia_antes",
  recordatorio_1h: "recordatorio_llamada_1h",
};

const AR_MS = 3 * 3600 * 1000;

/** Fecha de Argentina (AAAA-MM-DD) y día de la semana (0 domingo … 6 sábado). */
function partesAR(d: Date): { fecha: string; dow: number } {
  const ar = new Date(d.getTime() - AR_MS);
  return { fecha: ar.toISOString().slice(0, 10), dow: ar.getUTCDay() };
}

function instanteAR(fecha: string, hora: number): Date {
  return new Date(Date.parse(`${fecha}T00:00:00Z`) + (hora + 3) * 3600 * 1000);
}

function sumarDias(fecha: string, n: number): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/**
 * Instante de la llamada. Con día: la próxima vez que cae ese día (hoy vale si
 * faltan al menos 3 horas). Sin día: el próximo día hábil. Sin franja: mañana.
 */
export function instanteLlamada(now: Date, dia: DiaHabil | null, franja: Franja | null): Date {
  const f = franja ?? "manana";
  const hoy = partesAR(now).fecha;
  for (let i = 0; i <= 14; i++) {
    const fecha = sumarDias(hoy, i);
    const dow = new Date(`${fecha}T12:00:00Z`).getUTCDay();
    if (dow === 0 || dow === 6) continue;
    if (dia !== null && dow !== dia) continue;
    const t = instanteAR(fecha, HORA_FRANJA[f]);
    if (t.getTime() - now.getTime() < MARGEN_MIN_HORAS * 3600 * 1000) continue;
    return t;
  }
  // No debería pasar: siempre hay un día hábil en 14 días.
  return instanteAR(sumarDias(hoy, 1), HORA_FRANJA[f]);
}

/**
 * Cuándo sale el primer recordatorio: el día hábil anterior (lunes a sábado,
 * como la franja de envíos) a la misma hora de la llamada. Si ya pasó, no sale
 * (la confirmación del día ya avisó).
 */
export function instanteDiaAntes(inicio: Date, now: Date): Date | null {
  let t = new Date(inicio.getTime() - 24 * 3600 * 1000);
  if (partesAR(t).dow === 0) t = new Date(t.getTime() - 24 * 3600 * 1000);
  return t.getTime() - now.getTime() > 5 * 60 * 1000 ? t : null;
}

/** El segundo recordatorio: una hora antes. Si ya pasó, no sale. */
export function instanteUnaHora(inicio: Date, now: Date): Date | null {
  const t = new Date(inicio.getTime() - 3600 * 1000);
  return t.getTime() > now.getTime() ? t : null;
}

/** Franja de un instante según su hora de Argentina. */
export function franjaDe(inicio: Date): Franja {
  const h = new Date(inicio.getTime() - AR_MS).getUTCHours();
  return h < 13 ? "manana" : "tarde";
}

export function diaDe(inicio: Date): DiaHabil | null {
  const dow = partesAR(inicio).dow;
  return dow >= 1 && dow <= 5 ? (dow as DiaHabil) : null;
}

/** «el martes 9 a la mañana» (o «a las 11:30» si la hora no es la de la franja). */
export function cuandoTexto(inicio: Date): string {
  const ar = new Date(inicio.getTime() - AR_MS);
  const nombre = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"][ar.getUTCDay()];
  const h = ar.getUTCHours();
  const m = ar.getUTCMinutes();
  const f = franjaDe(inicio);
  const hora = m === 0 && h === HORA_FRANJA[f] ? FRANJA_LABEL[f] : `a las ${h}:${String(m).padStart(2, "0")}`;
  return `el ${nombre} ${ar.getUTCDate()} ${hora}`;
}

// ---------------------------------------------------------------------------
// Lo que dice la persona
// ---------------------------------------------------------------------------

export interface Preferencia {
  dia: DiaHabil | null;
  franja: Franja | null;
  /** Pide cambiar o dice que no puede, sin decir cuándo. */
  pideCambio: boolean;
}

function normalizar(t: string): string {
  return t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();
}

const DIA_PALABRA: [RegExp, DiaHabil][] = [
  [/\blunes\b/, 1],
  [/\bmartes\b/, 2],
  [/\bmiercoles\b/, 3],
  [/\bjueves\b/, 4],
  [/\bviernes\b/, 5],
];

/**
 * Entiende «el martes a la tarde», «3», «jueves», «mañana a la mañana»,
 * «hoy a la tarde», «no puedo, mejor otro día». Ante la duda no inventa: deja
 * el dato en null y la persona del equipo lo ve en el chat.
 */
export function interpretarPreferencia(texto: string, now: Date): Preferencia {
  const t = normalizar(texto);
  let dia: DiaHabil | null = null;
  const nombrados = DIA_PALABRA.filter(([re]) => re.test(t));
  if (nombrados.length === 1) dia = nombrados[0][1];
  // Respuesta al menú: un número solo («3», «el 3», «opcion 3»).
  if (!dia && nombrados.length === 0) {
    const m = t.match(/^(?:el |opcion |la )?([1-5])[.)]?$/);
    if (m) dia = Number(m[1]) as DiaHabil;
  }

  let franja: Franja | null = null;
  const franjaManana = /\b(a|por|de|en) la manana\b|\bde manana\b|\btemprano\b|\bantes del mediodia\b/.test(t);
  const franjaTarde = /\btarde\b|\bdespues del mediodia\b/.test(t) && !/\bmas tarde\b|\bes tarde\b/.test(t);
  if (franjaManana && !franjaTarde) franja = "manana";
  else if (franjaTarde && !franjaManana) franja = "tarde";

  // Relativos: «hoy», «mañana» (cuando no es la franja) y «pasado mañana».
  if (!dia && nombrados.length === 0) {
    const sinFranja = t.replace(/\b(a|por|de|en) la manana\b|\bde manana\b/g, " ");
    let offset: number | null = null;
    if (/\bpasado manana\b/.test(sinFranja)) offset = 2;
    else if (/\bmanana\b/.test(sinFranja)) offset = 1;
    else if (/\bhoy\b/.test(sinFranja)) offset = 0;
    if (offset !== null) {
      const fecha = sumarDias(partesAR(now).fecha, offset);
      const dow = new Date(`${fecha}T12:00:00Z`).getUTCDay();
      if (dow >= 1 && dow <= 5) dia = dow as DiaHabil;
    }
  }

  const pideCambio =
    /\b(no (puedo|voy a poder|llego|estoy|me queda)|otro dia|otra hora|otro horario|cambiar|reprogram|posterg|mejor (el|otro|a la)|no me sirve)\b/.test(t);
  return { dia, franja, pideCambio };
}

// ---------------------------------------------------------------------------
// Textos (cortos, en voseo, sin prometer resultados ni precios)
// ---------------------------------------------------------------------------

const QUIEN: Record<Area, string> = {
  civil: "un abogado del estudio",
  penal: "un abogado del estudio",
  coberturas_medicas: "un asesor",
  agencia_0km: "un asesor comercial",
  marketing: "una persona de nuestro equipo",
};

export function quienLlama(area: Area): string {
  return QUIEN[area] ?? "una persona de nuestro equipo";
}

function hola(nombre: string | null): string {
  return nombre ? `Hola ${nombre}` : "Hola";
}

/** Sale apenas queda captado: el menú de días y la franja. */
export function textoPreguntaDia(area: Area, nombre: string | null): string {
  return [
    `${hola(nombre)}, para coordinar el llamado de ${quienLlama(area)}: ¿qué día te queda mejor?`,
    "1. Lunes\n2. Martes\n3. Miércoles\n4. Jueves\n5. Viernes",
    "Y decime si preferís a la mañana o a la tarde.",
  ].join("\n\n");
}

export function textoConfirmacion(area: Area, inicio: Date): string {
  return `¡Listo! Te llama ${quienLlama(area)} ${cuandoTexto(inicio)}. Si en algún momento necesitás cambiar el día, escribinos por acá.`;
}

export function textoPedirDia(): string {
  return "Sin problema. ¿Qué día te queda mejor, de lunes a viernes? ¿A la mañana o a la tarde?";
}

export function textoRecordatorioDiaAntes(area: Area, nombre: string | null, inicio: Date): string {
  return `${hola(nombre)}, te recordamos que ${cuandoTexto(inicio)} te llama ${quienLlama(area)}. Si ese día no podés, escribinos por acá y lo pasamos al día que quieras.`;
}

export function textoRecordatorioUnaHora(area: Area, nombre: string | null): string {
  return `${hola(nombre)}, en una hora te llama ${quienLlama(area)}. Si no podés atender, decinos por acá qué día te queda bien y lo reprogramamos.`;
}
