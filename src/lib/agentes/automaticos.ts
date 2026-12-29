/**
 * Respuestas automáticas de otros negocios y pedidos sobre los datos (24/10,
 * decisión de la responsable). Puro: sin base ni red.
 *
 * - Un contestador automático (mensaje de ausencia, menú «escribí 1 para…»,
 *   «gracias por comunicarte, te respondemos a la brevedad») no es una
 *   persona: el bot no le responde, no usa herramientas, no deriva a una
 *   persona y no guarda datos. Cuando escriba una persona real, responde.
 * - Tope de bucle: si en el chat ya hubo varias respuestas inmediatas a lo
 *   que manda el bot, o el mismo mensaje largo se repite, se corta. 26/12: solo
 *   si TODO lo pendiente es automático o repetido, con dos topes duros (muchas
 *   instantáneas o el mismo saludo una y otra vez), y nunca ante una baja.
 * - «¿De dónde sacaron mi número?» o «borren mis datos»: disculpa automática,
 *   sin explicar el origen (el agente es asesor y no tiene ese dato), y se
 *   detiene el contacto. El origen lo atiende el equipo de marketing.
 */

import { sinContenido } from "@/lib/ai-agent/espera";
import { esTodoElMensaje, pideBaja } from "@/lib/hoy/baja";

/** Disculpa fija para quien pregunta por el origen de sus datos o pide la baja. */
export const TEXTO_DISCULPA_DATOS =
  "Te pido disculpas por la molestia. Desde acá no tengo el detalle de cómo nos llegó tu contacto, pero ya registré tu pedido y no te vamos a volver a escribir. ¡Que tengas un buen día!";

