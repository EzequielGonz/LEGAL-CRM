/**
 * Estado real de los canales (22/10). Antes la pantalla leía la columna
 * `channels.is_connected`, que nadie actualizaba, y mostraba «Sin conectar»
 * aunque la línea funcionara. Ahora se calcula con las credenciales cargadas
 * en Vercel (solo se mira si existen, nunca su valor). Pura.
 */
type Env = Record<string, string | undefined>;

export function canalConectado(c: { area: string; type: string }, env: Env = process.env): boolean {
  const area = String(c.area).toUpperCase();
  const hay = (k: string) => Boolean(env[k]?.trim());
  switch (c.type) {
    case "whatsapp":
      return hay(`WHATSAPP_${area}_ACCESS_TOKEN`) && hay(`WHATSAPP_${area}_PHONE_NUMBER_ID`);
    case "instagram":
    case "facebook":
      return hay(`FACEBOOK_${area}_PAGE_ACCESS_TOKEN`);
    case "landing":
      // El formulario público no necesita credenciales: siempre recibe.
      return true;
    default:
      return false;
  }
}

/** Devuelve los canales con `is_connected` calculado. */
export function conEstadoReal<T extends { area: string; type: string; is_connected?: boolean | null }>(channels: T[] | null | undefined, env: Env = process.env): T[] {
  return (channels ?? []).map((c) => ({ ...c, is_connected: canalConectado(c, env) }));
}

/**
 * 4/12 · auditoría (crítico de Marketing): «Conectado» decía solo que las credenciales estaban cargadas.
 * La pantalla mostraba «WhatsApp Marketing · Conectado» con las dos líneas apagadas y el token rechazado.
 * Ahora el estado de un canal de WhatsApp sale de sus líneas: tiene que haber una activa y Meta tiene que
 * confirmarla. Pura.
 */
export interface LineaDeCanal {
  activa: boolean;
  /** Lo que respondió Meta: true = conectada, false = con problema, null = no se pudo comprobar. */
  ok: boolean | null;
  /** Texto corto del problema («Token inválido o vencido», «Sin acceso al número»…). */
  etiqueta?: string | null;
}

export type ClaveEstadoCanal = "conectado" | "recibe" | "credenciales" | "sin_linea_activa" | "linea_con_problema" | "sin_comprobar" | "sin_conectar";

export interface EstadoCanal {
  clave: ClaveEstadoCanal;
  etiqueta: string;
  tono: "verde" | "ambar" | "rojo" | "gris";
  /** Cuenta como canal que funciona en el resumen. */
  funciona: boolean;
}

/**
 * `lineas` = las líneas del canal (activas o no). `null` = no se pudieron leer: nunca se da por «Conectado».
 */
export function estadoDeCanal(c: { area: string; type: string }, lineas: LineaDeCanal[] | null, env: Env = process.env): EstadoCanal {
  if (c.type === "landing") return { clave: "recibe", etiqueta: "Recibe consultas", tono: "verde", funciona: true };
  const credenciales = canalConectado(c, env);
  if (!credenciales) return { clave: "sin_conectar", etiqueta: "Sin conectar", tono: "gris", funciona: false };
  // Instagram y Facebook: el panel no le pregunta a Meta por la página; se dice lo que se sabe.
  if (c.type !== "whatsapp") return { clave: "credenciales", etiqueta: "Credenciales cargadas", tono: "gris", funciona: false };
  if (lineas === null) return { clave: "sin_comprobar", etiqueta: "Credenciales cargadas · sin comprobar", tono: "ambar", funciona: false };
  const activas = lineas.filter((l) => l.activa);
  // Ámbar y no rojo: puede ser a propósito (Penal atiende por la línea de Civil). Si el perfil entero queda sin línea, lo marca Salud en rojo.
  if (!activas.length) return { clave: "sin_linea_activa", etiqueta: "Sin línea activa: no envía", tono: "ambar", funciona: false };
  if (activas.some((l) => l.ok === true)) return { clave: "conectado", etiqueta: "Conectado", tono: "verde", funciona: true };
  const conProblema = activas.find((l) => l.ok === false);
  if (conProblema) {
    const motivo = (conProblema.etiqueta ?? "").trim();
    return { clave: "linea_con_problema", etiqueta: motivo ? `No puede enviar: ${motivo[0].toLowerCase()}${motivo.slice(1)}` : "No puede enviar: la línea tiene un problema", tono: "rojo", funciona: false };
  }
  return { clave: "sin_comprobar", etiqueta: "Credenciales cargadas · no se pudo comprobar con Meta", tono: "ambar", funciona: false };
}

/** Resumen del grupo «Canales»: cuántos funcionan de verdad y, si hay, cuántos no pueden enviar. Pura. */
export function resumenDeCanales(estados: EstadoCanal[]): string {
  const total = estados.length;
  if (!total) return "Sin canales cargados";
  const funcionan = estados.filter((e) => e.funciona).length;
  const frenados = estados.filter((e) => e.tono === "rojo").length;
  const base = `${funcionan} de ${total} ${total === 1 ? "canal funciona" : "canales funcionan"}`;
  return frenados ? `${base} · ${frenados === 1 ? "1 no puede enviar" : `${frenados} no pueden enviar`}` : base;
}
