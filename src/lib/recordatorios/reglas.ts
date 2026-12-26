/**
 * Recordatorios por contacto (05/12, plan B2). Reglas puras: entender «recordame llamar el martes 10 h»,
 * posponer, elegir los del día y mostrar la fecha en palabras. Hora de Buenos Aires (UTC−3, sin horario
 * de verano). Sin base ni reloj propio: quien llama pasa «ahora», así se prueba sin red.
 */

const OFFSET_MS = 3 * 3_600_000;
const DIA_MS = 86_400_000;
/** Hora por defecto cuando se dice el día y no la hora. */
export const HORA_POR_DEFECTO = 9;
export const LARGO_MAXIMO = 200;

/** Motivo de archivo (10/12): los mismos límites en el campo y en el servidor, con el mismo mensaje. */
export const MOTIVO_MIN = 3;
export const MOTIVO_MAX = 200;
export const MENSAJE_MOTIVO = "Escribí por qué lo archivás (unas palabras alcanzan).";
/** El motivo limpio si sirve, o null (corto o vacío). Pura. */
export function motivoDeArchivo(v: unknown): string | null {
  const m = String(v ?? "").trim().slice(0, MOTIVO_MAX);
  return m.length >= MOTIVO_MIN ? m : null;
}

export const ORIGENES = ["ficha", "chat", "hoy"] as const;
export type OrigenRecordatorio = (typeof ORIGENES)[number];
export const OPCIONES_POSPONER = ["una_hora", "manana", "semana"] as const;
export type OpcionPosponer = (typeof OPCIONES_POSPONER)[number];
export const ROTULO_POSPONER: Record<OpcionPosponer, string> = { una_hora: "En una hora", manana: "Mañana 9 h", semana: "En una semana" };

export const esOrigen = (v: unknown): v is OrigenRecordatorio => typeof v === "string" && (ORIGENES as readonly string[]).includes(v);
export const esOpcionPosponer = (v: unknown): v is OpcionPosponer => typeof v === "string" && (OPCIONES_POSPONER as readonly string[]).includes(v);

/** Partes de la fecha en Buenos Aires. */
function partesAR(d: Date) {
  const a = new Date(d.getTime() - OFFSET_MS);
  return { anio: a.getUTCFullYear(), mes: a.getUTCMonth(), dia: a.getUTCDate(), hora: a.getUTCHours(), minuto: a.getUTCMinutes(), semana: a.getUTCDay() };
}

/** Instante de una fecha y hora de Buenos Aires. */
function instanteAR(anio: number, mes: number, dia: number, hora: number, minuto = 0): Date {
  return new Date(Date.UTC(anio, mes, dia, hora, minuto) + OFFSET_MS);
}

/** Fin del día de hoy en Buenos Aires (el primer instante de mañana). */
export function finDelDiaAR(ahora: Date): Date {
  const p = partesAR(ahora);
  return instanteAR(p.anio, p.mes, p.dia + 1, 0, 0);
}

const DIAS = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];
const DIAS_TEXTO = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const NUMEROS: Record<string, number> = { un: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, quince: 15 };

/** 25/12: lo que no se entiende con seguridad se pide de nuevo; antes se guardaba para otro día sin avisar. */
export const TEXTO_FECHA_DUDOSA = "No se entiende para qué día. Escribí la fecha así: «15/1 10 h».";
export const TEXTO_HORA_DUDOSA = "No se entiende a qué hora. Escribila así: «el lunes 14:30».";
export const TEXTO_DOS_FECHAS = "Hay más de una fecha. Dejá solo la del recordatorio, por ejemplo: «15/1 10 h llamar».";
const NO_EXISTE = "Esa fecha no existe. Revisá el día y el mes.";
/** Un número que no es la hora («10 h», «10:30») ni parte de una fecha con barras. */
const NUMERO_SUELTO = "(\\d{1,2})\\b(?!\\s?(?:h|hs|horas|hrs|am|pm|de la (?:manana|tarde|noche))\\b|[:./-]\\d)";
/** Partes de una frase que hablan de un día y nadie resolvió. */
const FECHA_SIN_RESOLVER = new RegExp(
  `\\b\\d{1,2} de (?:${MESES.join("|")}|setiembre)\\b|\\b(?:semana|mes|quincena|ano)s? (?:que viene|proxim[oa]|entrante|siguiente)\\b|\\b(?:proxim[oa]|est[ea]|otr[oa]|fin de|fines de|principios de|mediados de) (?:semana|mes|quincena|ano|${MESES.join("|")}|setiembre)\\b|\\b(?:en|dentro de) \\S+ (?:semana|mes|quincena|ano)(?:s|es)?\\b`
);

