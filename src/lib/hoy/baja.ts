/**
 * ¿La persona pide que no le escriban más? (25/12) Pura.
 *
 * Es una pregunta distinta de «¿cerró la charla?» (`descartes.ts`). Una baja vale aunque venga con bronca o con una
 * explicación («no me escriban más, nunca pedí nada»): si no se reconoce, le siguen llegando mensajes. No es una baja si
 * pide otra forma («no me llamen, escríbanme»), otro momento («no me llamen ahora») o menos de algo («no me manden más
 * audios»), si trae una consulta, o si habla de otro («quiero que el banco deje de llamarme»).
 */
import { MARCA_AUDIO_AGENTE } from "@/lib/audios/reglas";

/** Lo que dijo la persona, sin la marca que se le agrega a un audio pasado a texto. */
export const sinMarcaDeAudio = (texto: string): string => (texto.trimStart().startsWith(MARCA_AUDIO_AGENTE) ? texto.trimStart().slice(MARCA_AUDIO_AGENTE.length).trim() : texto);

export const sinAcentos = (t: string): string =>
  t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[¿?¡!.,;:«»"']/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const ESCRIBIR = "escrib(?:an|as|a)|molest(?:en|es|e)|contact(?:en|es|e)|busqu(?:en|es|e)|jod(?:an|as|a)|hinch(?:en|es|e)";
const LLAMAR = "llam(?:en|es|e)|habl(?:en|es|e)";
const MANDAR = "(?:mand|envi|pas)(?:en|es|e)";
/** Lo que se manda en cadena: pedir que no llegue más es una baja. Un audio, una foto o «más opciones» no. */
const COSAS = "mensajes?|msj|msjs|whats?apps?|wsp|wpp|llamad[oa]s?|propagandas?|publicidad(?:es)?|promo(?:ciones|s)?|ofertas?|spam|cosas|info|informacion|nada|esto|estos";
const INFINITIVO = "(?:escribir|molestar|contactar|llamar|mandar|enviar|joder|hinchar|romper)(?:me|nos|le|les)?";
const COLA = `(?: (?:por favor|mas|nunca|jamas|ya|${COSAS}))*`;

/** Cada una, sola, ya es un pedido de baja. */
const FIRMES = [
  // «no me escriban», «ni me escriban ni me llamen más», «no vuelvan a llamarme».
  `(?:no|ni|nunca|jamas) (?:mas )?(?:me |nos )?(?:${ESCRIBIR})(?:me|nos)?${COLA}`,
  `(?:no|ni|nunca|jamas) (?:me |nos )?(?:${LLAMAR}|${MANDAR})(?: (?:o|ni|y) (?:me |nos )?(?:${ESCRIBIR}|${LLAMAR}|${MANDAR}))*(?: por favor)? (?:mas|nunca mas|jamas)(?! (?:tarde|temprano|de|es[ae]|es[oa]s|el|la|los|las|una?) )${COLA}`,
  `(?:no|ni) (?:me |nos )?(?:${MANDAR}) (?:${COSAS})${COLA}`,
  `(?:no|nunca|jamas) (?:mas )?(?:me |nos )?vuelv(?:an|as|a) a ${INFINITIVO}${COLA}`,
  // «dejen de escribir», «paren de mandar mensajes», «déjenme en paz». «Mi ex no deja de molestarme» no.
  `(?<!no |no me |nunca )(?:dej|par|cort)(?:en|a|e|ame|enme|eme|ala|enla|ela)(?: ya)?(?: de| con)(?: (?:los|tantos))? (?:${INFINITIVO}|mensajes)${COLA}`,
  "dej(?:ame|enme|eme) (?:en paz|tranquil[oa])",
  // «¿Pueden dejar de escribirme?», «¿pueden no escribirme más?», «no autorizo que me escriban».
  `(?:me )?(?:pued(?:en|es|e)|podes|podr(?:ian|ias|ia))(?: por favor)? (?:dejar de ${INFINITIVO}|no ${INFINITIVO} mas)${COLA}`,
  `no (?:autorizo|permito|acepto|les doy permiso para) (?:que me (?:${ESCRIBIR}|${LLAMAR}|${MANDAR})|el uso de mis datos)${COLA}`,
  // «Que me saquen de la lista», «borren mi número».
  "(?:que me )?(?:saquen|saques|saca|borren|borra|eliminen|elimina|quiten|quita)(?:me)? (?:de (?:la|su|esa|esta|sus|tu) (?:lista|base|agenda|contactos)(?! de espera)|(?:mi|este) (?:numero|contacto|telefono|celular))",
  `no (?:quiero|quisiera|deseo|queremos)(?: mas)? (?:que me (?:${ESCRIBIR}|${LLAMAR}|${MANDAR})|recibir(?= (?:mas|${COSAS})|$)|(?:mensajes|llamad[oa]s)|saber(?: mas)? nada)${COLA}`,
  `no quiero mas (?:${COSAS})${COLA}`,
  "(?:den|da|de)(?:me|nos) de baja",
  "no molestar",
];
/** La palabra sola que se usa para salir de una lista. */
const PALABRA_SOLA = /^(?:stop|no molestar|desuscribir(?:me)?|cancelar suscripcion)$/;
const FIRME = new RegExp(`\\b(?:${FIRMES.join("|")})\\b`, "g");

/** Justo después del pedido: es un horario, un canal o un formato, no una baja. */
const CON_LIMITE = new RegExp(
  `\\b(?:no|ni) (?:me |nos )?(?:${ESCRIBIR}|${LLAMAR}|${MANDAR})(?: por favor)?(?: mas)?(?: (?:${COSAS}))?(?: por favor)? (?:hoy|ahora|hasta|antes|despues|entre|durante|tan|tarde|temprano|de (?:noche|madrugada|dia)|(?:a|en|por) (?:la|las|el|los|esta|estas|este) (?:noche|madrugada|manana|tarde|siesta|hora|horas|horario|\\d+)|a (?:cada rato|toda hora)|en horario|(?:los )?(?:lunes|martes|miercoles|jueves|viernes|sabados?|domingos?|feriados?|fines)|al (?:trabajo|laburo|fijo|privado|mail|correo)|por telefono|(?:mas )?(?:audios?|fotos?|videos?|imagenes|archivos?|documentos?|pdfs?|links?|opciones|modelos|presupuestos)|de (?!nuevo|donde|verdad|nada|inmediato|una (?:buena )?vez(?: por todas|$)|ustedes|(?:este|ese) numero|noche|madrugada|dia)\\w+)\\b`
);

/** Pide que le hablen: de otra forma, por otro lado o en otro número. */
const PIDE_CONTACTO =
  /\b(?:escrib(?:an|anme|ame|ime|anos)|respond(?:an|anme|ame|eme)|contest(?:en|enme|ame|eme)|llam(?:en|enme|ame|eme)|habl(?:en|enme|ame|eme)|mand(?:en|enme|ame|eme)|envi(?:en|enme|ame|eme)|pas(?:enme|ame|eme)|contact(?:en|enme|ame|eme)|avis(?:en|enme|ame|eme)|dig(?:an|anme|ame)|decime|expli(?:quen|quenme|came|queme)|atiend(?:an|anme|ame)|ayud(?:en|enme|ame|eme))\b|\b(?:prefiero|mejor (?:por|un|con)|solo (?:por|mensajes?|whats?app|mail)|(?:nuevo|otro) (?:numero|celular|telefono)|cambie de (?:numero|celular|telefono))\b/;
/** «…, no me llamen»: al lado de una baja dice lo mismo. */
const TAMPOCO = new RegExp(`\\b(?:no|ni) (?:me |nos )?(?:${ESCRIBIR}|${LLAMAR}|${MANDAR})\\b`, "g");
/** «Yo les aviso», «cualquier cosa los llamo»: pide que esperen, no que lo saquen. */
const AVISA_DESPUES = /\b(?:les|te|le|los|lo|la) (?:aviso|escribo|llamo|hablo|contacto|confirmo)\b|\byo me (?:comunico|contacto)\b/;
/** «Me cansé de que me escriban»: es la queja, no un pedido de que le escriban. */
const QUEJA = new RegExp(`\\b(?:cans|hart|podrid|molest|odi|detest)\\w* (?:de )?que (?:me|nos) (?:${ESCRIBIR}|${LLAMAR}|${MANDAR})\\b`, "g");

/** Trae algo para atender: lo tiene que ver alguien antes de darlo de baja. */
const TRAE_CONSULTA =
  /\b(?:necesit(?:o|aria|amos)|quier(?:o|e|emos)|quisiera|queria|busco|preciso|puedo|podr(?:ia|ian|ias)|pueden|ayuda(?:r|rme)?|consultar(?:les|te)?|cotizar?|cuanto (?:sale|cuesta|es|esta)|que (?:hago|tengo que hacer)|como hago|me conviene|me corresponde|indemnizacion|despid(?:o|ieron)|juicio (?:de|por|contra)|perimetral|restriccion|banco|financiera|prestamo|deuda|cobrador(?:es)?|acreedor(?:es)?)\b/;
/** «Denme de baja el servicio», «de la obra social»: es otra baja. */
const BAJA_DE_OTRA_COSA = /\bde baja\b.*\b(?:servicio|trabajo|medica|laboral|seguro|cuenta|linea|plan|tarjeta|obra social|prepaga|cobertura|sindicato|monotributo|internet|patente|auto)\b/;
/** «No necesito nada», «no quiero ningún plan»: negado, no es una consulta. */
const NEGADO = /\b(?:no|ni|nunca|tampoco|jamas) (?:me |les |los |las |lo |la |le |te |se |nos )?(?:necesit\w+|quier\w+|quis\w+|querem\w+|busc\w+|preci[sz]\w+|ped[ií]\w*|pid\w+|solicit\w+|autoric\w+|interes\w+|teng\w+|tuv\w+|hice|contrat\w+|di|doy|puedo)(?: (?:nada|ningun[oa]?|mas|otr[oa]s?|un|una|de|el|la|los|las|su|sus|mi|es[ae]|este|esta|en|mi)){0,3}(?: \w+)?/g;
/** Bronca de siempre, que no abre una consulta: de dónde salió el número, que es de otro, que ya se avisó. */
const BRONCA =
  /\bquien(?:es)? (?:es|sos|son|habla)(?: ustedes| est[eo])?\b|\b(?:(?:quiero|quisiera|queria) saber |me (?:pueden|podrian) decir |se puede saber |diganme |digame )?(?:de donde|quien(?:es)?|como|por que|porque|con que)\b(?: \w+){0,5}? (?:numero|telefono|celular|contacto|datos|escriben|llaman|molestan|mandan|son|habla|autorizo|permiso)\b|\b(?:les|te|le|se los|se lo) (?:pido|pedi|ruego|dije|digo|exijo|agradezco|agradeceria|repito)(?: por favor)?\b|\b(?:quiero|necesito|quisiera|queria|preciso|pido|exijo)(?: por favor)?(?: que)?(?= BAJA)/g;
/** El que molesta es otro: es una consulta («que no me escriba más mi ex», «no quiero que me llamen del banco»). */
const OTRO = "ex|marido|esposo|esposa|pareja|novi[oa]|padre|madre|vecin[oa]|jefe|patron|denuncia para que";
const LO_HACE_OTRO = "(?:no|ni) (?:me |nos )?(?:escriba|moleste|contacte|busque|llame|hable|joda|hinche)";
const DE_UN_TERCERO = new RegExp(`\\b${LO_HACE_OTRO}\\b.*\\b(?:${OTRO})\\b|\\b(?:${OTRO})\\b.*\\b${LO_HACE_OTRO}\\b|\\bque me (?:${ESCRIBIR}|${LLAMAR}|${MANDAR})(?: mas)? (?:del|de la|de los|de las)\\b`);

/** Una pregunta que no es de la bronca de siempre ni un «¿ok?» es algo para contestar. */
function preguntaAlgo(original: string): boolean {
  return original.split(/(?<=[?])|[.!\n]/).some((parte) => {
    if (!parte.includes("?")) return false;
    const resto = sinAcentos(parte).replace(FIRME, " ").replace(BRONCA, " ").replace(/\b(?:ok|okey|si|no|entendido|entienden|entendieron|se entiende|puede ser|esta claro|quedo claro|estamos|dale|y|eh|que|hola|buenas?|tardes|dias|noches|por favor|gracias|mi|el|este)\b/g, " ").trim();
    return resto !== "";
  });
}

export function pideBaja(texto: string | null | undefined): boolean {
  const original = sinMarcaDeAudio(texto ?? "");
  const t = sinAcentos(original);
  if (!t || t.length > 320 || CON_LIMITE.test(t) || DE_UN_TERCERO.test(t) || BAJA_DE_OTRA_COSA.test(t)) return false;
  if (PALABRA_SOLA.test(t)) return true;
  const sinQueja = t.replace(QUEJA, " ");
  // «BAJA» marca dónde estaba el pedido: «quiero que… no me escriban más» no es un «quiero» de consulta.
  const resto = sinQueja.replace(FIRME, "BAJA").replace(TAMPOCO, " ");
  if (!resto.includes("BAJA") || PIDE_CONTACTO.test(resto) || AVISA_DESPUES.test(resto)) return false;
  return !TRAE_CONSULTA.test(resto.replace(BRONCA, " ").replace(NEGADO, " ")) && !preguntaAlgo(original);
}
