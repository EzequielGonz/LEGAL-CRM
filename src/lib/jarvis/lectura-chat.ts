/**
 * Jarvis adentro de un chat: qué leyó y qué sigue (plano 02, 3.7). Puro.
 *
 * El próximo paso lo limita el código, no el modelo: `pasosPermitidos` arma la lista y el modelo solo elige de ahí.
 * Lo que va entre comillas tiene que estar en un mensaje de la persona; si no está, se descarta.
 */
import { aceptacionReal } from "@/lib/agentes/aceptacion";
import type { ModeloUsado } from "@/lib/jarvis/turno";

export type Paso = "no_escribir" | "plantilla" | "derivar" | "marcar_captado" | "responder" | "esperar" | "recordar" | "pasar_a_persona";

export interface Cita {
  texto: string;
  mensajeId: string;
}

export interface LecturaChat {
  hastaMensajeId: string;
  leidoA: string;
  modelo: ModeloUsado | null;
  aviso: string | null;
  resumen: string | null;
  senales: { que: string; cita: Cita }[];
  falta: string[];
  pasos: Paso[];
  paso: Paso;
  porQue: string;
  respuesta: string | null;
  notaParaDerivar: string | null;
  fraseRecordatorio: string | null;
}

export interface EstadoDelChat {
  /** El motivo, si pidió la baja, reclamó o está detenido. */
  detenido: string | null;
  ventana: "abierta" | "cerrada" | "sin_comprobar";
  captado: boolean;
  derivado: boolean;
  puedeDerivar: boolean;
  ultimoEs: "persona" | "nuestro";
  /** La frase con la que aceptó que lo contacten. Pedir precio solo no alcanza. */
  acepto: Cita | null;
}

export interface MensajeLeible {
  id: string;
  de: "persona" | "nuestro";
  texto: string;
}

export const NOMBRE_PASO: Record<Paso, string> = {
  no_escribir: "No escribirle",
  plantilla: "Retomar con plantilla",
  derivar: "Derivar",
  marcar_captado: "Marcar captado",
  responder: "Responder",
  esperar: "Esperar",
  recordar: "Recordarme",
  pasar_a_persona: "Pasarlo a una persona",
};

/** Motivo escrito por el código para cuando el modelo no da uno que sirva. */
const POR_QUE: Record<Paso, string> = {
  no_escribir: "Está detenido: no corresponde escribirle.",
  plantilla: "Pasaron más de 24 horas de su último mensaje: solo sale una plantilla.",
  derivar: "Ya está captado y todavía no se derivó.",
  marcar_captado: "Aceptó que lo contacten y todavía no figura captado.",
  responder: "Escribió y espera respuesta.",
  esperar: "El último mensaje es nuestro: falta que conteste.",
  recordar: "Para no perderlo de vista.",
  pasar_a_persona: "Conviene que lo siga una persona.",
};

const SIN_COMPROBAR = "No pude comprobar si pasaron 24 horas de su último mensaje: lo seguro es una plantilla.";

/** ¿Qué se le puede escribir? Vale el primer renglón que se cumpla. */
export function queSePuedeEscribir(e: EstadoDelChat): "nada" | "plantilla" | "texto" {
  if (e.detenido !== null) return "nada";
  return e.ventana === "abierta" ? "texto" : "plantilla";
}

/** ¿Qué trámite sigue? No depende de la ventana: no poder escribirle no esconde lo que no le escribe. */
export function tramites(e: EstadoDelChat): Paso[] {
  const t: Paso[] = [];
  if (e.captado && !e.derivado && e.puedeDerivar) t.push("derivar");
  if (e.detenido !== null) t.push("pasar_a_persona");
  else if (!e.captado && e.acepto) t.push("marcar_captado");
  t.push("recordar");
  return t;
}