function normalizar(t: string): string {
  return (t ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const SENALES_AUTOMATICO: RegExp[] = [
  /\b(?:mensaje|respuesta|contestacion)\s+automatic[ao]\b/,
  /\bgracias por (?:comunicarte|comunicarse|contactarte|contactarse|contactarnos|escribirnos|escribir|tu mensaje|su mensaje|tu consulta|su consulta)\b[^]{0,160}\b(?:en breve|a la brevedad|lo antes posible|pronto|responderemos|te respondemos|le respondemos|te contestamos|le contestamos|te contestaremos|nos pondremos en contacto|te atenderemos|le atenderemos|un representante|un asesor te|te vamos a responder)\b/,
  /\b(?:en este momento|ahora|por el momento) no (?:podemos|estamos|nos encontramos)\b[^]{0,80}\b(?:atender\w*|responder\w*|contestar\w*|disponibles?)/,
  /\b(?:estamos|nos encontramos) (?:fuera (?:del|de) horario|cerrados)\b/,
  /\bnuestro horario de atencion (?:es|son)\b/,
  /\b(?:escribi|escriba|envia|envie|responde|responda|marca|marque|presiona|presione|selecciona|seleccione|elegi|elija|digita|digite)\b[^]{0,25}\b(?:la opcion |el numero |el )?\d\b[^]{0,10}\bpara\b/,
  /\bseleccione una opcion\b|\belegi una (?:de las siguientes )?opcion(?:es)?\b|\bmenu principal\b/,
];

/**
 * 14/11: contestadores que se escapaban, vistos en los chats de la v2 (sobre
 * todo en Marketing, donde 8 de 18 respuestas eran automáticas). Se suman a
 * las señales del 24/10, que no cambian. Ninguna es algo que escriba una
 * persona al responder un mensaje: todas son saludos de negocio, menús o
 * avisos de un bot.
 */
const SENALES_AUTOMATICO_1411: RegExp[] = [
  // «Gracias por comunicarte con [negocio]. ¿Cómo podemos ayudarte?»
  /\bgracias por (?:comunicarte|comunicarse|contactarte|contactarse|contactarnos|escribirnos) con\b[^]{0,80}\b(?:como|en que) (?:te |le |los |las )?(?:podemos|podriamos) ayudar/,
  // «Te comunicaste con [negocio]… seré tu asesor / en este momento…»
  /\bte comunicaste con\b[^]{0,120}\b(?:sere tu asesor|en este momento|en breve|a la brevedad|horario)/,
  // Horarios de atención del negocio.
  /\bnuestros horarios de atencion (?:es|son)\b|\brecorda nuestros horarios\b|\ben nuestro horario comercial\b/,
  // Menús de bots: «elegí una de las opciones», «superaste los intentos».
  /\belegi una de las opciones\b|\bsuperaste los intentos\b/,
  // Bajas automáticas de listas de ofertas.
  /\bvolver a suscribirte\b|\bya no te vamos a (?:mandar|enviar) (?:las |mas )?ofertas\b/,
  // Bot que saluda con el número de teléfono: «👋 5491…, quiero ayudarte con tu consulta».
  /\b\d{10,13}, quiero ayudarte con tu consulta\b/,
  /\bcuando quieras contratar algun servicio\b/,
  /\bestoy de receso\b[^]{0,60}\bvuelvo\b/,
];

/**
 * 15/11: contestadores que se escapaban en la auditoría (saludos de bienvenida
 * de negocios, asistentes virtuales, «escribí MENÚ», números dados de baja) y
 * contestadores en inglés y portugués. Ninguno es algo que escriba una persona
 * al contestar un mensaje.
 */
const SENALES_AUTOMATICO_1511: RegExp[] = [
  // «Bienvenido/a a [negocio]» + «¿en qué podemos ayudarte?»
  /\bbienvenid[oa]s? a\b[^]{0,80}\b(?:como|en que) (?:te |le |los |las )?(?:podemos|podriamos|puedo) ayudar/,
  // «Soy Ana, la asistente virtual de…» / «soy un bot»
  /\b(?:soy|te habla|te atiende|le atiende) (?:\w+, )?(?:el|la|tu|su)? ?(?:asistente|agente) virtual\b/,
  /\bsoy un (?:bot|robot|asistente automatico|chatbot)\b/,
  // «Escribí MENU / asesor / hola para…»
  /\b(?:escribi|escriba|envia|envie|responde|responda|tipea|tipee) (?:la palabra )?["'«]?(?:menu|asesor|inicio|hola|ayuda|operador|ventas)["'»]?\b[^]{0,40}\b(?:para|y te|y le)\b/,
  /\bpara (?:continuar|comenzar|empezar|volver al menu)[^]{0,20}\b(?:escribi|escriba|envia|envie|responde|responda|selecciona|seleccione|elegi|elija)\b/,
  // Número dado de baja o cambiado.
  /\beste numero (?:ya )?no (?:esta|se encuentra) (?:en uso|habilitado|activo|disponible)\b|\b(?:cambiamos|hemos cambiado) (?:de|nuestro) numero\b/,
  // «Gracias por contactarte. Para presupuestos enviá…»
  /\bgracias por (?:comunicarte|comunicarse|contactarte|contactarse|contactarnos|escribirnos)\b[^]{0,60}\bpara (?:presupuestos|pedidos|consultas|turnos|cotizaciones)\b/,
  // Catálogos y pedidos de bot: «¿Querés hacer un pedido? Mirá nuestro catálogo: http…»
  /\b(?:mira|mire|conoce|conozca|visita|visite) nuestro (?:catalogo|menu|sitio)\b[^]{0,40}https?:\/\//,
  // Inglés.
  /\b(?:thank you|thanks) for (?:contacting|reaching out|your message|messaging)\b/,
  /\b(?:we are|we're|our office is|the office is) (?:currently )?(?:closed|out of the office|away|unavailable)\b/,
  /\bwe(?:'ll| will) (?:get back to you|reply|respond)\b/,
  /\b(?:this is an )?automat(?:ed|ic) (?:reply|response|message)\b/,
  // Portugués.
  /\bobrigad[oa] (?:por|pelo) (?:entrar em contato|seu contato|sua mensagem|contatar)\b/,
  /\b(?:no momento|neste momento) (?:nao )?(?:estamos|podemos)\b[^]{0,40}\b(?:atender|responder|disponiveis)\b/,
  /\bresponderemos (?:em breve|o mais breve)\b|\bmensagem automatica\b/,
];

/**
 * 26/12: menú corto. Con dos opciones numeradas sola no alcanza (una persona también enumera), pero junto con «escribí el
 * número de la opción» es de máquina. Caso real: el bot le agradeció a un menú y lo pasó a una persona.
 */
const PIDE_EL_NUMERO_DE_OPCION = /\b(?:escrib|ingres|marc|respond|envi|digit|seleccion|indic|presion|tipe|elij|eleg)\w* (?:(?:solo|solamente|unicamente|con) )?(?:el|un) numero (?:de (?:la |tu |su )?opcion|de la lista|correspondiente|que correspond)/;

/** ¿El mensaje parece un contestador automático y no una persona? Pura. */
export function esRespuestaAutomatica(texto: string | null | undefined): boolean {
  const t = normalizar(texto ?? "");
  if (!t) return false;
  if (SENALES_AUTOMATICO.some((re) => re.test(t))) return true;
  if (SENALES_AUTOMATICO_1411.some((re) => re.test(t))) return true;
  if (SENALES_AUTOMATICO_1511.some((re) => re.test(t))) return true;
  // Menú numerado: tres o más opciones en líneas que empiezan con número o emoji de número.
  const opciones = (texto ?? "").split(/\n/).filter((l) => /^\s*(?:\d{1,2}\s*[).:\-–]|[0-9]️?⃣)/.test(l));
  return opciones.length >= 3 || (opciones.length === 2 && PIDE_EL_NUMERO_DE_OPCION.test(t));
}

/**
 * 25/12: para cuando el propio modelo decidió callar, como le pide su guía ante un contestador. Hace falta un saludo que
 * solo diría un negocio y una segunda señal, y que nadie hable de sí: «me chocaron el sábado a las 22 hs» o «vi su aviso
 * en www…, ¿qué horarios tienen?» son personas. Ante la duda, no: lo ve una persona.
 */
const SALUDO_DE_NEGOCIO: RegExp[] = [
  /\bgracias por (?:comunicarte|comunicarse|contactarte|contactarse|contactarnos|escribirnos|elegirnos|escribir a|tu mensaje|su mensaje|tu consulta|su consulta|tu contacto|su contacto)\b/,
  /\bbienvenid[oa]s? al?\b/,
  /\b(?:te|le|les|los) (?:respond|contest|atend|contactar)(?:emos|eremos|aremos)\b/,
  /\b(?:como|en que) (?:te |le |los |las )?(?:podemos|podriamos) ayudar/,
  /\b(?:dejanos|dejenos|indicanos|indiquenos|envianos|envienos|contanos|cuentenos) (?:tu|tus|su|sus|que|en que|como)\b/,
];
const ACOMPANA_AL_SALUDO: RegExp[] = [
  /\bhorarios?\b|\b(?:lunes|martes|sabados?)\b[^]{0,60}\b\d{1,2}(?:[:.]\d{2})? ?(?:hs?|a)\b/,
  /\b(?:en breve|a la brevedad|lo antes posible|enseguida|pronto)\b/,
  /\b(?:vacaciones|receso|feriado|cerrados?)\b/,
  /https?:\/\/|\bwww\.|\bcatalogo\b/,
];
const HABLA_DE_SI = /\b(?:yo|me|mi|mis|necesito|quiero|quisiera|queria|tengo|tenia|tuve|soy|estoy|estaba|busco|buscaba|puedo|podria|consulto|trabajo|trabajaba|vivo|compre|recibi|vi)\b/;

const LE_PIDE_AL_NEGOCIO = /\b(?:contest|respond|avis|llam|mand|pas|envi)(?:ame|enme|anme|eme)\b|\b(?:tienen|tenes|hacen|venden|aceptan|decime|diganme)\b/;

export function pareceContestador(texto: string | null | undefined): boolean {
  if (esRespuestaAutomatica(texto)) return true;
  const t = normalizar(texto ?? "");
  const saludos = SALUDO_DE_NEGOCIO.filter((re) => re.test(t)).length;
  if (!saludos || HABLA_DE_SI.test(t)) return false;
  // Con un solo saludo, una pregunta o un pedido es de alguien que espera: «gracias por tu mensaje, ¿qué horarios tienen?».
  return saludos >= 2 || (!texto?.includes("?") && !LE_PIDE_AL_NEGOCIO.test(t) && ACOMPANA_AL_SALUDO.some((re) => re.test(t)));
}

export interface MensajeHistorial {
  direction: string;
  sender_type?: string | null;
  body: string | null;
  created_at: string;
  message_type?: string | null;
}

/** Ventana y umbrales del tope de bucle. */
export const TOPE_BUCLE = {
  ventanaMin: 15,
  respuestaInmediataSeg: 10,
  inmediatasMax: 3,
  largoRepetido: 40,
  largoMinimoInmediata: 25,
  respuestaDePersonaSeg: 60,
  /** Topes duros: tantas instantáneas en una hora, o el mismo saludo largo ya recibido tantas veces. */
  inmediatasTope: 6,
  ventanaTopeMin: 60,
  vueltasMax: 3,
};

export type MotivoSinRespuesta = "respuesta_automatica" | "bucle_automatico";

export const TEXTO_SIN_RESPUESTA: Record<MotivoSinRespuesta, string> = {
  respuesta_automatica: "Respuesta automática de otro negocio: el bot no responde ni usa herramientas (regla 24/10).",
  bucle_automatico: "Bucle con un contestador automático: se cortó la conversación del bot (regla 24/10).",
};

/** 25/12: el modelo dejó la respuesta vacía ante lo que parece un contestador. Es lo que corresponde: no es una falla. */
export const TEXTO_SILENCIO_ANTE_CONTESTADOR = "Parece un contestador automático: el bot leyó el mensaje y no respondió (regla 24/10).";

/**
 * Decide si el bot NO debe responder porque del otro lado hay un contestador.
 * `historial` ordenado de más viejo a más nuevo. Pura.
 */
export function motivoParaNoResponder(historial: MensajeHistorial[], ahora: Date): MotivoSinRespuesta | null {
  if (!historial.length) return null;
  // Lo que llegó desde la última salida (lo que habría que responder ahora).
  let i = historial.length - 1;
  const pendientes: MensajeHistorial[] = [];
  while (i >= 0 && historial[i].direction === "entrante") {
    pendientes.unshift(historial[i]);
    i--;
  }
  if (!pendientes.length) return null;
  // 26/12: una baja se atiende siempre, venga después de lo que venga.
  if (pendientes.some((p) => pideBaja(p.body))) return null;
  // Un sticker, una reacción o un «no compatible» (menús de bots) no dicen si hay una persona: no cuentan.
  const conTexto = pendientes.filter((p) => !sinContenido(p) && !/^\[Mensaje no compatible/.test(p.body ?? ""));
  const porResponder = conTexto.length ? conTexto : pendientes;

  // Respuestas instantáneas a lo que mandó el bot: en la ventana corta y en la del tope duro.
  const desde = ahora.getTime() - TOPE_BUCLE.ventanaMin * 60_000;
  const desdeTope = ahora.getTime() - TOPE_BUCLE.ventanaTopeMin * 60_000;
  let inmediatas = 0;
  let inmediatasTope = 0;
  for (let k = 1; k < historial.length; k++) {
    const prev = historial[k - 1];
    const cur = historial[k];
    if (Date.parse(cur.created_at) < desdeTope) continue;
    if (prev.direction === "saliente" && (prev.sender_type ?? "agente_ia") === "agente_ia" && cur.direction === "entrante") {
      // 15/11: una persona rápida contesta corto («sí», «ok», «dale», un número):
      // eso no cuenta como bucle. Los contestadores mandan textos largos.
      if (normalizar(cur.body ?? "").length < TOPE_BUCLE.largoMinimoInmediata) continue;
      const seg = (Date.parse(cur.created_at) - Date.parse(prev.created_at)) / 1000;
      if (seg < 0 || seg > TOPE_BUCLE.respuestaInmediataSeg) continue;
      inmediatasTope++;
      if (Date.parse(cur.created_at) >= desde) inmediatas++;
    }
  }

  const anteriores = historial.slice(0, i + 1).filter((m) => m.direction === "entrante").map((m) => normalizar(m.body ?? ""));
  const veces = (p: MensajeHistorial) => {
    const t = normalizar(p.body ?? "");
    return t.length >= TOPE_BUCLE.largoRepetido ? anteriores.filter((a) => a === t).length : 0;
  };
  // Topes duros (26/12): los contestadores que cambian algo cada vez se escapan de «todo repetido». Vencen solos.
  if (inmediatasTope >= TOPE_BUCLE.inmediatasTope) return "bucle_automatico";
  if (porResponder.some((p) => veces(p) >= TOPE_BUCLE.vueltasMax && Date.parse(p.created_at) >= desde)) return "bucle_automatico";

  // 1) Bucle: el mismo mensaje largo ya había llegado antes (los contestadores se repiten).
  const rafaga = inmediatas >= TOPE_BUCLE.inmediatasMax;
  const hayRepetido = porResponder.some((p) => veces(p) > 0);
  // Con un saludo repetido o una ráfaga, un texto idéntico a uno anterior también es de máquina, mida lo que mida
  // (el pie «escribí OFERTAS», el «¿seguís ahí?»). Los rótulos del sistema («[Foto]») no son un texto repetido.
  const calcado = (p: MensajeHistorial) => {
    const t = normalizar(p.body ?? "");
    return !/^\[[^\]]*\]$/.test(t) && anteriores.includes(t);
  };
  const deMaquina = (p: MensajeHistorial) => veces(p) > 0 || esRespuestaAutomatica(p.body) || ((hayRepetido || rafaga) && calcado(p));
  if (hayRepetido && porResponder.every(deMaquina)) return "bucle_automatico";

  // 2) Bucle: varias respuestas instantáneas a lo que mandó el bot en poco tiempo.
  // Quien escribe recién pasado un rato de la última salida puede ser una persona.
  const salida = historial[i];
  const enseguida = (p: MensajeHistorial) => !!salida && Date.parse(p.created_at) - Date.parse(salida.created_at) <= TOPE_BUCLE.respuestaDePersonaSeg * 1000;
  if (rafaga && porResponder.every((p) => deMaquina(p) || enseguida(p))) return "bucle_automatico";

  // 3) Todo lo pendiente es de un contestador.
  if (porResponder.every((p) => esRespuestaAutomatica(p.body))) return "respuesta_automatica";
  return null;
}

const ORIGEN_DATOS: RegExp[] = [
  /\bde donde (?:sacaron|sacaste|sacan|sacas|tienen|tenes|obtuvieron|obtuviste|consiguieron|conseguiste|salio|saco|sale)\b[^?.!]{0,30}\b(?:mi|mis|el|este|los)\s+(?:numero|celular|cel|telefono|contacto|datos?|whats(?:app)?|wsp)\b/,
  /\bde donde (?:sacaron|sacaste|tienen|tenes|obtuvieron|consiguieron)\s+(?:mi|mis)\b/,
  /\bquien (?:les|te|le) (?:dio|paso|facilito)\s+(?:mi|mis|el|este)\s+(?:numero|celular|cel|telefono|contacto|datos?)\b/,
  /\bcomo (?:consiguieron|conseguiste|obtuvieron|obtuviste|sacaron|sacaste|tienen|tenes)\s+(?:mi|mis|este)\s+(?:numero|celular|cel|telefono|contacto|datos?)\b/,
];

const BAJA_DATOS: RegExp[] = [
  /\b(?:borr|elimin|sac|quit|suprim)(?:en|a|e|ame|enme|eme|alo|enlo)?\b[^?.!]{0,15}\b(?:mi|mis|este|el)\s+(?:numero|celular|cel|telefono|contacto|datos?)\b/,
  /\b(?:borrame|borrenme|eliminame|eliminenme|sacame|saquenme|quitenme|quitame)\b[^?.!]{0,20}\b(?:lista|base|registro|sistema|datos)\b/,
  /\b(?:den|dame|denme|darme|me dan|me den|quiero darme)\s+de baja\b/,
];

const QUIERE_SABER = /\b(?:(?:quiero|quisiera|necesito|exijo|me gustaria) saber|me (?:pueden|podrian|podes) decir|se puede saber|digan?me|decime)\b/;
/** «No me dan de baja»: se queja de otro. */
const NO_LE_DAN = /\bno\b[^?.!]{0,20}\b(?:dan|den|dame|darme)\b/;

/** ¿Pregunta de dónde salieron sus datos o pide borrarlos o darse de baja? Pura. */
export function pideOrigenOBajaDeDatos(texto: string | null | undefined): "origen" | "baja" | null {
  const t = normalizar(texto ?? "");
  const que = ORIGEN_DATOS.some((re) => re.test(t)) ? "origen" : BAJA_DATOS.some((re) => re.test(t)) ? "baja" : null;
  // 25/12: esto corta el contacto en el acto, así que tiene que ser todo el mensaje. «No me dan de baja y me siguen
  // cobrando», «borrá mi número viejo» o «¿de dónde sacaron mi número? igual me interesa» los lee el bot.
  return que && esTodoElMensaje(texto, [QUIERE_SABER, ...ORIGEN_DATOS, ...(que === "origen" ? BAJA_DATOS : [])]) && (que === "origen" || !NO_LE_DAN.test(t)) ? que : null;
}