/** Una hora dicha de un modo que no se sabe convertir: antes quedaba para las 9 sin avisar (25/12). */
const HORA_SIN_RESOLVER =
  /\b\d{1,2} menos (?:cuarto|diez|veinte|cinco)\b|\b(?:antes|despues|a partir|desde|hasta) (?:de )?las? \d{1,2}\b|\bentre las? \d{1,2} y (?:las? )?\d{1,2}\b|\bde \d{1,2} a \d{1,2}\b(?! (?:dias|semanas|mes|meses|anos|personas|cuotas|pesos|mil|millones)\b)/;
/** Lo mismo, dicho del tema y no del día: «la cuota de este mes», «el informe del mes que viene». */
const VAGA_DEL_TEMA = /\b([a-z]+) (?:de|del)(?: (?:el|la|los|las))?$/;

/**
 * Partes de una frase que nombran un día. Si hay dos separadas («llamar el lunes, chocó el 5 de diciembre») no se sabe
 * cuál es la del recordatorio (25/12).
 */
const DIA_NOMBRADO = new RegExp(
  "\\b(?:" +
    [
      `(?<fecha>\\d{1,2}[/-]\\d{1,2}(?:[/-]\\d{2,4})?|\\d{1,2} de (?:${MESES.join("|")}|setiembre)(?: (?:de|del) \\d{4})?)`,
      `(?<plazo>(?:dentro de|en) (?:\\d{1,3}|${Object.keys(NUMEROS).join("|")}) (?:horas?|minutos?|min|dias?|semanas?|mes(?:es)?))`,
      "(?<semana>semana que viene|proxima semana|semana proxima|semana entrante)",
      "(?<cerca>pasado manana|(?<!\\b(?:a|por) la )manana|hoy)",
      // «Llamar a Domingo» es una persona.
      "(?<dia>lunes|martes|miercoles|jueves|viernes|sabado|(?<!\\b(?:a|con|don) )domingo)",
      `el (?:dia )?(?<suelto>${NUMERO_SUELTO})(?! de (?:${MESES.join("|")}|setiembre))`,
    ].join("|") +
    ")\\b",
  "g"
);
type Nombrado = { tipo: "fecha" | "plazo" | "semana" | "cerca" | "dia" | "suelto"; texto: string; desde: number; hasta: number };
/** Lo que puede ir entre dos partes de un mismo día: la hora, la franja y las palabritas («el martes 10 h de la semana que viene»). */
const UNE = /\b(?:a las? )?\d{1,2}(?:[:.]\d{2})?(?: ?(?:h|hs|horas|hrs|am|pm))?\b|\b(?:a|por) la (?:manana|tarde|noche)\b|\bal mediodia\b|\b(?:de|del|el|la|este|dia)\b|[\s,;.()]/g;

