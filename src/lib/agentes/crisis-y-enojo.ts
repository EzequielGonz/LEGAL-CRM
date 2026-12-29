/**
 * Crisis, enojo y amenaza (15/11, decisiones de la responsable). Reglas fijas,
 * sin depender del modelo:
 * - Crisis (la persona habla de quitarse la vida o de hacerse daño): se le
 *   mandan las líneas de ayuda, el bot deja de venderle y aparece un cartel de
 *   urgencia en el panel.
 * - Enojo dirigido a nosotros: disculpa breve y se corta (detención).
 * - Amenaza o denuncia: disculpa breve, se corta y se avisa (incidencia).
 * Funciones puras.
 */

import { esTodoElMensaje } from "@/lib/hoy/baja";

function normalizar(t: unknown): string {
  return String(t ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// «Me quiero morir de risa / de vergüenza / con los precios» no es una crisis.
const NO_LITERAL = "(?! de (?:(?:la |tanta |una )?(?:risa|verguenza|amor|calor|frio|hambre|sueno|ganas|aburrimiento|envidia|bronca|pena|emocion|alegria|felicidad|tristeza)))(?! con (?:los|las|el|la|este|esta|esos|esas) )";

const SENALES_CRISIS: RegExp[] = [
  /\bsuicid\w*/,
  /\bme (?:voy a|quiero) (?:quitar|sacar) la vida\b/,
  new RegExp(`\\bmatarme\\b${NO_LITERAL}`),
  /\b(?:quitarme la vida|sacarme la vida|terminar con mi vida|acabar con mi vida|terminar con mi existencia)\b/,
  new RegExp(`\\bme (?:voy a|quiero|quisiera|kiero) (?:matar|morir|desaparecer para siempre|desaparecer)\\b${NO_LITERAL}`),
  new RegExp(`\\b(?:quiero|quisiera) morirme\\b${NO_LITERAL}`),
  new RegExp(`(?:^|[.!?,] *)me mato\\b${NO_LITERAL}(?! (?:trabajando|estudiando|laburando|corriendo))`),
  /\bojala (?:me muera|no despertar|no despierte)\b/,
  /\bno vale la pena (?:vivir|seguir viviendo|seguir con vida)\b/,
  /\bme voy a tirar (?:de|del|abajo de|bajo) (?:un|una|el|la) (?:puente|edificio|balcon|ventana|tren|subte|colectivo)\b/,
  // Revisión 15/11: «no quiero vivir en esa zona» o «seguir viviendo con mi ex» no son crisis.
  /\bno (?:quiero|tengo ganas de|aguanto) (?:vivir|seguir viviendo|seguir con vida|estar vivo|estar viva)\b(?! (?:en|con|aca|ahi|alli|asi|cerca|lejos|juntos|solo|sola|de|del|al|por) )(?! (?:en|con|aca|ahi|alli|asi)$)/,
  /\bpienso en (?:morir|matarme|morirme|quitarme|suicid\w*)\b/,
  /\b(?:cortarme las venas|lastimarme a proposito|autolesion\w*|hacerme dano a proposito)\b/,
  /\b(?:ya )?no le encuentro sentido a (?:la|mi) vida\b/,
  /\bseria mejor (?:estar muerto|estar muerta|morirme|no estar)\b/,
];

/** ¿El mensaje habla de quitarse la vida o de hacerse daño? Ante la duda, sí. Pura. */
export function esCrisis(texto: unknown): boolean {
  const t = normalizar(texto);
  if (!t) return false;
  return SENALES_CRISIS.some((re) => re.test(t));
}

/**
 * Texto fijo con las líneas de ayuda. Números confirmados el 15/11 con el
 * Centro de Asistencia al Suicida (135 desde CABA y GBA; 0800 345 1435 y
 * (011) 5275-1135 desde todo el país) y el 911. Sin negritas: WhatsApp no
 * muestra el formato de Markdown.
 */
export const TEXTO_CRISIS = [
  "Lamento mucho que estés pasando por esto. No tenés que atravesarlo en soledad: hay personas preparadas para escucharte ahora mismo, gratis y de forma confidencial.",
  "",
  "• Centro de Asistencia al Suicida: 135 (desde CABA y Gran Buenos Aires), o 0800 345 1435 y (011) 5275-1135 desde todo el país.",
  "• Si estás en peligro ahora, llamá al 911 o acercate a la guardia más cercana.",
  "",
  "Por favor, comunicate con alguna de estas líneas o con alguien de confianza.",
].join("\n");

const ENOJO: RegExp[] = [
  /\b(?:dejen|deja|deje|dejate|dejense) de (?:joder|molestar|escribir|escribirme|mandar|mandarme|romper|hinchar|llenarme)\b(?! (?:a|al|a la|a los|a mi|a mis) )/,
  // Revisión 15/11: «no me molestes ahora, escribime mañana» no es enojo (pide otro momento).
  // 25/12: «no me jodas» suelto es sorpresa («¿ese es el precio?»).
  /\bno (?:me )?(?:jodan|molesten|rompan|hinchen|jodas(?= mas)|molestes)\b(?!.*\b(?:ahora|hoy|despues|manana|mas tarde|escribime|escribanme|llamame|llamenme)\b)/,
  /\bdejame de (?:joder|molestar|romper|hinchar)\b/,
  /\bbasta de (?:mensajes|escribir|escribirme|molestar|joder|mandar)\b/,
  // Revisión 15/11: el insulto cuenta si es el mensaje entero o va contra «ustedes» (no «mi jefe es un hdp»).
  // 25/12: «son unos hdp» suelto puede ser del jefe: lo lee el bot.
  /^(?:(?:sos|que|manga de)\s+)?(?:un\s+)?(?:hdp|hijos? de (?:re)?puta|la concha de (?:tu|su|la) madre|andate a la mierda|vayanse a la mierda)[\s.!]*$/,
  /\b(?:andate|vayanse|vallanse) a la mierda\b/,
  /\bmetanse (?:el|los) /,
  /\bdejen de mandarme (?:spam|mensajes)\b|\besto es spam\b|\bson spam\b/,
];

/** Un insulto suelto («son unos chorros») puede ser del jefe o de la ART: es con nosotros si dice «ustedes» o habla de los mensajes. */
const INSULTO: RegExp[] = [
  /\bustedes son (?:unos |unas )?(?:pesad|forr|pelotud|bolud|chant|estafador|chorr|ladron|idiota|imbecil|mentiros)\w*/,
  /^sos (?:un |una )?(?:pesad|forr|pelotud|bolud|chant|estafador|chorr|ladron|idiota|imbecil|mentiros)\w*/,
  /\b(?:ustedes|vos|sos)\b[^.!?]{0,20}\b(?:hdp|hijos? de (?:re)?puta)\b/,
  /\b(?:que|son re|son muy|son unos|son unas) pesad(?:o|a|os|as)\b/,
];
const ME_TIENEN_HARTO = /\bme (?:tienen|tenes) (?:re )?(?:podrid|hart|cansad|las bolas llenas)\w*/;
const DE_LOS_MENSAJES = /\b(?:(?:con |de )?(?:los |tantos |sus )?(?:mensajes|mensajitos|whatsapps?|spam)|(?:con |de )?(?:tanto )?(?:mandar|mandando|escribir|escribiendo)(?: mensajes)?|todo el dia)\b/;

/**
 * ¿Es enojo dirigido a quien le escribe (no el enojo con su ART, su jefe o su prepaga)? Pura.
 * 25/12: con esto se corta el contacto en el acto, así que tiene que ser todo el mensaje. «Son unos ladrones, no me pagaron
 * las vacaciones», «dejen de joder, dijo mi jefe» o «dejen de mandar audios y escriban» los lee el bot, que ve la charla y
 * también puede disculparse y cortar.
 */
export function esEnojoConNosotros(texto: unknown): boolean {
  const t = normalizar(texto);
  if (!t) return false;
  const harto = ME_TIENEN_HARTO.test(t) && DE_LOS_MENSAJES.test(t);
  if (!harto && ![...ENOJO, ...INSULTO].some((re) => re.test(t))) return false;
  // «¿Esto es spam?» lo pregunta quien no sabe quién le escribe.
  if (/\bspam ?\?/.test(t)) return false;
  return esTodoElMensaje(String(texto), [...ENOJO, ...INSULTO, ME_TIENEN_HARTO, DE_LOS_MENSAJES]);
}

/** Disculpa breve ante el enojo (después se corta). */
export const TEXTO_DISCULPA_ENOJO = "Disculpá la molestia, no te vamos a escribir más. Que tengas un buen día.";

/** Disculpa breve ante una amenaza o denuncia (después se corta y se avisa al equipo). */
export const TEXTO_DISCULPA_AMENAZA = "Disculpá la molestia. Ya registramos tu pedido y no te vamos a volver a escribir.";
