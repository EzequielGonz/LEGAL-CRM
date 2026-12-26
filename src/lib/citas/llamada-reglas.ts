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
  /** «Hoy no, el lunes»: descarta un día y nombra otro. No se le vuelve a preguntar: lo coordina una persona (25/12). */
  nombraOtro?: true;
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
 * Palabras que pueden acompañar a un día o una franja sin cambiarles el sentido. Si aparece cualquier otra («el lunes
 * me despidieron», «a la tarde trabajo», «hasta mañana»), nombrar un día no es elegirlo: lo ve una persona (25/12).
 */
const ACOMPANAN = new Set(
  (
    "a al la las el los en de del por para y o u que me te se le si solo ok oka okey dale bueno bien listo perfecto genial barbaro joya hola buen buenas buenos dia dias " +
    "tardes gracias muchas porfa porfavor favor mejor mejores prefiero preferiria preferentemente preferible puede puedo podria podrian podemos pueden ser seria sea estaria esta queda quedaria " +
    "sirve conviene quiero elijo opcion entonces mismo cualquier cualquiera proximo siguiente este viene cambiar cambialo cambienlo pasar pasalo pasenlo reprogramar " +
    "llamame llamenme llamen llamar llamado llamada lunes martes miercoles jueves viernes hoy manana tarde temprano"
  ).split(" ")
);

/** «no», «menos», «salvo»…: la frase descarta algo; el día o la franja que nombra puede ser justo lo descartado. */
const DESCARTA = /\b(no|ni|menos|salvo|excepto|tampoco|nunca|imposible)\b/;

/** «A la mañana» es la franja, no el día siguiente. */
const LA_MANANA = /\b(a|por|de|en) la manana\b|\bde manana\b/g;

const DIA_O_FRANJA = "(?:hoy|manana|lunes|martes|miercoles|jueves|viernes|tarde|temprano)";

/** «El lunes no», «a la tarde imposible», «menos el jueves»: deja un día o una franja, aunque no diga «cambiar» (25/12). */
const DEJA_UN_DIA = new RegExp(
  `\\b${DIA_O_FRANJA},? (?:no|imposible|tampoco|nunca)(?: (?:puedo|llego|estoy|voy a poder|me (?:queda|sirve|viene|conviene)))?(?= *(?:[.,;!]|$|mejor|gracias|porfa|por favor))` +
    `|(?<!mas o )\\b(?:menos|salvo|excepto|imposible)(?: para)? (?:(?:el|a la|por la|los) )?${DIA_O_FRANJA}\\b`
);

/** Lo mismo con el «no» adelante: «no puedo el lunes», «ni a la tarde». */
const NO_PUEDE_UN_DIA = new RegExp(`\\b(?:no (?:puedo|llego|estoy|voy a poder)|ni) (?:(?:el|a la|por la|los) )?${DIA_O_FRANJA}\\b`, "g");

/** ¿Queda algún día o franja nombrado después de sacar lo que descarta? */
function nombraOtroDia(t: string): boolean {
  const resto = t
    .replace(/\b(hoy|manana|lunes|martes|miercoles|jueves|viernes) (?:a|por) la (?:manana|tarde)\b/g, "$1")
    .replace(new RegExp(DEJA_UN_DIA.source, "g"), " ")
    .replace(new RegExp(`\\b${DIA_O_FRANJA},? (?:no|imposible|tampoco|nunca)\\b`, "g"), " ")
    .replace(NO_PUEDE_UN_DIA, " ");
  return new RegExp(`\\b${DIA_O_FRANJA}\\b`).test(resto);
}

/** «Gracias, buen lunes»: es un saludo, no una elección (25/12). */
const SALUDO_CON_DIA = /\b(?:(?:que )?teng(?:as|an) )?(?:un )?buen (?:lunes|martes|miercoles|jueves|viernes)\b/g;

/** El menú contestado con su número y la franja: «3 a la tarde», «3, tarde». «3 de la tarde» es una hora. */
const MENU_Y_FRANJA = /^(?:el |la |opcion )?([1-5])[.,)]? ?(?:(?:a|por) la )?(manana|tarde)[.!]?$/;

/** ¿Contesta el menú de días con su número? Solo vale mientras el día está a confirmar: después puede ser una hora. */
export function esRespuestaAlMenu(texto: string): boolean {
  return /^\D{0,8}[1-5]\D{0,2}$/.test(texto.trim()) || MENU_Y_FRANJA.test(normalizar(texto));
}

const PIDE_CAMBIO =
  /\b(no (puedo|voy a poder|llego|estoy|me queda)|otro dia|otra hora|otro horario|cambiar|reprogram|posterg|mejor (el|otro|a la)|no me sirve)\b/;