/** «El 2 piso», «el 1 presupuesto»: puede no ser una fecha. Vale al principio, al final o seguido de la hora. */
function esDiaDelMes(t: string, desde: number, hasta: number): boolean {
  const despues = t.slice(hasta).trim();
  return !despues || !t.slice(0, desde).trim() || /^(?:a la|por la|al mediodia|(?:el )?(?:lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b|\d{1,2}(?:[:.]\d{2})? ?(?:h|hs|horas|hrs|am|pm)?\b)/.test(despues);
}

function diasNombrados(t: string): Nombrado[] {
  const out: Nombrado[] = [];
  for (const m of t.matchAll(DIA_NOMBRADO)) {
    const tipo = (Object.entries(m.groups ?? {}).find(([, v]) => v !== undefined)?.[0] ?? "dia") as Nombrado["tipo"];
    const n = { tipo, texto: m[0], desde: m.index, hasta: m.index + m[0].length };
    if (tipo !== "suelto" || esDiaDelMes(t, n.desde, n.hasta)) out.push(n);
  }
  return out;
}

/** ¿Las dos partes son un solo día? «El viernes 15 de enero», «el martes de la semana que viene», «mañana sábado». */
function esElMismoDia(t: string, a: Nombrado, b: Nombrado, hoy: { anio: number; mes: number; dia: number }): boolean {
  if (t.slice(a.hasta, b.desde).replace(UNE, "")) return false;
  const de = (tipo: Nombrado["tipo"]) => [a, b].find((x) => x.tipo === tipo);
  const cerca = de("cerca");
  const dia = de("dia");
  // «El 15/1 el lunes»: el día viene después de la fecha y se perdía sin comprobar si coinciden.
  if (dia && a.tipo === "suelto") return false;
  if (dia && a.tipo === "fecha") return diaDeLaFecha(a.texto, hoy) === DIAS.indexOf(dia.texto);
  if (dia) return !!(de("fecha") || de("semana") || de("suelto")) || (!!cerca && diaDeSemana(hoy.anio, hoy.mes, hoy.dia + sumaDe(cerca.texto)) === DIAS.indexOf(dia.texto));
  const fecha = /^(\d{1,2})[/-](\d{1,2})/.exec(de("fecha")?.texto ?? "");
  if (!cerca || !fecha) return false;
  const f = new Date(Date.UTC(hoy.anio, hoy.mes, hoy.dia + sumaDe(cerca.texto)));
  return f.getUTCDate() === Number(fecha[1]) && f.getUTCMonth() + 1 === Number(fecha[2]);
}
/** Qué día de la semana cae «15/1» o «15 de enero» (sin año, la próxima vez que venga); null si no existe. */
function diaDeLaFecha(texto: string, hoy: { anio: number; mes: number; dia: number }): number | null {
  const m = /^(\d{1,2})(?:[/-](\d{1,2})(?:[/-](\d{2,4}))?| de ([a-z]+)(?: (?:de|del) (\d{4}))?)$/.exec(texto);
  if (!m) return null;
  const mes = m[2] ? Number(m[2]) - 1 : m[4] === "setiembre" ? 8 : MESES.indexOf(m[4]);
  const escrito = m[3] ?? m[5];
  let anio = escrito ? Number(escrito) : hoy.anio;
  if (anio < 100) anio += 2000;
  if (!escrito && (mes < hoy.mes || (mes === hoy.mes && Number(m[1]) < hoy.dia))) anio += 1;
  return fechaExiste(anio, mes, Number(m[1])) ? diaDeSemana(anio, mes, Number(m[1])) : null;
}
const sumaDe = (cerca: string) => (cerca === "hoy" ? 0 : cerca === "manana" ? 1 : 2);

/** Minúsculas sin tildes, para comparar. */
function plano(s: string): string {
  return s.toLocaleLowerCase("es").normalize("NFD").replace(/[̀-ͯ]/g, "");
}

export interface Interpretacion {
  /** Qué hay que hacer, ya limpio («Llamar»). */
  texto: string;
  /** Cuándo vence; null si la frase no dice cuándo. */
  vence: Date | null;
  /** Por qué no se pudo entender (para mostrarlo tal cual). */
  error: string | null;
}

/**
 * Entiende frases como «recordame llamar el martes 10 h», «mañana a las 15:30 mandar el presupuesto»,
 * «en 2 horas llamar», «el 12/12 9 h», «hoy a la tarde». Si no dice cuándo, `vence` es null y `error`
 * explica cómo decirlo. Pura.
 */
export function interpretarRecordatorio(frase: string, ahora: Date): Interpretacion {
  let t = ` ${plano(String(frase ?? "")).replace(/\s+/g, " ").trim()} `;
  const original = String(frase ?? "").trim();
  if (!original) return { texto: "", vence: null, error: "Escribí qué hay que hacer y cuándo, por ejemplo: «llamar el martes 10 h»." };
  const quitar = (re: RegExp) => {
    t = t.replace(re, " ");
  };
  const noSeEntiende = (error = TEXTO_FECHA_DUDOSA): Interpretacion => ({ texto: limpiarTexto(original), vence: null, error });
  // Muletillas del comienzo.
  quitar(/^\s*(recordame|recordarme|recorda|acordate de|acordarme de|recordatorio:?|avisame)\s+(que\s+|de\s+)?/);

  // «En una hora y media», «en media hora», «14hs30», «a las 12 y 30» (25/12).
  t = t.replace(/\b(dentro de|en) (\d{1,2}|una?|dos|tres|cuatro|cinco) horas? y (media|cuarto)\b/, (_, en, n, resto) => `${en} ${(NUMEROS[n] ?? Number(n)) * 60 + (resto === "media" ? 30 : 15)} minutos`);
  t = t.replace(/\b(dentro de|en) media hora\b/, "$1 30 minutos");
  // Separado de la hora, solo si son minutos redondos y no empieza una fecha o una cantidad («10 h 15/1», «10 h 30 fotos»).
  t = t.replace(/\b(\d{1,2})hs?(\d{2})\b(?![/-]\d)/, "$1:$2 h").replace(/\b(\d{1,2}) ?hs? ([0134][05])\b(?! ?[/-]\d| de \S| \S+s\b)/, "$1:$2 h").replace(/\ba las (\d{1,2}) y ([1-5][05])\b/, "a las $1:$2");
  // «5 en punto», «5 y media»: es la hora, no el día del mes (25/12).
  t = t.replace(/\b(?:a las? )?(\d{1,2}) (en punto|y media|y cuarto)\b/, (_, h, resto) => `a las ${h}${resto === "y media" ? ":30" : resto === "y cuarto" ? ":15" : ""}`);
  // «3 de la tarde» es «a las 3 a la tarde» (25/12).
  t = t.replace(/\b(?:a las? )?(\d{1,2}(?:[:.]\d{2})?) de la (manana|tarde|noche)\b/, "a las $1 a la $2");

  const hoy = partesAR(ahora);
  const nombrados = diasNombrados(t);
  if (nombrados.length > 2 || (nombrados.length === 2 && !esElMismoDia(t, nombrados[0], nombrados[1], hoy))) return noSeEntiende(TEXTO_DOS_FECHAS);
  // «El martes por la cuota de este mes»: el mes es del tema. Sin otro día, o pegado al día, no se adivina.
  if (nombrados.length) {
    t = t.replace(new RegExp(FECHA_SIN_RESOLVER.source, "g"), (vaga, desde: number) => {
      const antes = t.slice(0, desde).trimEnd();
      const palabra = VAGA_DEL_TEMA.exec(antes)?.[1];
      const esDelTema = !!palabra && !/^(?:antes|despues|partir|el|la|dia|manana|tarde|noche|h|hs|horas|primer|segundo|tercer|ultimo)$/.test(palabra) && !DIAS.includes(palabra);
      const esDia = nombrados.some((n) => n.desde < desde + vaga.length && desde < n.hasta);
      // Con espacios duros queda en el texto y ya no se lee como fecha; se limpia al final.
      return esDelTema && !esDia ? vaga.replace(/ /g, "\u00a0") : vaga;
    });
  }
  let dia: { anio: number; mes: number; dia: number } | null = null;
  let hora: number | null = null;
  let minuto = 0;
  let relativo: number | null = null;

  // «en 2 horas», «dentro de 30 minutos», «en 3 dias». 06/12: «dentro de» se leía como una hora («las 2:00»).
  const rel = /\b(?:dentro de|en) (\d{1,3}|una|un|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|quince) (hora|horas|minuto|minutos|min|dia|dias|semana|semanas|mes|meses)\b/.exec(t);
  // 25/12: con días, semanas o meses también se puede decir la hora («en 3 días a las 10»).
  let diaRelativo: { anio: number; mes: number; dia: number } | null = null;
  if (rel) {
    const n = /^\d/.test(rel[1]) ? Number(rel[1]) : NUMEROS[rel[1]];
    if (rel[2].startsWith("hora")) relativo = n * 3_600_000;
    else if (rel[2].startsWith("min")) relativo = n * 60_000;
    else if (rel[2].startsWith("mes")) {
      const ultimo = new Date(Date.UTC(hoy.anio, hoy.mes + n + 1, 0)).getUTCDate();
      diaRelativo = { anio: hoy.anio, mes: hoy.mes + n, dia: Math.min(hoy.dia, ultimo) };
    } else diaRelativo = { anio: hoy.anio, mes: hoy.mes, dia: hoy.dia + n * (rel[2].startsWith("semana") ? 7 : 1) };
    quitar(rel[0] ? new RegExp(rel[0].replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) : /$^/);
  }

  // Fecha explícita: «12/12», «12-12», «12/12/2026», con el día de la semana adelante o no.
  const fecha = /\b(?:(?:el |este )?(domingo|lunes|martes|miercoles|jueves|viernes|sabado) )?(?:el )?(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/.exec(t);
  if (fecha) {
    const d = Number(fecha[2]);
    const m = Number(fecha[3]) - 1;
    let a = fecha[4] ? Number(fecha[4]) : hoy.anio;
    if (a < 100) a += 2000;
    if (d >= 1 && d <= 31 && m >= 0 && m <= 11) {
      // Sin año y ya pasó: el año que viene.
      if (!fecha[4] && instanteAR(a, m, d, 23, 59).getTime() < ahora.getTime()) a += 1;
      // 06/12 (revisión): «31/02» no existe. Antes la fecha se desbordaba en silencio (al 3/3).
      if (!fechaExiste(a, m, d)) return noSeEntiende(NO_EXISTE);
      if (fecha[1] && diaDeSemana(a, m, d) !== DIAS.indexOf(fecha[1])) return noSeEntiende(noCae(`El ${d}/${m + 1}`, fecha[1]));
      dia = { anio: a, mes: m, dia: d };
    } else {
      return noSeEntiende(NO_EXISTE);
    }
    quitar(new RegExp(fecha[0].replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")));
  }

  // Franja del día («a la mañana», «por la tarde», «al mediodía»): se saca antes de buscar «mañana» como día.
  let horaFranja: number | null = null;
  const franja = /\b(?:a|por) la (manana|tarde|noche)\b|\bal mediodia\b/.exec(t);
  if (franja) {
    horaFranja = franja[1] === "tarde" ? 15 : franja[1] === "noche" ? 20 : franja[1] === "manana" ? 9 : 12;
    quitar(new RegExp(franja[0]));
  }

  // «mañana 10 llamar»: ese número puede ser la hora o no; «mañana 2 llamadas» es una cantidad.
  if (!dia && new RegExp(`\\b(?:manana|hoy) ${NUMERO_SUELTO}(?! \\S+s\\b)`).test(t)) return noSeEntiende();

  // «pasado mañana», «mañana», «hoy».
  if (!dia && /\bpasado manana\b/.test(t)) {
    dia = { anio: hoy.anio, mes: hoy.mes, dia: hoy.dia + 2 };
    quitar(/\bpasado manana\b/);
  }
  if (!dia && /\bmanana\b/.test(t)) {
    dia = { anio: hoy.anio, mes: hoy.mes, dia: hoy.dia + 1 };
    quitar(/\bmanana\b/);
  }
  if (!dia && /\bhoy\b/.test(t)) {
    dia = { anio: hoy.anio, mes: hoy.mes, dia: hoy.dia };
    quitar(/\bhoy\b/);
  }

  // «15 de enero», «el viernes 15 de enero de 2027» (25/12).
  if (!dia) {
    const fm = new RegExp(`\\b(?:(?:el |este )?(${DIAS.join("|")}) )?(?:el )?(\\d{1,2}) de (${MESES.join("|")}|setiembre)(?: (?:de|del) (\\d{4}))?\\b`).exec(t);
    if (fm) {
      const d = Number(fm[2]);
      const m = fm[3] === "setiembre" ? 8 : MESES.indexOf(fm[3]);
      let a = fm[4] ? Number(fm[4]) : hoy.anio;
      if (!fm[4] && instanteAR(a, m, d, 23, 59).getTime() < ahora.getTime()) a += 1;
      if (!fechaExiste(a, m, d)) return noSeEntiende(NO_EXISTE);
      if (fm[1] && diaDeSemana(a, m, d) !== DIAS.indexOf(fm[1])) return noSeEntiende(noCae(`El ${d}/${m + 1}`, fm[1]));
      dia = { anio: a, mes: m, dia: d };
      quitar(new RegExp(fm[0]));
    }
  }

  // «la semana que viene», sola (siete días) o con el día («el martes de la semana que viene») (25/12).
  let semanaQueViene = false;
  const sem = /\b(?:de |en )?la (?:semana que viene|proxima semana|semana proxima|semana entrante)\b/.exec(t);
  if (!dia && sem) {
    semanaQueViene = true;
    quitar(new RegExp(sem[0]));
  }

  // Día de la semana: «el martes», «este jueves», «el proximo lunes».
  let diaSemana: number | null = null;
  let proximo = false;
  if (!dia) {
    const ds = /\b(?:el |este |esta |(proximo|que viene) )?(domingo|lunes|martes|miercoles|jueves|viernes|sabado)( que viene| proximo)?\b/.exec(t);
    // «el lunes 11»: el número es el día del mes (25/12).
    const conNumero = ds ? new RegExp(`${ds[0]} (?:el )?${NUMERO_SUELTO}( (?!(?:despues|antes|tras|las|los|sus)\\b)\\S+s\\b)?`).exec(t) : null;
    if (ds && conNumero) {
      const f = proximoDiaDelMes(Number(conNumero[1]), hoy);
      // «El lunes 4 personas»: aunque el 4 también caiga lunes, es una cantidad, salvo que sea justo el lunes que viene.
      const esCantidad = !!conNumero[2] && !!f && f.dia !== partesAR(instanteAR(hoy.anio, hoy.mes, hoy.dia + (((DIAS.indexOf(ds[2]) - hoy.semana + 7) % 7) || 7), 12)).dia;
      if (f && !esCantidad && diaDeSemana(f.anio, f.mes, f.dia) === DIAS.indexOf(ds[2])) {
        dia = f;
        quitar(new RegExp(`${ds[0]} (?:el )?${conNumero[1]}\\b`));
      } else if (!conNumero[2]) return noSeEntiende(noCae(`El ${conNumero[1]}`, ds[2]));
    }
    if (ds && !dia) {
      diaSemana = DIAS.indexOf(ds[2]);
      proximo = !!(ds[1] || ds[3]);
      quitar(new RegExp(ds[0].replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    }
  }

  // «el 15»: el próximo 15 (25/12).
  const suelto = !dia && diaSemana === null && !diaRelativo && relativo === null ? new RegExp(`\\bel (?:dia )?${NUMERO_SUELTO}`).exec(t) : null;
  if (suelto) {
    if (!esDiaDelMes(t, suelto.index, suelto.index + suelto[0].length)) return noSeEntiende();
    dia = proximoDiaDelMes(Number(suelto[1]), hoy);
    if (!dia) return noSeEntiende(NO_EXISTE);
    quitar(new RegExp(suelto[0]));
  }
  if (FECHA_SIN_RESOLVER.test(t)) return noSeEntiende();

  // Hora: «10 h», «10hs», «a las 10», «10:30», «10.30», «15 horas», «9 am», «7 pm».
  const hm = /\b(?:a las |a la |las )?(\d{1,2})(?:[:.](\d{2}))? ?(h|hs|horas|hrs|am|pm)\b/.exec(t) ?? /\b(?:a las |a la )(\d{1,2})(?:[:.](\d{2}))?\b()/.exec(t) ?? /\b(\d{1,2})[:.](\d{2})\b()/.exec(t);
  if (hm) {
    let h = Number(hm[1]);
    const mi = hm[2] ? Number(hm[2]) : 0;
    if (hm[3] === "pm" && h < 12) h += 12;
    if (hm[3] === "am" && h === 12) h = 0;
    // 06/12 (revisión): sin «am» ni «pm», de 1 a 7 es de la tarde («llamar a las 3» = 15 h; en la oficina nadie
    // llama a las 3 de la madrugada). Con «a la mañana» queda a la mañana; con «a la tarde/noche», de la tarde.
    if (hm[3] !== "am" && hm[3] !== "pm" && h < 12) {
      if (horaFranja === 15 || horaFranja === 20) h += 12;
      else if (horaFranja !== 9 && h >= 1 && h <= 7) h += 12;
    }
    // «De 14 a 16 hs», «antes de las 18 hs»: esa hora es parte de un rango. Otra aparte no molesta («10 h llamar, atiende hasta las 18»).
    const rango = HORA_SIN_RESOLVER.exec(t);
    if (rango && rango.index < hm.index + hm[0].length && hm.index < rango.index + rango[0].length) return noSeEntiende(TEXTO_HORA_DUDOSA);
    if (h >= 0 && h <= 23 && mi >= 0 && mi <= 59) {
      hora = h;
      minuto = mi;
    }
    quitar(new RegExp(hm[0].replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  } else if (HORA_SIN_RESOLVER.test(t)) {
    return noSeEntiende(TEXTO_HORA_DUDOSA);
  } else if (horaFranja !== null) {
    hora = horaFranja;
  }

  let vence: Date | null = null;
  if (relativo !== null) vence = new Date(ahora.getTime() + relativo);
  // Sin hora, «en 3 días» conserva la de ahora.
  else if (diaRelativo) vence = instanteAR(diaRelativo.anio, diaRelativo.mes, diaRelativo.dia, hora ?? hoy.hora, hora === null ? hoy.minuto : minuto);
  else if (dia) vence = instanteAR(dia.anio, dia.mes, dia.dia, hora ?? HORA_POR_DEFECTO, hora === null ? 0 : minuto);
  else if (semanaQueViene) {
    // La semana empieza el lunes. Sin día, el mismo de hoy.
    const aLunes = 7 - ((hoy.semana + 6) % 7);
    const suma = diaSemana === null ? 7 : aLunes + ((diaSemana + 6) % 7);
    vence = instanteAR(hoy.anio, hoy.mes, hoy.dia + suma, hora ?? HORA_POR_DEFECTO, hora === null ? 0 : minuto);
  } else if (diaSemana !== null) {
    let suma = (diaSemana - hoy.semana + 7) % 7;
    const h = hora ?? HORA_POR_DEFECTO;
    const mi = hora === null ? 0 : minuto;
    // Hoy es ese día: si la hora ya pasó (o dijo «próximo»), la semana que viene.
    if (suma === 0 && (proximo || instanteAR(hoy.anio, hoy.mes, hoy.dia, h, mi).getTime() <= ahora.getTime())) suma = 7;
    vence = instanteAR(hoy.anio, hoy.mes, hoy.dia + suma, h, mi);
  } else if (hora !== null) {
    // Solo la hora: hoy si todavía no pasó; si no, mañana.
    const hoyA = instanteAR(hoy.anio, hoy.mes, hoy.dia, hora, minuto);
    vence = hoyA.getTime() > ahora.getTime() ? hoyA : instanteAR(hoy.anio, hoy.mes, hoy.dia + 1, hora, minuto);
  }

  // Lo que queda es el texto: se limpia y se toma del original para respetar mayúsculas y tildes.
  const resto = t.replace(/\b(el|a las|a la|para el|para)\s*$/g, " ").replace(/\s+/g, " ").trim();
  const texto = limpiarTexto(textoDesdeOriginal(original, resto));
  if (!vence) return { texto, vence: null, error: "Decí cuándo, por ejemplo: «el martes 10 h», «mañana», «en 2 horas»." };
  if (vence.getTime() < ahora.getTime() - 60_000) return { texto, vence, error: "Esa fecha ya pasó. Elegí otra." };
  return { texto: texto || "Volver a contactar", vence, error: null };
}

const diaDeSemana = (anio: number, mes: number, dia: number) => new Date(Date.UTC(anio, mes, dia)).getUTCDay();
const noCae = (fecha: string, dia: string) => `${fecha} no cae ${DIAS_TEXTO[DIAS.indexOf(dia)].toLocaleLowerCase("es")}. Revisá la fecha o escribila así: «15/1 10 h».`;

/** El próximo día N del mes, contando hoy; null si ese mes no lo tiene. */
function proximoDiaDelMes(n: number, hoy: { anio: number; mes: number; dia: number }): { anio: number; mes: number; dia: number } | null {
  const f = { anio: hoy.mes === 11 && n < hoy.dia ? hoy.anio + 1 : hoy.anio, mes: n < hoy.dia ? (hoy.mes + 1) % 12 : hoy.mes, dia: n };
  return n >= 1 && fechaExiste(f.anio, f.mes, f.dia) ? f : null;
}

/** ¿Existe ese día en ese mes? (29/02 solo en años bisiestos). */
function fechaExiste(anio: number, mes: number, dia: number): boolean {
  const p = partesAR(instanteAR(anio, mes, dia, 12, 0));
  return p.anio === anio && p.mes === mes && p.dia === dia;
}

/** Recupera del original las palabras que quedaron (con tildes y mayúsculas). */
function textoDesdeOriginal(original: string, restoPlano: string): string {
  if (!restoPlano) return "";
  const palabras = original.split(/\s+/);
  const buscadas = restoPlano.split(" ");
  const out: string[] = [];
  let i = 0;
  for (const p of palabras) {
    if (i < buscadas.length && plano(p).replace(/[.,;:!?]+$/, "") === buscadas[i]) {
      out.push(p.replace(/[.,;:!?]+$/, ""));
      i++;
    }
  }
  return i === buscadas.length ? out.join(" ") : restoPlano;
}

/** Primera letra en mayúscula, sin espacios de más, sin conectores sueltos al final, hasta 200 caracteres. */
export function limpiarTexto(s: string): string {
  const t = String(s ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(que|de|a)\s+/i, "")
    .replace(/\s+(el|la|a|de|para)$/i, "")
    .trim()
    .slice(0, LARGO_MAXIMO);
  return t ? t.charAt(0).toLocaleUpperCase("es") + t.slice(1) : "";
}

/** Nueva fecha al posponer. Nunca queda en el pasado. Pura. */
export function posponer(opcion: OpcionPosponer, ahora: Date): Date {
  const p = partesAR(ahora);
  if (opcion === "una_hora") return new Date(ahora.getTime() + 3_600_000);
  if (opcion === "manana") return instanteAR(p.anio, p.mes, p.dia + 1, HORA_POR_DEFECTO, 0);
  return instanteAR(p.anio, p.mes, p.dia + 7, HORA_POR_DEFECTO, 0);
}

export interface RecordatorioBasico {
  id: string;
  vence_at: string;
  estado: string;
}

/** Los pendientes que vencen hoy o ya vencieron, el más viejo primero. Pura. */
export function recordatoriosDeHoy<T extends RecordatorioBasico>(lista: T[], ahora: Date): T[] {
  const fin = finDelDiaAR(ahora).getTime();
  return lista.filter((r) => r.estado === "pendiente" && Date.parse(r.vence_at) < fin).sort((a, b) => Date.parse(a.vence_at) - Date.parse(b.vence_at));
}

/** ¿Ya pasó la hora? */
export function estaVencido(r: { vence_at: string }, ahora: Date): boolean {
  return Date.parse(r.vence_at) <= ahora.getTime();
}

/** «Hoy 10:00», «Mañana 9:00», «Ayer 15:00», «Martes 9/12 10:00», «Lunes 4/1/2027 9:00». Pura. */
export function cuandoEnPalabras(vence: Date, ahora: Date): string {
  const v = partesAR(vence);
  const h = partesAR(ahora);
  const hhmm = `${v.hora}:${String(v.minuto).padStart(2, "0")}`;
  const dias = Math.round((Date.UTC(v.anio, v.mes, v.dia) - Date.UTC(h.anio, h.mes, h.dia)) / DIA_MS);
  if (dias === 0) return `Hoy ${hhmm}`;
  if (dias === 1) return `Mañana ${hhmm}`;
  if (dias === -1) return `Ayer ${hhmm}`;
  // 25/12: el año se dice cuando no es el actual, para que un «5/12» que quedó para el año que viene se note.
  return `${DIAS_TEXTO[v.semana]} ${v.dia}/${v.mes + 1}${v.anio === h.anio ? "" : `/${v.anio}`} ${hhmm}`;
}

/** Texto de error de «Hecho», «Posponer» y «Archivar» (20/12): siempre en español y con la salida a la vista. Pura. */
export const MENSAJE_SIN_GUARDAR = "No se pudo guardar. No se cambió nada: probá de nuevo.";
export function textoDeFalloRecordatorio(errorDelServidor?: unknown): string {
  const t = typeof errorDelServidor === "string" ? errorDelServidor.trim() : "";
  // Solo se muestra lo que el servidor dijo si es una frase en español pensada para la persona (empieza con mayúscula, sin códigos).
  if (t.length < 8 || t.length > 200 || /^(failed|error|typeerror|network|unexpected|\{)/i.test(t) || /[{}<>]/.test(t)) return MENSAJE_SIN_GUARDAR;
  const conPunto = /[.!?]$/.test(t) ? t : `${t}.`;
  // Si el servidor ya dice qué hacer («Probá de nuevo…», «No se cerró nada…»), no se repite la salida.
  return /prob[aá] de nuevo/i.test(t) ? conPunto : `${conPunto} No se cambió nada: probá de nuevo.`;
}

/**
 * Lista de captados (ola 2, tarea 2.9): el próximo pendiente de cada contacto, el que vence primero.
 * Los que no son pendientes se ignoran. Pura.
 */
export function proximoPorContacto<T extends { contact_id: string; vence_at: string; estado: string }>(filas: readonly T[]): Map<string, T> {
  const m = new Map<string, T>();
  for (const f of filas) {
    if (f.estado !== "pendiente") continue;
    const actual = m.get(f.contact_id);
    if (!actual || Date.parse(f.vence_at) < Date.parse(actual.vence_at)) m.set(f.contact_id, f);
  }
  return m;
}

/** Texto corto para la lista: «Llamar · Mañana 9:00» o «Llamar · venció Ayer 15:00». Pura. */
export function rotuloDeLista(r: { texto: string; vence_at: string }, ahora: Date): { texto: string; vencido: boolean } {
  const vencido = estaVencido(r, ahora);
  const cuando = cuandoEnPalabras(new Date(r.vence_at), ahora);
  return { texto: `${r.texto} · ${vencido ? "venció " : ""}${cuando}`, vencido };
}
