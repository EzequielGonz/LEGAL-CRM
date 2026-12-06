/**
 * Prueba de captación (A6 del plan del 27/11, regla del dueño).
 *
 * Captado es quien PIDIÓ o ACEPTÓ la llamada o que lo contacte una persona
 * (abogado en Jurídico, asesor en Coberturas, vendedor o concesionaria en
 * Autos 0 km, el equipo de Kocos en Marketing). En Marketing, pedir un
 * presupuesto es «Interesado», no captado.
 *
 * La herramienta del bot que capta exige una prueba: la cita textual del
 * mensaje de la persona que lo demuestra. Esta función la valida contra el
 * historial real; si no vale, no se capta y el bot sigue la conversación
 * proponiendo la llamada. Pura y sin dependencias de la base: se prueba sola.
 *
 * Cada rubro tiene su propio vocabulario de quién contacta (no se mezclan):
 * en Jurídico «que me llame un vendedor» no prueba nada.
 */
import type { RubroSlug } from "@/lib/captacion/reglas";
import { esRespuestaAutomatica } from "@/lib/agentes/automaticos";

export interface MensajeDeHistorial {
  id?: string | null;
  direction: string;
  sender_type?: string | null;
  body: string | null;
  created_at?: string | null;
}

export type TipoPrueba = "pidio" | "acepto_propuesta";

export type MotivoSinPrueba =
  | "sin_cita"
  | "cita_no_encontrada"
  | "sin_id"
  | "respuesta_automatica"
  | "rechazo"
  | "rechazo_posterior"
  | "solo_presupuesto"
  | "no_pide_llamada";

export type PruebaDeCaptacion =
  | { ok: true; tipo: TipoPrueba; messageId: string; cita: string; mensaje: string; creadoEn: string | null }
  | { ok: false; motivo: MotivoSinPrueba };

/** Cuántos mensajes de la persona hacia atrás se miran (la prueba tiene que ser de esta charla, no de hace meses). */
export const VENTANA_DE_MENSAJES = 8;
/** Largo máximo de la cita guardada. */
export const LARGO_MAXIMO_CITA = 400;

