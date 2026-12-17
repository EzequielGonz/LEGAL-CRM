/**
 * Fechas a la vista, siempre en hora de Argentina (11/12, QA B7).
 *
 * `toLocaleString("es-AR")` sin zona usa la del equipo que dibuja: el servidor corre en UTC y el
 * navegador del dueño en Argentina, así que el texto del servidor no coincidía con el del cliente
 * (error #418 de React y la pantalla se rearmaba entera). Con la zona fija los dos escriben lo mismo
 * y, de paso, una página de servidor deja de mostrar la hora corrida tres horas.
 *
 * Reloj de 24 h fijo (`hourCycle: "h23"`): con el ICU de Node 22 «es-AR» sale «10:30:00» para las
 * 22:30, sin «p. m.», y otro navegador con otro ICU puede escribirlo distinto (otra vez #418).
 */
export const ZONA_AR = "America/Argentina/Buenos_Aires";

type Valor = string | number | Date;

function aFecha(valor: Valor): Date | null {
  const d = valor instanceof Date ? valor : new Date(valor);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Fecha y hora («11/12/2026, 21:05:03»). Vacío si la fecha no es válida. */
export function fechaHoraAR(valor: Valor, opciones?: Intl.DateTimeFormatOptions): string {
  const d = aFecha(valor);
  return d ? d.toLocaleString("es-AR", { hourCycle: "h23", ...opciones, timeZone: ZONA_AR }) : "";
}

/** Solo la fecha («11/12/2026», o con las opciones que se pidan). Vacío si la fecha no es válida. */
export function fechaAR(valor: Valor, opciones?: Intl.DateTimeFormatOptions): string {
  const d = aFecha(valor);
  return d ? d.toLocaleDateString("es-AR", { hourCycle: "h23", ...opciones, timeZone: ZONA_AR }) : "";
}