/**
 * Entiende «el martes a la tarde», «3», «jueves», «mañana a la mañana»,
 * «hoy a la tarde», «no puedo, mejor otro día», «no puedo, mejor el jueves». Ante la duda no inventa: deja
 * el dato en null y la persona del equipo lo ve en el chat.
 */
export function interpretarPreferencia(texto: string, now: Date): Preferencia {
  // «Por lo menos a la tarde», «al menos el jueves»: ese «menos» no descarta nada (25/12).
  const t = normalizar(texto).replace(SALUDO_CON_DIA, " ").replace(/\b(?:por lo|al) menos\b/g, " ").replace(/\s+/g, " ").trim();
  const pideCambio = PIDE_CAMBIO.test(t) || DEJA_UN_DIA.test(t);
  const nada: Preferencia = { dia: null, franja: null, pideCambio };
  if (!DESCARTA.test(t)) return { ...elegido(t, now), pideCambio };
  // «No puedo el lunes, mejor el jueves»: vale solo lo que propone después de «mejor», si eso no descarta nada.
  const [antes, propuesta, ...mas] = t.split(/\bmejor\b/);
  if (propuesta === undefined) return pideCambio && nombraOtroDia(t) ? { ...nada, nombraOtro: true } : nada;
  if (mas.length || DESCARTA.test(propuesta)) return nada;
  // «No me queda mejor el jueves»: el «no» va con «mejor», no propone nada.
  if (/\bno( (me|te|nos|se))?( (queda|viene|va|es|seria|esta|sirve|resulta))? $/.test(antes)) return nada;
  const p = elegido(propuesta, now);
  // «No puedo el jueves, mejor a la tarde»: descartó un día y no dijo otro; la llamada quedaría justo en ese.
  const diaDescartado = /\b(hoy|manana|lunes|martes|miercoles|jueves|viernes)\b/.test(antes.replace(LA_MANANA, " "));
  if (!p.dia && diaDescartado) return nada;
  return { ...p, pideCambio };
}

/**
 * Lo que rodea al día cuando alguien acepta: «sí, que me llame el abogado el miércoles a la tarde» (26/12). «Estudio»,
 * «equipo» y «persona» solo con artículo: «el lunes estudio» cuenta otra cosa.
 */
const AL_ACEPTAR =
  /\b(?:(?:con )?(?:el|la|los|las|un|una|algun|alguna) )?(?:abogad[oa]s?|asesor(?:a|es|as)?|profesional(?:es)?|especialistas?|vendedor(?:a|es)?)\b|\b(?:con )?(?:el estudio|el equipo|una persona|alguien)\b|\bque (?:me|nos) (?:llame|contacten?)\b|\bque se (?:comuniquen?|contacten?)(?: conmigo)?\b|\b(?:acepto|claro|obvio|de acuerdo|esta bien|por whatsapp|por telefono)\b/g;

const UN_DIA_MS = 24 * 3600 * 1000;

/**
 * El día y la franja que la persona ya dijo al aceptar la llamada (26/12: le agendaban otro y se lo volvían a preguntar).
 * Mismas reglas que la respuesta al menú, sin el menú: un número suelto acá no es un día. Si duda, los dos en null.
 * `dicho`: cuándo lo escribió («mañana» es desde ese momento).
 */
