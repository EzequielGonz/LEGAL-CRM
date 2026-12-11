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
  | "cita_incompleta"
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
// Oraciones y cláusulas
// ---------------------------------------------------------------------------

/** Oraciones del mensaje, cortadas en . ! ? ; y saltos de línea (texto original, sin vacías). */
export function oraciones(texto: string | null | undefined): string[] {
  return (texto ?? "")
    .split(/[.!?¡¿;\n]+/)
    .map((s) => s.trim())
    .filter((s) => normalizarTexto(s));
}

/** Cláusulas de un texto, ya normalizadas: además de las oraciones, se corta en comas, «pero», «aunque» y «sino». */
export function clausulas(texto: string | null | undefined): string[] {
  return oraciones(texto)
    .flatMap((o) => o.split(/[,:()"“”«»]+|\s[-–—]\s|\b(?:pero|aunque|sino)\b/i))
    .map((c) => normalizarTexto(c))
    .filter(Boolean);
}

/** La oración del mensaje que contiene la cita (si la cita cruza oraciones, el mensaje entero). */
export function oracionDeLaCita(mensaje: string | null | undefined, cita: string | null | undefined): string {
  const encontrada = oraciones(mensaje).find((o) => citaEstaEnMensaje(o, cita));
  return encontrada ?? (mensaje ?? "");
}

/** Cantidad mínima de palabras de una cita que no es una cláusula entera. */
export const PALABRAS_MINIMAS_CITA = 3;

/**
 * ¿La cita alcanza? Tiene que tener al menos 3 palabras o ser una cláusula u oración entera
 * («Dale», «Contactenme», «A la tarde»). Una palabra suelta sacada del medio («llamarme» de
 * «Ni se te ocurra llamarme») no prueba nada. Pura.
 */
export function citaSuficiente(oracion: string | null | undefined, cita: string | null | undefined): boolean {
  const c = normalizarTexto(cita);
  if (!c) return false;
  if (c.split(" ").length >= PALABRAS_MINIMAS_CITA) return true;
  if (normalizarTexto(oracion) === c) return true;
  return clausulas(oracion).includes(c);
}

// ---------------------------------------------------------------------------
// Vocabulario (sobre texto normalizado: minúsculas, sin tildes ni signos)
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

const PODER = "(pueden|podes|puede|podrian|podria|podrias|podran|podras)";
const QUERER = "(quiero|quisiera|prefiero|necesito|me gustaria|pido|solicito|acepto)";

/**
 * Pedido de llamada con las formas en que la persona PIDE: «llamame», «que me llame(n)»,
 * «pueden/podés llamarme», «quiero/prefiero una llamada», «hablemos por teléfono».
 * Las menciones que cuentan algo no valen: «recibí una llamada», «me dijo por teléfono»,
 * «me llaman de otras prepagas», «me hicieron una videollamada».
 */
const PIDE_LLAMADA = new RegExp(
  "\\b(" +
    [
      "llamame",
      "llamenme",
      "llameme",
      "llamanos",
      "llamenos",
      "que (me|nos) llamen?",
      "que me llames",
      `me ${PODER} llamar`,
      `nos ${PODER} llamar`,
      `${PODER} llamarme`,
      `${PODER} llamarnos`,
      `${QUERER} (que me (llamen?|hagan una llamada)|(una |un )?(llamada|llamado|videollamada)|hablar por telefono)`,
      "(hablemos|hablamos|charlemos|charlamos) por telefono",
      "(mejor|prefiero) (por telefono|telefonicamente|una llamada)",
      "(agendemos|agendar|coordinemos|coordinar|hagamos|hacemos|arreglemos|programemos|podemos hacer|podriamos hacer) (una |un )?(llamada|llamado|videollamada)",
    ].join("|") +
    ")\\b"
);

/** Pedido de reunión (vale como contacto de una persona en Marketing). Solo formas de pedido. */
const PIDE_REUNION = new RegExp(
  "\\b(" +
    [
      `(hagamos|hacemos|agendemos|agendar|coordinemos|coordinar|armemos|tengamos|podemos hacer|podriamos hacer|podemos tener|podriamos tener|podemos armar|${QUERER}) (una |un )?(reunion|videollamada|zoom|meet|llamada)`,
      "reunamonos|juntemonos|reunamos",
      "(podemos|podriamos|quiero|quisiera|me gustaria|prefiero) (reunirnos|juntarnos|vernos)",
    ].join("|") +
    ")\\b"
);

/** Pedido directo y sin destinatario que igual es para una persona del negocio. */
const PIDE_CONTACTO_DIRECTO = /\b(contactenme|contactame|contacteme|comuniquense conmigo|comuniquese conmigo)\b/;

/** Pedido de que lo contacte o lo atienda alguien (vale si nombra a alguien del rubro o a «alguien»). */
const PIDE_CONTACTO = new RegExp(
  "\\b(" +
    [
      "que (me|nos) (contacte|contacten|escriba|escriban|hable|hablen|atienda|atiendan|llame|llamen|comunique|comuniquen|asesore|asesoren)",
      "que (se )?(comunique|comuniquen) conmigo",
      "(quiero|quisiera|necesito|prefiero|me gustaria|busco|pido) (hablar|consultar|charlar|comunicarme|que me atienda)",
      `${PODER} (contactarme|escribirme|atenderme|comunicarse conmigo)`,
      `me ${PODER} (contactar|escribir|atender)`,
    ].join("|") +
    ")\\b"
);

/** Negaciones de contacto: «no me llamen», «no quiero que me contacten». */
const NIEGA_CONTACTO =
  /\b((no|nunca|jamas|ni) (me|nos) (llamen|llames|llame|contacten|contactes|contacte|escriban|escribas|molesten)|no (quiero|necesito) (que me (llamen|llame|contacten|contacte|escriban)|una llamada|ninguna llamada|reunion|ninguna reunion)|no quiero hablar con nadie|no atiendo llamadas|no puedo atender llamadas)\b/;

/** Rechazos firmes dentro de una cláusula. */
const RECHAZO_FIRME =
  /\b(no me interesa|no estoy interesad[oa]|no gracias|no quiero nada|dejen de escribir(me)?|borren mis datos|numero equivocado|se equivocaron de numero)\b/;

/**
 * Rechazos suaves: un «sí» o un horario con esto no es aceptación («hoy no puedo», «no sé, a la
 * tarde trabajo», «no tengo tiempo»).
 */
const RECHAZO_SUAVE =
  /\b(ahora no|no por ahora|prefiero no|mas adelante|lo voy a pensar|lo pienso|dejame pensarlo|despues te aviso|te (confirmo|aviso)|les (confirmo|aviso)|veo y te (digo|aviso)|no puedo|no podria|no se(?! (preocupe|preocupen|preocupes|moleste|molesten|haga|hagan))|ni idea|no tengo tiempo|no me (queda|sirve|viene|da)|estoy trabajando|imposible|complicado|complicada)\b|(?<!\b(?:del|el|mi|al|un|de) )\btrabajo\b/;

/** «No hay problema» y parecidas empiezan con «no» pero aceptan. */
const NO_QUE_ACEPTA = /^no (hay|tengo) (problema|drama|inconveniente|rollo)|^no me molesta/;

/** «Sí» corto o un horario: respuesta a una propuesta de llamada. */
const AFIRMA =
  /^(si+|sii|dale|ok|okey|oka|okis|de una|de acuerdo|perfecto|listo|bueno|claro|obvio|genial|joya|barbaro|me parece bien|esta bien|me sirve|me viene bien|por favor|si por favor|cuando quieran|cuando puedan|cuando quieras|no hay problema|no tengo problema)\b/;
const HORARIO =
  /\b(manana|tarde|noche|mediodia|a la manana|a la tarde|a las \d{1,2}|despues de las|antes de las|desde las|hasta las|lunes|martes|miercoles|jueves|viernes|sabado|hoy|cualquier hora|cualquier momento|\d{1,2} ?(hs|h|horas))\b/;

/**
 * 06/12 (revisión de Ingeniería de captados): respuestas a la propuesta que NO aceptan la llamada.
 * «Por favor no», «Sí pero no ahora», «Mañana viajo», «Ok gracias», «Dale, pasame precios por acá»,
 * «Sí, me interesa el plan»: si no hay prueba válida, no se capta.
 */
const ACEPTA_PERO_NO = /\bno$|\b(mejor no|por favor no|no ahora|si pero|pero no)\b/;
const SIGUE_POR_ESCRITO = /\b(por aca|por aqui|por mensaje|por whatsapp|por wsp|por escrito|mandame|mandenme|pasame|pasenme|enviame|envienme|escribime|escribanme)\b/;
const CORTESIA_SIN_ACEPTAR = /^(ok|okey|perfecto|bueno|listo|genial|joya)? ?(muchas )?gracias( por la (info|informacion))?$|\bgracias por la (info|informacion)\b/;
const OCUPADO = /\b(tengo|viajo|viajando|turno|estoy|me voy|voy a estar)\b|(?<!\b(?:del|el|mi|al|un|de) )\btrabajo\b/;
const LIBRE = /\b(libre|disponible|desocupad[oa]|tengo tiempo|puedo)\b/;
const SOLO_INTERES = /\bme interesa\b/;
/** Retractarse en la cláusula siguiente: «Pueden llamarme? o mejor no». */
const RETRACTA = /^(o )?(mejor )?no$|^o mejor no\b|^mejor no$/;
/** Duda delante del pedido: «no sé si me conviene que me llamen». */
const DUDA = /\b(no se si|ni se si|no estoy segur[oa]|dudo (que|si))\b/;
/** Contacto propio de la persona, no del negocio: «quiero hablar con mi abogado primero». */
const CONTACTO_PROPIO = /\b(mi|mis|nuestr[oa]s?) (abogad[oa]s?|doctor[a]?|dr|dra|letrad[oa]s?|profesional(es)?|estudio|asesor(a|es|as)?|ejecutiv[oa]s?|promotor(a|es)?|vendedor(a|es|as)?|concesionari[ao]s?|agencia|especialista(s)?|consultor(a|es)?|contador(a)?|medic[oa]s?)\b/g;

/** Presupuesto o precio (Marketing: sin llamada ni reunión es «Interesado»). */
const PIDE_PRESUPUESTO = /\b(presupuesto|presupuestos|cotizacion|cotizar|cotizame|precio|precios|cuanto sale|cuanto cuesta|cuanto cobran|tarifa)\b/;

/** Una negación delante del pedido, dentro de su cláusula: «ni se te ocurra», «no», «nunca», «jamás». */
const NEGACION = /\b(no|nunca|jamas|ni|tampoco)\b/;
/** «No» que habla de la persona y no del pedido («ahora no puedo llamame»), y las fórmulas de cortesía. */
const NO_QUE_NO_NIEGA = /\bno (puedo|pude|tengo|se|estoy|hay|llego|alcanzo|entiendo|encuentro|consigo)\b|\bsi no (te|les|le) (molesta|jode|complica)\b|\bsi no es (molestia|mucha molestia)\b/g;

/** Mención de la llamada o el contacto (sin ser un pedido) y las negaciones fuertes que la rechazan. */
const MENCION_LLAMADA = /\b(llamarme|llamarnos|contactarme|escribirme|llamada|llamadas|llamado|llamar|contactar)\b/;
const NEGACION_FUERTE = /\b(ni se (te|les|le) ocurra|no hace falta|no es necesario|no (tenes|tienen|tiene|necesitas|necesitan|necesita) que|no (quiero|necesito|deseo))\b/;

function hayNegacion(prefijo: string): boolean {
  return NEGACION.test(prefijo.replace(NO_QUE_NO_NIEGA, " "));
}

type Senal = "pide" | "niega" | "rechaza";

/** ¿La cláusula pide (en el rubro, o en cualquiera si `rubro` es null), lo niega o no dice nada? */
function pedidoEnClausula(rubro: RubroSlug | null, c: string, textoEntero: string): "pide" | "niega" | null {
  if (NIEGA_CONTACTO.test(c) || RETRACTA.test(c)) return "niega";
  const sinPropios = textoEntero.replace(CONTACTO_PROPIO, " ");
  const quienEnRubro = (r: RubroSlug) => QUIEN_CONTACTA[r].test(sinPropios) || QUIEN_GENERICO.test(sinPropios);
  const quien = rubro ? quienEnRubro(rubro) : (Object.keys(QUIEN_CONTACTA) as RubroSlug[]).some(quienEnRubro);
  const candidatos: RegExp[] = [PIDE_LLAMADA, PIDE_CONTACTO_DIRECTO];
  if (!rubro || rubro === "marketing") candidatos.push(PIDE_REUNION);
  if (quien) candidatos.push(PIDE_CONTACTO);
  let hallado: "pide" | "niega" | null = null;
  for (const re of candidatos) {
    const m = re.exec(c);
    if (!m) continue;
    // Con una duda delante («no sé si me conviene que me llamen») no pide ni niega.
    if (DUDA.test(c.slice(0, m.index))) continue;
    if (!hayNegacion(c.slice(0, m.index))) return "pide";
    hallado = "niega";
  }
  if (hallado) return hallado;
  // «Ni se te ocurra llamarme», «no hace falta una llamada»: rechaza el contacto aunque no lo pida.
  const mencion = MENCION_LLAMADA.exec(c);
  if (mencion && NEGACION_FUERTE.test(c.slice(0, mencion.index))) return "niega";
  return null;
}

/** Qué dice cada cláusula sobre el contacto, en orden. */
function senales(texto: string | null | undefined): Senal[] {
  const t = texto ?? "";
  const tn = normalizarTexto(t);
  const out: Senal[] = [];
  for (const c of clausulas(t)) {
    if (RECHAZO_FIRME.test(c)) {
      out.push("rechaza");
      continue;
    }
    const p = pedidoEnClausula(null, c, tn);
    if (p) out.push(p);
  }
  return out;
}

/** Verbos con los que el negocio ofrece que hable con alguien («¿querés hablar con un abogado?»). */
const VERBO_PROPUESTA =
  /\b(contacten|contacte|contactar|contactarse|comuniquen|comunique|comunicarse|escriba|escriban|hablar|hablemos|hable|atienda|atiendan|llame|llamen)\b/;

/** ¿El mensaje del negocio propone una llamada o el contacto de una persona del rubro? */
export function proponeLlamada(rubro: RubroSlug, textoSaliente: string | null | undefined): boolean {
  // «¿Cómo te llamás?» es la pregunta del nombre, no una propuesta de llamada.
  const t = normalizarTexto(textoSaliente).replace(/\bcomo te (llamas|llaman)\b|\bte llamas\b/g, " ").replace(/\s+/g, " ").trim();
  if (!t) return false;
  const llamada =
    /\b(llamad[ao]|videollamada|llamarte|llamemos|te (llamo|llamamos|llame|llamen|llama|llaman|llamaria|llamariamos|llamara|llamaran|llamare|llamaremos)|te (va|van|vamos) a (llamar|contactar|escribir))\b/.test(t);
  if (rubro === "marketing") {
    const reunion = /\b(reunion|reunirnos|reunamos)\b/.test(t);
    if (llamada || reunion) return true;
    // Hablar de presupuesto sin ofrecer una llamada o reunión no es una propuesta de llamada.
    if (PIDE_PRESUPUESTO.test(t)) return false;
    return /\bte (contactemos|comuniquemos|contactamos|contacta|contacte)\b/.test(t);
  }
  if (llamada) return true;
  if (/\b(te (contacte|contacten|contactemos|escriba|escriban|escribamos|comunique|comuniquen|comuniquemos)|contactarte|comunicarse con vos|comunicarte)\b/.test(t)) return true;
  return VERBO_PROPUESTA.test(t) && (QUIEN_CONTACTA[rubro].test(t) || QUIEN_GENERICO.test(t));
}

/**
 * ¿El texto (de la persona) pide la llamada o el contacto de una persona del rubro? Pura.
 * Mira cláusula por cláusula: un pedido con una negación delante («ni se te ocurra», «no»,
 * «nunca») no cuenta.
 */
export function pideLlamada(rubro: RubroSlug, texto: string | null | undefined): boolean {
  const tn = normalizarTexto(texto);
  if (!tn) return false;
  const cs = clausulas(texto);
  for (let i = 0; i < cs.length; i++) {
    const c = cs[i];
    if (pedidoEnClausula(rubro, c, tn) !== "pide") continue;
    // «Pueden llamarme? o mejor no»: se retractó después.
    if (cs.slice(i + 1).some((x) => RETRACTA.test(x) || NIEGA_CONTACTO.test(x))) continue;
    if (rubro === "marketing") return true;
    // «que me llame un vendedor» en Jurídico: pide la llamada, pero de alguien que no es de este rubro.
    const deOtro = (Object.keys(QUIEN_CONTACTA) as RubroSlug[]).filter((r) => r !== rubro && r !== "marketing").some((r) => QUIEN_CONTACTA[r].test(tn));
    if (deOtro && !QUIEN_CONTACTA[rubro].test(tn) && !QUIEN_GENERICO.test(tn)) continue;
    return true;
  }
  return false;
}

/** ¿Es un «sí» corto o un horario (sirve solo como respuesta a una propuesta de llamada)? */
export function esAfirmacionOHorario(texto: string | null | undefined): boolean {
  const t = normalizarTexto(texto);
  if (!t || t === "no" || NIEGA_CONTACTO.test(t) || RECHAZO_FIRME.test(t) || RECHAZO_SUAVE.test(t)) return false;
  // Empieza con una negativa («no, a la tarde trabajo»): no es aceptación, salvo «no hay problema».
  if (/^(no|nunca|jamas|tampoco|ni)\b/.test(t) && !NO_QUE_ACEPTA.test(t)) return false;
  // Contestar el nombre («perfecto, me llamo Ana») no es aceptar una llamada.
  if (/\bme llamo\b/.test(t)) return false;
  // Un relato largo con un «sí» al principio no es una respuesta a la propuesta.
  if (t.split(" ").length > 14) return false;
  // «Por favor no», «Sí pero no ahora», «Dale, pasame precios por acá», «Ok gracias», «Sí, me interesa el plan».
  if (ACEPTA_PERO_NO.test(t) || SIGUE_POR_ESCRITO.test(t) || CORTESIA_SIN_ACEPTAR.test(t) || SOLO_INTERES.test(t)) return false;
  // «Mañana viajo», «Mañana tengo turno con el médico»: un horario con algo que lo ocupa no acepta.
  if (HORARIO.test(t) && OCUPADO.test(t) && !LIBRE.test(t)) return false;
  if (AFIRMA.test(t)) return true;
  // Un horario solo vale si es casi solo la franja («A la tarde», «Mañana a las 10»).
  return HORARIO.test(t) && t.split(" ").length <= 7;
}

/**
 * ¿El mensaje es un rechazo? Manda lo último que dijo sobre el contacto: «no me interesa la
 * promo, pero llamame» no es rechazo; «llamame mañana. No, mejor no me llames» sí; «ni se te
 * ocurra llamarme, escribime por acá» también. Pura.
 */
export function esRechazo(texto: string | null | undefined): boolean {
  const t = normalizarTexto(texto);
  if (!t) return false;
  if (t === "no") return true;
  const s = senales(texto);
  const ultima = s[s.length - 1];
  return ultima === "niega" || ultima === "rechaza";
}

/** ¿Hay una negación delante de la cita, dentro de su cláusula? («Ni se te ocurra | que me llame el abogado»). */
function citaNegada(oracion: string, cita: string): boolean {
  const primera = clausulas(cita)[0];
  if (!primera) return false;
  for (const c of clausulas(oracion)) {
    const i = ` ${c} `.indexOf(` ${primera} `);
    if (i >= 0) return hayNegacion(c.slice(0, i));
  }
  return false;
}

// ---------------------------------------------------------------------------
// Validación
// ---------------------------------------------------------------------------

/** ¿Este mensaje nuestro pregunta el día o el horario (después de proponer la llamada)? */
const PREGUNTA_HORARIO = /\b(horario|hora|que dia|cuando|manana|tarde|noche|mediodia|lunes|martes|miercoles|jueves|viernes|sabado)\b/;

/**
 * Valida la cita que manda el bot. `historial` de más viejo a más nuevo.
 *
 * Vale si la cita está textual en un mensaje reciente de la persona (no un contestador), alcanza
 * (3 palabras o la cláusula entera), no tiene una negación delante en su oración y:
 *  - pide la llamada o el contacto de una persona del rubro con sus palabras, o
 *  - es un «sí» corto o un horario que responde a nuestro último mensaje, que proponía la
 *    llamada (o a la pregunta del horario que vino justo después de la propuesta);
 * y ni ese mensaje ni lo que escribió después es un rechazo.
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

  // Se valida la oración entera que contiene la cita: una palabra suelta no alcanza y una
  // negación delante («ni se te ocurra…») la invalida.
  const oracion = oracionDeLaCita(texto, citaLimpia);
  if (!citaSuficiente(oracion, citaLimpia)) return { ok: false, motivo: "cita_incompleta" };
  if (citaNegada(oracion, citaLimpia)) return { ok: false, motivo: "rechazo" };

  const base = { messageId: String(m.id), cita: citaLimpia.slice(0, LARGO_MAXIMO_CITA), mensaje: texto.slice(0, 1000), creadoEn: m.created_at ?? null };

  // La prueba tiene que estar en lo citado, no solo en otra parte del mensaje.
  if (pideLlamada(rubro, citaLimpia)) return { ok: true, tipo: "pidio", ...base };

  // «Lo pienso. Dale»: un «sí» con una duda o un rechazo suave en el mismo mensaje no acepta la propuesta.
  if (esAfirmacionOHorario(citaLimpia) && !RECHAZO_SUAVE.test(normalizarTexto(texto))) {
    // Responde a nuestro último mensaje; o al anterior, si el último solo preguntaba el horario.
    const previos = historial.slice(0, idx).filter((x) => x.direction === "saliente");
    const ultimo = previos[previos.length - 1];
    const anterior = previos[previos.length - 2];
    const aceptaUltimo = !!ultimo && proponeLlamada(rubro, ultimo.body);
    const aceptaAnterior = !!anterior && !!ultimo && proponeLlamada(rubro, anterior.body) && PREGUNTA_HORARIO.test(normalizarTexto(ultimo.body));
    if (aceptaUltimo || aceptaAnterior) return { ok: true, tipo: "acepto_propuesta", ...base };
  }

  if (rubro === "marketing" && PIDE_PRESUPUESTO.test(normalizarTexto(texto))) return { ok: false, motivo: "solo_presupuesto" };
  return { ok: false, motivo: "no_pide_llamada" };
}

/**
 * Busca sola la prueba en los mensajes recientes de la persona (cuando el cierre lo dispara otra
 * herramienta: `finalizar_consulta` o la aprobación de Marketing). Prueba oración por oración (no
 * el mensaje entero, para que la cita sea la frase justa) y devuelve la más nueva que valga. Pura.
 */
export function buscarPruebaEnHistorial(rubro: RubroSlug, historial: MensajeDeHistorial[]): PruebaDeCaptacion {
  const entrantes = historial.filter((m) => m.direction === "entrante").slice(-VENTANA_DE_MENSAJES).reverse();
  let primerMotivo: MotivoSinPrueba | null = null;
  for (const m of entrantes) {
    for (const o of oraciones(m.body)) {
      const r = validarPruebaDeCaptacion(rubro, historial, o);
      if (r.ok) return r;
      if (!primerMotivo) primerMotivo = r.motivo;
    }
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
    case "cita_incompleta":
      return `La cita_textual tiene que ser la frase entera de la persona (al menos 3 palabras o la oración completa), no una palabra suelta. ${sigue}`;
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
  cita_incompleta: "Cita incompleta",
  respuesta_automatica: "Respuesta automática",
  rechazo: "Es un rechazo",
  rechazo_posterior: "Rechazó después",
  solo_presupuesto: "Solo pidió presupuesto",
  no_pide_llamada: "No pide la llamada",
};