/** Las dos cosas juntas, con el trámite adelante. El primero es el que se propone si el modelo no elige. */
export function pasosPermitidos(e: EstadoDelChat): Paso[] {
  const t = tramites(e);
  const principal = t.filter((p) => p === "derivar" || p === "marcar_captado");
  const puede = queSePuedeEscribir(e);
  if (puede === "nada") return [...(principal.length ? principal : (["no_escribir"] as Paso[])), "pasar_a_persona", "recordar"];
  const escribir: Paso = puede === "plantilla" ? "plantilla" : e.ultimoEs === "nuestro" ? "esperar" : "responder";
  const pasos: Paso[] = [...principal, escribir, "recordar"];
  if (!principal.length && puede === "texto") pasos.push("pasar_a_persona");
  return pasos;
}

/**
 * Lo que el modelo puede elegir. Con un trámite pendiente no elige: a un captado sin derivar le toca «Derivar», aunque
 * también se le pueda contestar.
 */
export function pasosElegibles(e: EstadoDelChat): Paso[] {
  const pasos = pasosPermitidos(e);
  return pasos[0] === "derivar" || pasos[0] === "marcar_captado" ? [pasos[0]] : pasos;
}

const junto = (t: string) => t.replace(/\s+/g, " ").trim();

/** La cita tal como la escribió la persona, o null si no está en ningún mensaje suyo. */
export function citaTextual(crudo: unknown, mensajes: readonly MensajeLeible[]): Cita | null {
  const dicho = typeof crudo === "string" ? crudo : (crudo as { texto?: unknown } | null)?.texto;
  if (typeof dicho !== "string") return null;
  const buscado = junto(dicho).replace(/^[«"“'‘]+|[»"”'’]+$/g, "").toLowerCase();
  if (buscado.length < 2) return null;
  // La más nueva: si lo dijo dos veces, vale la última.
  for (let i = mensajes.length - 1; i >= 0; i--) {
    const m = mensajes[i];
    if (m.de !== "persona") continue;
    const texto = junto(m.texto);
    const desde = texto.toLowerCase().indexOf(buscado);
    if (desde >= 0) return { texto: texto.slice(desde, desde + buscado.length).slice(0, 240), mensajeId: m.id };
  }
  return null;
}

const PIDE_CONTACTO = /\b(ll[aá]m[ae]me|ll[aá]menme|me (pueden|podr[ií]an|pod[eé]s|puede|podr[ií]as) (llamar|contactar)|que me (llame|llamen|contacte|contacten)|cont[aá]ct[ae]me|cont[aá]ctenme|quiero que me (llamen|contacten))(?=$|[^\p{L}])/iu;
const NIEGA_CONTACTO = /\b(no|nunca|dejen de|basta de)\b[^.!?\n]{0,25}(ll[aá]m|contact|escrib)/iu;
const DICE_QUE_SI = /^\s*(s[ií]+|dale|ok(ey)?|de una|perfecto|listo|bueno|claro|de acuerdo|me parece bien)(?=$|[^\p{L}])/iu;
const OFRECE_CONTACTO = /(llam|contact|comuni|hablar con|te escrib|asesor|abogad|profesional)[^?]*\?/iu;

/**
 * La frase con la que la persona aceptó que la contacten, leída por el código. Vale solo si es lo último que dijo sobre
 * el tema: un «no me llamen» posterior la anula. Un «sí» suelto cuenta si contesta a una pregunta nuestra de contacto.
 */
export function aceptacionDeLaCharla(mensajes: readonly MensajeLeible[]): Cita | null {
  for (let i = mensajes.length - 1; i >= 0; i--) {
    const m = mensajes[i];
    if (m.de !== "persona") continue;
    if (NIEGA_CONTACTO.test(m.texto)) return null;
    const real = aceptacionReal(m.texto);
    if (!real.ok && real.motivo === "rechazo") return null;
    if (!real.ok) continue;
    let previo = i - 1;
    while (previo >= 0 && mensajes[previo].de === "persona") previo--;
    const contestaOferta = previo >= 0 && OFRECE_CONTACTO.test(mensajes[previo].texto) && DICE_QUE_SI.test(m.texto);
    if (PIDE_CONTACTO.test(m.texto) || contestaOferta) return { texto: junto(m.texto).slice(0, 240), mensajeId: m.id };
  }
  return null;
}

/** Un precio, un porcentaje, un plazo con número o una promesa: eso no lo escribe Jarvis. */
const NO_VA_EN_RESPUESTA = [/(\$|\busd\b|\bu\$s)\s?\d/i, /\d\s?(%|pesos\b|d[oó]lares\b|cuotas?\b)/i, /\bgarantiz/i, /\b(resultado|[eé]xito)s? (asegurad|garantizad)/i, /\b(te|le) asegur(o|amos)\b/i, /\ben \d+ (d[ií]as|horas|semanas|meses)\b/i, /https?:\/\//i];

export const AVISO_RESPUESTA_SACADA = "Saqué la respuesta sugerida porque tenía un precio, un plazo o una promesa. Escribila vos.";

const texto = (v: unknown, max: number): string | null => {
  const t = typeof v === "string" ? v.trim() : "";
  return t ? t.slice(0, max) : null;
};
const lista = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/**
 * Pasa en limpio lo que devolvió el modelo. Con `crudo` null (no hubo IA) igual sale el estado y el paso permitido.
 * No llena `modelo`, `leidoA` ni `aviso` propios del servidor: los completa quien llama.
 */
export function validarLectura(crudo: unknown, mensajes: readonly MensajeLeible[], e: EstadoDelChat): LecturaChat {
  const c = (crudo && typeof crudo === "object" ? crudo : {}) as Record<string, unknown>;
  const pasos = pasosPermitidos(e);
  const elegibles = pasosElegibles(e);
  const elegido = elegibles.find((p) => p === c.paso);
  const paso = elegido ?? elegibles[0];
  const senales = lista(c.senales).flatMap((s) => {
    const o = (s && typeof s === "object" ? s : {}) as Record<string, unknown>;
    const que = texto(o.que, 160);
    const cita = citaTextual(o.cita, mensajes);
    return que && cita ? [{ que, cita }] : [];
  });
  const sugerida = queSePuedeEscribir(e) === "texto" ? texto(c.respuesta, 700) : null;
  const sacada = sugerida !== null && NO_VA_EN_RESPUESTA.some((r) => r.test(sugerida));
  return {
    hastaMensajeId: mensajes.at(-1)?.id ?? "",
    leidoA: "",
    modelo: null,
    aviso: sacada ? AVISO_RESPUESTA_SACADA : null,
    resumen: texto(c.resumen, 400),
    senales: senales.slice(0, 3),
    falta: lista(c.falta).flatMap((f) => texto(f, 120) ?? []).slice(0, 4),
    pasos,
    paso,
    // El motivo del modelo vale solo si eligió un paso permitido; si no, justificaría otro.
    porQue: (elegido && texto(c.porQue, 200)) || (paso === "plantilla" && e.ventana === "sin_comprobar" ? SIN_COMPROBAR : POR_QUE[paso]),
    respuesta: sacada ? null : sugerida,
    notaParaDerivar: texto(c.notaParaDerivar, 900),
    fraseRecordatorio: texto(c.fraseRecordatorio, 160),
  };
}

/** Las teclas de «Recordarme», con la frase que entiende `interpretarRecordatorio`. «Hoy» deja de estar cuando ya pasó. */
export function momentosParaRecordar(ahora: Date, detenido = false): { rotulo: string; frase: string }[] {
  const hora = Number(ahora.toLocaleString("en-US", { timeZone: "America/Argentina/Buenos_Aires", hour: "2-digit", hourCycle: "h23" }));
  // A quien no hay que escribirle no se le retoma la charla: se revisa.
  const que = detenido ? "Revisar este contacto" : "Retomar la charla";
  const m = [
    { rotulo: "Hoy 18:00", frase: `${que} hoy 18 h` },
    { rotulo: "Mañana 9:00", frase: `${que} mañana 9 h` },
    { rotulo: "Lunes 9:00", frase: `${que} el lunes 9 h` },
  ];
  return hora < 17 ? m : m.slice(1);
}