/** Minúsculas, sin tildes, sin signos: solo palabras separadas por un espacio. */
export function normalizarTexto(t: string | null | undefined): string {
  return (t ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9ñ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** ¿La cita está, palabra por palabra y seguida, dentro del mensaje? */
export function citaEstaEnMensaje(mensaje: string | null | undefined, cita: string | null | undefined): boolean {
  const c = normalizarTexto(cita);
  const m = normalizarTexto(mensaje);
  if (!c || !m) return false;
  return ` ${m} `.includes(` ${c} `);
}

// ---------------------------------------------------------------------------
// Vocabulario
// ---------------------------------------------------------------------------

/** Quién contacta en cada rubro (además de los genéricos). No se mezclan. */
export const QUIEN_CONTACTA: Record<RubroSlug, RegExp> = {
  juridico: /\b(abogad[oa]s?|doctor[a]?|dr|dra|letrad[oa]s?|profesional(es)?|estudio)\b/,
  coberturas_medicas: /\b(asesor(a|es|as)?|ejecutiv[oa]s?|promotor(a|es)?)\b/,
  agencia_0km: /\b(vendedor(a|es|as)?|asesor(a|es|as)?|concesionari[ao]s?|agencia)\b/,
  marketing: /\b(kocos|especialista(s)?|asesor(a|es)?|consultor(a|es)?)\b/,
};

/** Quién contacta, en cualquier rubro. */
const QUIEN_GENERICO = /\b(alguien|una persona|persona del equipo|el equipo|ustedes|un humano|una humana)\b/;

/** Pedido de llamada con sus palabras («llamame», «pueden llamarme», «por teléfono»). Excluye «me llamo» y «se llama». */
const PIDE_LLAMADA =
  /\b(llamame|llamenme|llameme|llamarme|llamarnos|me llamen|me llame|me llames|me llaman|me (pueden|podes|puede|podrian|podria) llamar|que me llamen|que llamen|llamada|llamado telefonico|videollamada|por telefono|telefonicamente|hablar por telefono|me pueden llamar)\b/;

/** Reunión (vale como contacto de una persona en Marketing). */
const PIDE_REUNION = /\b(reunion|reunirnos|reunamos|juntarnos|juntemos|videollamada|zoom|meet|una llamada|charla por telefono)\b/;

/** Verbos de que lo contacte o lo atienda alguien. */
const VERBO_CONTACTO =
  /\b(contacten|contactenme|contactame|contacteme|contacte|contactarme|contactar|contactarse|comuniquen|comunique|comuniquese|comuniquense|comunicarse|comunicarme|escriba|escriban|escribanme|hablar|hablemos|hable|atienda|atiendan|llame|llamen)\b/;

/** Pedido directo y sin destinatario que igual es para una persona del negocio. */
const PIDE_CONTACTO_DIRECTO = /\b(contactenme|contactame|contacteme|comuniquense conmigo|comuniquese conmigo)\b/;

/** Negaciones de contacto: «no me llamen», «no quiero que me contacten». */
const NIEGA_CONTACTO =
  /\b(no (me|nos) (llamen|llames|llame|contacten|contactes|contacte|escriban|escribas|molesten)|no (quiero|necesito) (que me (llamen|llame|contacten|contacte|escriban)|una llamada|ninguna llamada|reunion|ninguna reunion)|no quiero hablar con nadie|no atiendo llamadas|no puedo atender llamadas)\b/;

/** Rechazos firmes (valen para el mensaje citado y para lo que escribió después). */
const RECHAZO_FIRME =
  /\b(no me interesa|no estoy interesad[oa]|no gracias|no quiero nada|dejen de escribir(me)?|borren mis datos|numero equivocado|se equivocaron de numero)\b|^no$/;

/** Rechazos suaves: un «sí» o un horario con esto no es aceptación. */
const RECHAZO_SUAVE = /\b(ahora no|no por ahora|prefiero no|mas adelante|lo voy a pensar|lo pienso|dejame pensarlo|despues te aviso)\b/;

/** «Sí» corto o un horario: respuesta a una propuesta de llamada. */
const AFIRMA =
  /^(si+|sii|dale|ok|okey|oka|okis|de una|de acuerdo|perfecto|listo|bueno|claro|obvio|genial|joya|barbaro|me parece bien|esta bien|me sirve|me viene bien|por favor|si por favor|cuando quieran|cuando puedan|cuando quieras)\b/;
const HORARIO =
  /\b(manana|tarde|noche|mediodia|a la manana|a la tarde|a las \d{1,2}|despues de las|antes de las|desde las|hasta las|lunes|martes|miercoles|jueves|viernes|sabado|hoy|cualquier hora|cualquier momento|\d{1,2} ?(hs|h|horas))\b/;

/** Presupuesto o precio (Marketing: sin llamada ni reunión es «Interesado»). */
const PIDE_PRESUPUESTO = /\b(presupuesto|presupuestos|cotizacion|cotizar|cotizame|precio|precios|cuanto sale|cuanto cuesta|cuanto cobran|tarifa)\b/;

/** ¿El mensaje del negocio propone una llamada o el contacto de una persona del rubro? */
export function proponeLlamada(rubro: RubroSlug, textoSaliente: string | null | undefined): boolean {
  const t = normalizarTexto(textoSaliente);
  if (!t) return false;
  if (rubro === "marketing") {
    return /\b(llamad[ao]|llamarte|llamemos|te llam\w*|reunion|reunirnos|videollamada|charla|hablar con|te (contactemos|comuniquemos))\b/.test(t);
  }
  if (/\b(llamad[ao]|llamarte|te llam\w*|te (contacte|contacten|contactemos|escriba|escriban|escribamos|comunique|comuniquen|comuniquemos)|contactarte|comunicarse con vos|comunicarte)\b/.test(t)) return true;
  return VERBO_CONTACTO.test(t) && (QUIEN_CONTACTA[rubro].test(t) || QUIEN_GENERICO.test(t));
}

/** ¿El texto (de la persona) pide la llamada o el contacto de una persona del rubro? Pura. */
export function pideLlamada(rubro: RubroSlug, texto: string | null | undefined): boolean {
  const t = normalizarTexto(texto);
  if (!t || NIEGA_CONTACTO.test(t)) return false;
  if (/\bme llamo\b|\bse llama\b/.test(t) && !PIDE_LLAMADA.test(t.replace(/\bme llamo\b|\bse llama\b/g, ""))) return false;
  if (rubro === "marketing") {
    return PIDE_LLAMADA.test(t) || PIDE_REUNION.test(t) || (VERBO_CONTACTO.test(t) && (QUIEN_CONTACTA.marketing.test(t) || QUIEN_GENERICO.test(t))) || PIDE_CONTACTO_DIRECTO.test(t);
  }
  if (PIDE_LLAMADA.test(t)) {
    // «que me llame un vendedor» en Jurídico: la llamada la pide, pero de alguien que no es de este rubro.
    const deOtro = (Object.keys(QUIEN_CONTACTA) as RubroSlug[]).filter((r) => r !== rubro && r !== "marketing").some((r) => QUIEN_CONTACTA[r].test(t));
    return !(deOtro && !QUIEN_CONTACTA[rubro].test(t) && !QUIEN_GENERICO.test(t));
  }
  if (PIDE_CONTACTO_DIRECTO.test(t)) return true;
  return VERBO_CONTACTO.test(t) && (QUIEN_CONTACTA[rubro].test(t) || QUIEN_GENERICO.test(t));
}

/** ¿Es un «sí» corto o un horario (sirve solo como respuesta a una propuesta de llamada)? */
export function esAfirmacionOHorario(texto: string | null | undefined): boolean {
  const t = normalizarTexto(texto);
  if (!t || NIEGA_CONTACTO.test(t) || RECHAZO_FIRME.test(t) || RECHAZO_SUAVE.test(t)) return false;
  // Un relato largo con un «sí» al principio no es una respuesta a la propuesta.
  if (t.split(" ").length > 14) return false;
  return AFIRMA.test(t) || HORARIO.test(t);
}

function esRechazo(texto: string | null | undefined): boolean {
  const t = normalizarTexto(texto);
  if (!t) return false;
  if (pideLlamadaGenerica(t)) return false;
  return RECHAZO_FIRME.test(t) || NIEGA_CONTACTO.test(t);
}

/** Pide contacto (en cualquier rubro) sin negación: «no me interesa la promo, pero llamame» no es rechazo. */
function pideLlamadaGenerica(t: string): boolean {
  return /\b(llamame|llamenme|llameme|contactenme|contactame|pueden llamarme)\b/.test(t);
}

// ---------------------------------------------------------------------------
// Validación
// ---------------------------------------------------------------------------

/**
 * Valida la cita que manda el bot. `historial` de más viejo a más nuevo.
 *
 * Vale si la cita está textual en un mensaje reciente de la persona (no un
 * contestador) y ese mensaje:
 *  - pide la llamada o el contacto de una persona del rubro con sus palabras, o
 *  - es un «sí» corto o un horario que responde a un mensaje nuestro que
 *    proponía la llamada o el contacto;
 * y nada de lo que escribió después es un rechazo.
 * En Marketing, si solo habla de presupuesto o precio, no vale: es «Interesado».
 */
export function validarPruebaDeCaptacion(rubro: RubroSlug, historial: MensajeDeHistorial[], cita: string | null | undefined): PruebaDeCaptacion {
  const citaLimpia = (cita ?? "").replace(/\s+/g, " ").trim().replace(/^[«"“']+|[»"”']+$/g, "").trim();
  if (!normalizarTexto(citaLimpia)) return { ok: false, motivo: "sin_cita" };

  // Mensajes de la persona dentro de la ventana, del más nuevo al más viejo.
  const indicesEntrantes = historial.map((m, i) => (m.direction === "entrante" ? i : -1)).filter((i) => i >= 0);
  const ventana = indicesEntrantes.slice(-VENTANA_DE_MENSAJES).reverse();
  const idx = ventana.find((i) => citaEstaEnMensaje(historial[i].body, citaLimpia));
  if (idx === undefined) return { ok: false, motivo: "cita_no_encontrada" };
  const m = historial[idx];
  const texto = (m.body ?? "").trim();
  if (!m.id) return { ok: false, motivo: "sin_id" };
  if (esRespuestaAutomatica(texto)) return { ok: false, motivo: "respuesta_automatica" };
  if (esRechazo(texto)) return { ok: false, motivo: "rechazo" };

  // Lo que escribió después no puede ser un rechazo («dale» y después «mejor no, no me llamen»).
  const posteriores = historial.slice(idx + 1).filter((x) => x.direction === "entrante");
  if (posteriores.some((x) => esRechazo(x.body))) return { ok: false, motivo: "rechazo_posterior" };

  const base = { messageId: String(m.id), cita: citaLimpia.slice(0, LARGO_MAXIMO_CITA), mensaje: texto.slice(0, 1000), creadoEn: m.created_at ?? null };

  // La prueba tiene que estar en lo citado, no solo en otra parte del mensaje.
  if (pideLlamada(rubro, citaLimpia)) return { ok: true, tipo: "pidio", ...base };

  if (esAfirmacionOHorario(citaLimpia)) {
    // Los dos últimos mensajes nuestros antes del suyo (la propuesta y, a veces, la pregunta del horario).
    const previos = historial.slice(0, idx).filter((x) => x.direction === "saliente").slice(-2);
    if (previos.some((x) => proponeLlamada(rubro, x.body))) return { ok: true, tipo: "acepto_propuesta", ...base };
  }

  if (rubro === "marketing" && PIDE_PRESUPUESTO.test(normalizarTexto(texto))) return { ok: false, motivo: "solo_presupuesto" };
  return { ok: false, motivo: "no_pide_llamada" };
}

/**
 * Busca sola la prueba en los mensajes recientes de la persona (cuando el
 * cierre lo dispara otra herramienta: `finalizar_consulta` o la aprobación de
 * Marketing). Devuelve la más nueva que valga. Pura.
 */
export function buscarPruebaEnHistorial(rubro: RubroSlug, historial: MensajeDeHistorial[]): PruebaDeCaptacion {
  const entrantes = historial.filter((m) => m.direction === "entrante").slice(-VENTANA_DE_MENSAJES).reverse();
  let primerMotivo: MotivoSinPrueba | null = null;
  for (const m of entrantes) {
    const r = validarPruebaDeCaptacion(rubro, historial, m.body);
    if (r.ok) return r;
    if (!primerMotivo) primerMotivo = r.motivo;
  }
  return { ok: false, motivo: primerMotivo ?? "sin_cita" };
}

// ---------------------------------------------------------------------------
// Textos para el bot (cada rubro con lo suyo)
// ---------------------------------------------------------------------------

/** Qué tiene que proponer el bot en cada rubro para llegar a la llamada. */
export const PROPUESTA_DE_LLAMADA: Record<RubroSlug, string> = {
  juridico: "Proponé que un abogado del estudio la llame para ver su caso, con dos opciones simples: «¿Te queda mejor que te llamen a la mañana o a la tarde?».",
  coberturas_medicas: "Proponé que un asesor la llame para ver su cobertura, con dos opciones simples: «¿Te llama un asesor a la mañana o a la tarde?».",
  agencia_0km: "Proponé que un vendedor de la concesionaria la llame o le escriba, con dos opciones simples: «¿Preferís que te llame un vendedor o que te escriba por acá?».",
  marketing: "Proponé una llamada o una reunión corta con el equipo de Kocos, con dos opciones simples: «¿Te queda mejor una llamada corta hoy a la tarde o mañana a la mañana?».",
};

/** Ejemplos de frases que sí son prueba, por rubro (van al texto de instrucciones). */
export const EJEMPLOS_DE_PRUEBA: Record<RubroSlug, string[]> = {
  juridico: ["«Sí, que me llame el abogado»", "«Pueden llamarme mañana a la tarde»", "«Dale» (respondiendo a «¿querés que te llame un abogado del estudio?»)"],
  coberturas_medicas: ["«Sí, que me llame un asesor»", "«Llamame después de las 18»", "«A la mañana» (respondiendo a «¿te llama un asesor a la mañana o a la tarde?»)"],
  agencia_0km: ["«Que me contacte un vendedor»", "«Pueden llamarme para ver el auto»", "«Dale» (respondiendo a «¿querés que te llame un vendedor de la concesionaria?»)"],
  marketing: ["«Hagamos una reunión»", "«Llamame mañana y lo vemos»", "«Dale, a la tarde» (respondiendo a «¿hacemos una llamada corta con el equipo?»)"],
};

/** Nota para el bot cuando la prueba no vale: no capta y sigue intentando la llamada. */
export function notaSinPrueba(rubro: RubroSlug, motivo: MotivoSinPrueba): string {
  const sigue = `No se registró la captación: seguí la conversación. ${PROPUESTA_DE_LLAMADA[rubro]}`;
  switch (motivo) {
    case "sin_cita":
      return `Falta cita_textual: copiá textual la frase de la persona donde pide o acepta la llamada. ${sigue}`;
    case "cita_no_encontrada":
      return `La cita_textual no está en los mensajes recientes de la persona: tiene que ser copia textual de lo que escribió. ${sigue}`;
    case "sin_id":
      return `No se pudo identificar el mensaje citado. ${sigue}`;
    case "respuesta_automatica":
      return "Lo citado es una respuesta automática de otro negocio, no una persona. No captes ni respondas al menú.";
    case "rechazo":
      return "Lo citado no es una aceptación sino un rechazo. No captes: seguí la regla de rechazos.";
    case "rechazo_posterior":
      return "Después de esa frase la persona rechazó el contacto. No captes: seguí la regla de rechazos.";
    case "solo_presupuesto":
      return `Pedir presupuesto no es captado: queda como «Interesado». ${sigue}`;
    case "no_pide_llamada":
      return `Lo citado muestra interés, pero no pide ni acepta la llamada o el contacto de una persona. ${sigue}`;
  }
}

/** Rótulo corto del motivo para el panel. */
export const MOTIVO_SIN_PRUEBA_LABEL: Record<MotivoSinPrueba, string> = {
  sin_cita: "Sin cita",
  cita_no_encontrada: "La cita no está en el chat",
  sin_id: "Mensaje sin identificar",
  respuesta_automatica: "Respuesta automática",
  rechazo: "Es un rechazo",
  rechazo_posterior: "Rechazó después",
  solo_presupuesto: "Solo pidió presupuesto",
  no_pide_llamada: "No pide la llamada",
};
