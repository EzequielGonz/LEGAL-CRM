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
  // Muletillas del comienzo.
  quitar(/^\s*(recordame|recordarme|recorda|acordate de|acordarme de|recordatorio:?|avisame)\s+(que\s+|de\s+)?/);

  const hoy = partesAR(ahora);
  let dia: { anio: number; mes: number; dia: number } | null = null;
  let hora: number | null = null;
  let minuto = 0;
  let relativo: number | null = null;

  // «en 2 horas», «dentro de 30 minutos», «en 3 dias». 06/12: «dentro de» se leía como una hora («las 2:00»).
  const rel = /\b(?:dentro de|en) (\d{1,3}|una|un) (hora|horas|minuto|minutos|min|dia|dias)\b/.exec(t);
  if (rel) {
    const n = /^\d/.test(rel[1]) ? Number(rel[1]) : 1;
    const unidad = rel[2].startsWith("hora") ? 3_600_000 : rel[2].startsWith("min") ? 60_000 : DIA_MS;
    relativo = n * unidad;
    quitar(rel[0] ? new RegExp(rel[0].replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) : /$^/);
  }

  // Fecha explícita: «12/12», «12-12», «12/12/2026».
  const fecha = /\b(?:el )?(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/.exec(t);
  if (fecha) {
    const d = Number(fecha[1]);
    const m = Number(fecha[2]) - 1;
    let a = fecha[3] ? Number(fecha[3]) : hoy.anio;
    if (a < 100) a += 2000;
    if (d >= 1 && d <= 31 && m >= 0 && m <= 11) {
      // Sin año y ya pasó: el año que viene.
      if (!fecha[3] && instanteAR(a, m, d, 23, 59).getTime() < ahora.getTime()) a += 1;
      // 06/12 (revisión): «31/02» no existe. Antes la fecha se desbordaba en silencio (al 3/3).
      if (!fechaExiste(a, m, d)) return { texto: limpiarTexto(original), vence: null, error: "Esa fecha no existe. Revisá el día y el mes." };
      dia = { anio: a, mes: m, dia: d };
    } else {
      return { texto: limpiarTexto(original), vence: null, error: "Esa fecha no existe. Revisá el día y el mes." };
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

  // Día de la semana: «el martes», «este jueves», «el proximo lunes».
  let diaSemana: number | null = null;
  let proximo = false;
  if (!dia) {
    const ds = /\b(?:el |este |esta |(proximo|que viene) )?(domingo|lunes|martes|miercoles|jueves|viernes|sabado)( que viene| proximo)?\b/.exec(t);
    if (ds) {
      diaSemana = DIAS.indexOf(ds[2]);
      proximo = !!(ds[1] || ds[3]);
      quitar(new RegExp(ds[0].replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    }
  }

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
    if (h >= 0 && h <= 23 && mi >= 0 && mi <= 59) {
      hora = h;
      minuto = mi;
    }
    quitar(new RegExp(hm[0].replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  } else if (horaFranja !== null) {
    hora = horaFranja;
  }

  let vence: Date | null = null;
  if (relativo !== null) vence = new Date(ahora.getTime() + relativo);
  else if (dia) vence = instanteAR(dia.anio, dia.mes, dia.dia, hora ?? HORA_POR_DEFECTO, hora === null ? 0 : minuto);
  else if (diaSemana !== null) {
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

/** «Hoy 10:00», «Mañana 9:00», «Ayer 15:00», «Martes 9/12 10:00». Pura. */
export function cuandoEnPalabras(vence: Date, ahora: Date): string {
  const v = partesAR(vence);
  const h = partesAR(ahora);
  const hhmm = `${v.hora}:${String(v.minuto).padStart(2, "0")}`;
  const dias = Math.round((Date.UTC(v.anio, v.mes, v.dia) - Date.UTC(h.anio, h.mes, h.dia)) / DIA_MS);
  if (dias === 0) return `Hoy ${hhmm}`;
  if (dias === 1) return `Mañana ${hhmm}`;
  if (dias === -1) return `Ayer ${hhmm}`;
  return `${DIAS_TEXTO[v.semana]} ${v.dia}/${v.mes + 1} ${hhmm}`;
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