export function preferenciaAlAceptar(texto: string | null | undefined, now: Date, dicho: Date = now): { dia: DiaHabil | null; franja: Franja | null } {
  const nada = { dia: null, franja: null };
  // «El lunes llamé»: cuenta algo que ya pasó. Se mira antes de sacar los acentos.
  if (!texto || /\bllamé\b/i.test(texto.normalize("NFC")) || now.getTime() - dicho.getTime() > UN_DIA_MS) return nada;
  const t = normalizar(texto).replace(/[¡!¿?«»"()]/g, " ");
  if (t.length > 120) return nada;
  const resto = t.replace(AL_ACEPTAR, " ").replace(/\s+/g, " ").replace(/^[\s,.;:]+|[\s,.;:]+$/g, "");
  if (!resto || esRespuestaAlMenu(resto)) return nada;
  const p = interpretarPreferencia(resto, dicho);
  if (p.pideCambio && !p.dia) return nada;
  // «El jueves 4»: vale solo si es la fecha de ese día. Acá no hay menú: puede ser de otro mes.
  const numeros = resto.match(/\d+/g) ?? [];
  if (numeros.length && (!p.dia || numeros.some((n) => Number(n) !== Number(partesAR(instanteLlamada(now, p.dia, p.franja)).fecha.slice(8))))) return nada;
  // «El jueves» dicho un jueves a la noche caería en una semana: lo confirma la persona.
  if (p.dia && instanteLlamada(now, p.dia, p.franja).getTime() - now.getTime() > 6.5 * UN_DIA_MS) return nada;
  return { dia: p.dia, franja: p.franja };
}

/** El bot le preguntó, y solo eso, cuándo le queda bien que lo llamen (no cuándo fue el accidente ni qué día puede ir). */
function preguntaCuandoLlamar(t: string): boolean {
  return (
    /\b(?:llam|contact|comuni)\w*/.test(t) &&
    /\b(?:te|les?) (?:queda|quedaria|viene|vendria|conviene|resulta|sirve|gustaria)\b|\bdisponib|\bque dia (?:prefer|podes|podrias|puede)|\b(?:manana|tarde) o (?:a|por) la (?:manana|tarde)\b/.test(t) &&
    (t.match(/\b(?:que dias?|cuando)\b/g) ?? []).length <= 1 &&
    !/\b(?:fue|paso|ocurrio|sucedio)\b/.test(t)
  );
}

/** «Ok», «gracias», «👍»: acusa recibo y no cambia nada. Cualquier otra cosa puede ser un cambio. */
const SOLO_ACUSE = /^(?:(?:ok|oka|okey|okay|dale|si|bueno|listo|perfecto|genial|barbaro|joya|buenisimo|gracias|muchas|mil)(?![a-z0-9])[\s,.!]*|[\u{1F44D}\u{1F64F}\u{1F44C}\u{1F91D}\u{1F3FB}-\u{1F3FF}\u2705\s]+)+$/u;
export function soloAcusaRecibo(texto: string | null | undefined): boolean {
  return SOLO_ACUSE.test(normalizar(texto ?? ""));
}

export interface MensajeDeLaCharla {
  id: string;
  direction: string;
  body: string | null;
  created_at: string;
}

/**
 * El día que quedó acordado en la charla, desde el mensaje en que aceptó (26/12). Se mira ese mensaje entero, no la frase
 * citada. Después, el día queda solo si lo que escribe es un acuse («ok», «gracias»): «mejor dejalo», «justo trabajo» o un
 * audio lo anulan, y se le pregunta. Un día dicho después vale solo si contesta cuándo le queda bien que lo llamen.
 * `mensajes`, del más viejo al más nuevo.
 */
export function diaAcordado(mensajes: MensajeDeLaCharla[], aceptoId: string | null | undefined, now: Date): { dia: DiaHabil | null; franja: Franja | null } {
  const nada = { dia: null, franja: null };
  const desde = aceptoId ? mensajes.findIndex((m) => m.id === aceptoId) : -1;
  if (desde < 0 || mensajes[desde].direction !== "entrante") return nada;
  let acordado = preferenciaAlAceptar(mensajes[desde].body, now, new Date(mensajes[desde].created_at));
  let pregunta = "";
  for (const m of mensajes.slice(desde + 1)) {
    if (m.direction !== "entrante") pregunta = normalizar(m.body ?? "");
    else if (!soloAcusaRecibo(m.body)) acordado = preguntaCuandoLlamar(pregunta) ? preferenciaAlAceptar(m.body, now, new Date(m.created_at)) : nada;
  }
  return acordado;
}

const CON_HORA = /\b(?:(?:a|para|tipo|desde|despues de|antes de|como a) )?las? \d{1,2}(?:[:.]\d{2})?(?: ?(?:hs?|horas?))?\b|\b\d{1,2}[:.]\d{2}(?: ?(?:hs?|horas?))?\b|\b\d{1,2} ?(?:hs?|horas?)\b/g;

/**
 * «Jueves a las 17hs»: eligió día y hora. El sistema agenda por franja, así que lo coordina una persona. «El lunes entro a
 * las 9» cuenta otra cosa: solo vale si no dice nada más.
 */
export function nombraDiaYHora(texto: string): boolean {
  const t = normalizar(texto);
  const sinHora = t.replace(CON_HORA, " ");
  if (sinHora === t || !/\b(?:manana|lunes|martes|miercoles|jueves|viernes)\b/.test(sinHora) || DESCARTA.test(t)) return false;
  return (sinHora.match(/[a-z0-9ñ]+/g) ?? []).every((p) => ACOMPANAN.has(p));
}

/** «Ok, el lunes a las 10» cuando la llamada es el lunes a las 10: la está confirmando, no la cambia. */
export function repiteLaLlamada(texto: string, inicio: Date): boolean {
  const t = normalizar(texto);
  const dia = DIA_PALABRA.find(([re]) => re.test(t))?.[1];
  const hora = Number((t.match(CON_HORA)?.[0].match(/\d{1,2}/) ?? [])[0]);
  const ar = new Date(inicio.getTime() - 3 * 3600 * 1000).getUTCHours();
  return dia === diaDe(inicio) && !/\d[:.](?!00)\d{2}/.test(t) && (hora === ar || hora + 12 === ar);
}

/** El día y la franja que elige una frase que no descarta nada. Los dos en null si dice algo más que eso. */
function elegido(t: string, now: Date): { dia: DiaHabil | null; franja: Franja | null } {
  const nada = { dia: null, franja: null };
  // Respuesta al menú: un número solo («3», «el 3», «opcion 3»).
  const menu = t.match(/^(?:el |opcion |la )?([1-5])[.)]?$/);
  if (menu) return { dia: Number(menu[1]) as DiaHabil, franja: null };
  const menuYFranja = t.match(MENU_Y_FRANJA);
  if (menuYFranja) return { dia: Number(menuYFranja[1]) as DiaHabil, franja: menuYFranja[2] === "tarde" ? "tarde" : "manana" };
  // «El martes a las 2»: es una hora, no el lugar en el menú. La coordina una persona.
  if (/\blas? \d/.test(t)) return nada;

  // «Pasado mañana» y «antes/después del mediodía» valen enteros; sueltos no («el martes pasado», «antes del jueves»).
  const palabras = t.replace(/\bpasado manana\b|\b(antes|despues) del mediodia\b/g, " ").match(/[a-z0-9ñ]+/g) ?? [];
  const numeros = palabras.filter((p) => /^\d+$/.test(p)).map(Number);
  if (palabras.some((p) => !/^\d+$/.test(p) && !ACOMPANAN.has(p))) return nada;

  const nombrados = DIA_PALABRA.filter(([re]) => re.test(t));
  // Dos días («lunes o martes a la tarde»): no elige.
  if (nombrados.length > 1) return nada;
  // «Mañana o tarde», «hoy o mañana»: le da igual, no elige el día siguiente. Con un día nombrado, vale el día.
  const leDaIgual = /\b(hoy|manana|tarde|temprano) (o|u) /.test(t);
  if (leDaIgual && !nombrados.length) return nada;
  // «Quiero cambiar el martes» puede ser el día que deja: solo vale «cambiar al martes» o «para el martes».
  if (nombrados.length === 1 && /\b(cambi|pas(ar|a|en)lo|pasar|reprogramar)/.test(t) && !/\b(al|para el|mejor el) /.test(t)) return nada;
  let dia: DiaHabil | null = nombrados.length === 1 ? nombrados[0][1] : null;

  let franja: Franja | null = null;
  const franjaManana = /\b(a|por|de|en) la manana\b|\bde manana\b|\btemprano\b|\bantes del mediodia\b/.test(t);
  const franjaTarde = /\btarde\b|\bdespues del mediodia\b/.test(t) && !/\bmas tarde\b|\bes tarde\b/.test(t);
  if (leDaIgual) franja = null;
  else if (franjaManana && !franjaTarde) franja = "manana";
  else if (franjaTarde && !franjaManana) franja = "tarde";

  // «El martes que viene» dicho un martes no es hoy: cuál es lo confirma una persona.
  if (dia !== null && dia === partesAR(now).dow && /\b(proximo|que viene|siguiente)\b/.test(t)) return nada;

  // Relativos: «hoy», «mañana» (cuando no es la franja) y «pasado mañana».
  if (!dia) {
    const sinFranja = t.replace(LA_MANANA, " ");
    let offset: number | null = null;
    if (/\bpasado manana\b/.test(sinFranja)) offset = 2;
    else if (/\bmanana\b/.test(sinFranja)) offset = 1;
    else if (/\bhoy\b/.test(sinFranja)) offset = 0;
    if (offset !== null) {
      const fecha = sumarDias(partesAR(now).fecha, offset);
      const dow = new Date(`${fecha}T12:00:00Z`).getUTCDay();
      // Cae en fin de semana, o ya no se llega («hoy a la mañana» al mediodía): no se corre a otro día por su cuenta.
      if (dow < 1 || dow > 5 || partesAR(instanteLlamada(now, dow as DiaHabil, franja)).fecha !== fecha) return nada;
      dia = dow as DiaHabil;
    }
  }

  // Un número suelto solo se entiende si es la fecha de ese día («el jueves 24») o su lugar en el menú («3 miércoles»).
  if (numeros.length) {
    const fecha = dia ? Number(partesAR(instanteLlamada(now, dia, franja)).fecha.slice(8)) : null;
    if (numeros.length > 1 || (numeros[0] !== fecha && numeros[0] !== dia)) return nada;
  }
  return { dia, franja };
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
