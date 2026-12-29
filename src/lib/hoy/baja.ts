/**
 * ¿La persona pide que no le escriban más? (25/12) Puras.
 *
 * Una regla fija no entiende el contexto: «no me quieren dar de baja», «necesito que dejen de molestarme» o «le puse: no me
 * escribas más» usan las palabras de una baja y son consultas. Por eso decide sola únicamente cuando el MENSAJE ENTERO es
 * el pedido, con su saludo y su bronca. Si sobra una palabra, lo lee el bot, que ve la charla completa y también puede dar
 * la baja; y si el bot falla, una persona. No hace falta que esta regla reconozca todo: hace falta que no se equivoque.
 */
import { loQueDijo, normalizar } from "@/lib/hoy/dicho";

const NO = "(?:no|ni|nunca|jamas)";
const LISTA = "(?:la|esta|su|tu|sus) (?:lista|base(?: de datos)?|agenda|contactos|sistema)";
const ENVIOS = "(?:mensajes|whatsapp|spam|propagandas?|publicidad(?:es)?|promo(?:ciones|s)?|ofertas|notificaciones|recordatorios|novedades)";
const ACOSO = "(?:escribir|molestar|contactar|llamar|joder|(?:hinchar|romper)(?: las (?:pelotas|bolas))?|insistir|comunicar|(?:mandar|enviar)(?:me|nos)? (?:mas )?(?:mensajes|cosas|spam|propaganda|publicidad))(?:me|nos|se)?";

/**
 * El pedido, dicho a quien le escribe. «Que no me llamen más» suelto, «no me moleste más» o «necesito que dejen de
 * escribirme» pueden ser de otro (un acreedor, un ex): esos los lee el bot. `DICHO_A_NOSOTROS` saca el «les pido que».
 */
const PEDIDOS = [
  `${NO} (?:mas )?(?:se )?(?:(?:me|nos) )?(?:escrib(?:an|as)|molest(?:en|es)|contact(?:en|es)|jod(?:an|as(?= mas\\b))|hinch(?:en|es)|comuniqu(?:en|es)|romp(?:an|as)(?: mas)?(?: las (?:pelotas|bolas))?)(?:me|nos)?`,
  `${NO} (?:me|nos) busqu(?:en|es)`,
  `${NO} (?:me |nos )?(?:escriba|moleste|llame|(?:mand|envi)e(?: mas)? mensajes)(?: por favor)? (?:nunca )?mas`,
  `${NO} (?:me |nos )?(?:mand|envi)e mas mensajes`,
  `${NO} (?:(?:me |nos )?llam(?:en|es)|(?:me|nos) habl(?:en|es))(?: por favor)? (?:nunca )?mas`,
  `${NO} (?:me |nos )?(?:mand|envi)(?:en|es)(?: por favor)?(?: mas)? ${ENVIOS}`,
  `${NO} (?:me |nos )?(?:mand|envi)(?:en|es)(?: por favor)? (?:(?:nunca )?mas (?:nada|cosas|info|informacion|avisos)|nada mas)`,
  `${NO} (?:me |nos )?(?:vuelvan|vuelvas) a (?:${ACOSO}|mandar(?:me|nos)? nada)`,
  `${NO} (?:me |nos )?sig(?:an|as) (?:escribi|llama|molesta|insisti|jodi|manda)(?:e?ndo)(?:me)?(?: mensajes)?`,
  `no (?:quiero|deseo|quisiera|autorizo|permito|acepto)(?: mas)? que (?:me |nos )?(?:escriban|escribas|molesten|contacten|busquen|llamen mas|manden(?: mas)? mensajes|vuelvan a ${ACOSO}|sigan (?:escribi|llama|molesta|manda)(?:e?ndo)(?:me)?(?: mensajes)?)`,
  "no (?:quiero|deseo|acepto)(?: recibir)?(?: mas)? mensajes|no mas (?:mensajes|spam)",
  // «No quiero recibir nada» también lo dice quien renuncia a una herencia.
  `no (?:quiero|deseo|acepto) recibir(?: mas)? (?:info|informacion|${ENVIOS})`,
  "no quiero saber (?:mas )?nada (?:mas )?(?:con|de) ustedes",
  // No vale «no dejen de escribirme» ni «no quiero que dejen de…».
  `(?<!\\b(?:no|nunca|tampoco|ni) (?:me |nos )?)(?:dej|par)(?:en|a|e|enme|ame|eme|ense)(?: ya)? de ${ACOSO}`,
  "dej(?:en|a|e)(?:me|nos) (?:en paz|tranquil[oa]s?)",
  `basta(?: ya)? (?:(?:de|con)(?: los| tantos)? (?:mensajes|llamadas|spam)|de ${ACOSO})`,
  `(?:corten|cortenla|cortala|corta|paren|paren la mano) (?:(?:con|de)(?: los| tantos)? mensajes|de ${ACOSO})`,
  `(?:me )?(?:pueden|podes|podrian|podrias)(?: por favor)? (?:dejar de ${ACOSO}|no ${ACOSO} mas|(?:sacar|borrar|eliminar|quitar)(?:me)? de ${LISTA}|(?:borrar|eliminar|sacar) mi (?:numero|contacto|telefono))`,
  "(?:(?:quiero|pido|solicito) (?:la |mi )?|(?:denme|dame|den)(?: de| la)? )baja(?: de (?:la|esta|su) (?:lista|base)| de este grupo| de (?:los|sus) mensajes)?",
  "(?:quiero )?(?:darme|me doy|me quiero dar) de baja de (?:(?:la|esta|su) (?:lista|base)|este grupo|(?:los|sus) mensajes)",
  `(?:(?:quiero )?que me )?(?:saquen|saques|sacame|saquenme|borren|borrame|borrenme|eliminen|eliminenme|eliminame|quiten|quitenme|quitame) de ${LISTA}`,
  `(?:borren|borra|eliminen|elimina|saquen|saca|quiten|quita) (?:(?:mi|este|el) (?:numero|contacto|telefono|celular)|(?:todos )?mis datos(?: personales)?)(?: de ${LISTA})?`,
  "(?:borrenme|borrame|eliminenme|eliminame)(?! (?:es[oe]|est[oe]|un|una|el|la|los|las)\\b)|desuscribirme|desuscribanme",
  "no autorizo (?:el uso de )?mis datos",
  "no (?:contactar|molestar|escribir)(?:me)?",
];
/** «Les pido que…», «ya les dije que…»: se lo dice a quien le escribe. Cualquier otro «que» delante puede ser de un tercero. */
const DICHO_A_NOSOTROS = /\b(?:(?:les|te|se los|se lo) (?:pido|pedi|dije|digo|repito|ruego|exijo|agradezco|agradeceria|avise)|agradeceria|agradezco)(?: por favor| (?:mil|varias|muchas|dos|tres|cuatro|cinco|\d+) veces)? que\b/g;
/** Una palabra sola: vale si es todo el mensaje y no lo pregunta («¿baja?»). */
const PALABRA_SOLA = /^(?:(?:hola|buenas) )?(?:baja|stop|unsubscribe|cancelar suscripcion)(?: (?:por favor|gracias|ya))*$/;

/** Lo que puede venir con el pedido sin cambiarlo. Una palabra que no esté acá ya es otra cosa: la lee el bot. */
const ACOMPANA = [
  // Saludo, trato y cortesía.
  "hola|holis|buen(?:as|os)?(?: dias?| tardes?| noches?)?|por favor|(?:muchas |muchisimas )?gracias|desde ya|igualmente|disculp(?:a|e|en)|perdon(?:en)?|saludos|chau|adios|okey|ok|dale|listo|bueno|bien|mir(?:a|e|en)|che|loco|flaco|senor(?:a|es|ita)?|amig[oa]s?|chicos|gente|muchachos|estimad[oa]s?|ustedes|uds|usted|vos",
  "(?:a|de|desde|por) (?:este|mi) (?:numero|celular|telefono)|(?:por|al) whatsapp|por (?:aca|aqui|este medio)|en (?:la|mi) vida|mensajes?",
  // Insistencia.
  "en serio|de una vez(?: por todas)?|de verdad|la verdad|otra vez|de nuevo|nuevamente|es la (?:ultima|segunda|tercera|cuarta|quinta|decima|enesima) vez(?: que (?:les |lo |se los )?(?:digo|pido|aviso|repito))?|con esto ya van (?:dos|tres|cuatro|cinco)|(?:que parte )?no (?:me |se )?ent(?:iend|end)(?:en|es|e|ieron|iste)|(?:me |se )?ent(?:iend|end)(?:en|es|e|ieron|iste)|escuch(?:a|e|en)(?:me)?|(?:esta|quedo) claro|entendido|puede ser|se puede|podra ser",
  "(?:les|se los|se lo|te|te lo) (?:dije|digo|pedi|pido|repito|avise|aviso|ruego|exijo|agradezco|agradeceria)|agradezco|agradeceria|(?:mil|varias|muchas|dos|tres|cuatro|cinco|\\d+) veces",
  // Bronca con los mensajes.
  "(?:estoy|me tienen|me tenes)(?: re| muy)? (?:cansad|hart|podrid)[oa]s?|me (?:canse|cansaron|cansan)|(?:de )?que me escriban|pesad[oa]s?|molest[oa]s|insoportables?|insistentes?|insisten|al pedo|es (?:un )?(?:acoso|spam)|me estan acosando|(?:los|las|te) (?:voy a )?(?:bloque|denunci|report)(?:o|ar|are)|la proxima|si (?:siguen|insisten|seguis|sigue)|por (?:acoso|acosarme|hostigamiento|spam|molestar)",
  // De dónde salió el número y quiénes son.
  `(?:nunca|no|jamas) (?:les |te )?(?:(?:pedi|solicite|autorice|consulte|deje|escribi|contacte|llene|complete)|(?:di|doy)(?= (?:mis|mi|permiso|autorizacion|consentimiento)))(?: (?:esto|informacion|info|mis datos|mi numero|permiso|autorizacion|consentimiento|mi (?:contacto|consentimiento)))?|no (?:se|tengo idea de) quien(?:es)? (?:son|sos|es)|no (?:los|te|las|lo) conozco|quien(?:es)? (?:son|sos|es|habla)|(?:de donde|como) (?:sacaron|sacaste|tienen|tenes|consiguieron|obtuvieron) (?:mi|este) (?:numero|contacto|telefono|celular)|quien (?:les|te|le) (?:dio|paso) (?:mi|este) (?:numero|contacto|telefono|celular)|por ?que me escriben`,
  // No le interesa o no es la persona.
  "no me interesan?(?: (?:lo que ofrecen|sus? servicios?))?|no estoy interesad[oa]|no quiero (?:saber )?nada|(?:con|de) ustedes|no necesito nada|(?:es |tienen (?:el|un) |esta(?:n)? |se )?(?:numero )?equivoc(?:ado|ada|ados|aron|o)(?: de (?:numero|persona))?|no soy (?:esa persona|quien buscan|la persona que buscan)",
  `${NO} (?:me |nos )?(?:escriban|llamen|molesten|contacten|manden|busquen|hablen|jodan|insistan)`,
  // Palabras sueltas, al final: antes se busca la frase entera («nunca pedí nada»).
  "ya|mas|nunca|jamas|nada|basta|corten|cortenla|cortala|no (?:insist(?:an|as|ir)|jodas)|que|porque|y|o|ni|no|a|de|el|la|los|las|lo|un|una|unos|unas|me|mi|se|es|son|sos|esto|eso|este|esta|por|para|con|en|al|del|tan|muy|re|tambien|entonces|pero|si|igual|yo|le|les|nos|te|su|sus",
];
const global = (partes: string[], antes = "") => new RegExp(`${antes}\\b(?:${partes.join("|")})(?= |$)`, "g");
const PEDIDO = global(PEDIDOS, "(?<!\\bque )");
const ACOMPANAMIENTO = ACOMPANA.map((p) => global([p]));

const sobra = (t: string) => ACOMPANAMIENTO.reduce((resto, re) => resto.replace(re, " "), t).trim() !== "";

/** El mensaje sin el pedido. Igual al original si no hay ninguno. */
const sinPedido = (t: string) => t.replace(DICHO_A_NOSOTROS, " ").replace(/\s+/g, " ").trim().replace(PEDIDO, " ");

/**
 * ¿El mensaje entero es eso, con su saludo y su bronca? `propio`: lo que reconoce cada filtro de recepción (la pregunta por
 * el origen de los datos, un insulto, una amenaza).
 */
export function esTodoElMensaje(texto: string | null | undefined, propio: RegExp[]): boolean {
  let t = normalizar(loQueDijo(texto));
  for (const re of propio) t = t.replace(new RegExp(re.source, "g"), " ");
  return !sobra(sinPedido(t.replace(/\s+/g, " ").trim()));
}

/** ¿No dice nada más que un saludo, un agradecimiento o la bronca de un pedido de baja? */
export function soloAcompanaLaBaja(texto: string | null | undefined): boolean {
  return !sobra(normalizar(loQueDijo(texto)));
}

export function pideBaja(texto: string | null | undefined): boolean {
  const dicho = loQueDijo(texto);
  const t = normalizar(dicho);
  if (PALABRA_SOLA.test(t)) return !dicho.includes("?");
  const resto = sinPedido(t);
  return resto.length !== t.replace(DICHO_A_NOSOTROS, " ").replace(/\s+/g, " ").trim().length && !sobra(resto);
}

/** Un «no», un «basta» o un «dejen» cerca de escribir, llamar o mandar; o que nos va a bloquear o denunciar. */
const PIDE_CORTAR =
  /\b(?:no|ni|nunca|jamas|dejen|dejense|deja|dejar|paren|corten|cortala|basta|abst\w+)\b(?: \w+){0,4} (?:escrib|molest|contact|insist|comuni|llam|mand|envi|jod|hinch|mensaj|romp|recib|llen)\w*|\b(?:de donde|como) (?:sacaron|sacaste|tienen|consiguieron|obtuvieron)\b|\bdesuscrib\w+|\bsacar(?:me)? de (?:la|esta|su|tu) (?:lista|base)\b|\b(?:los|las|te) (?:voy a )?(?:denunci|report|bloque)\w+|\breport(?:ad[oa]|ar (?:el|este) numero)\b|\b(?:basta|stop|baja|borr(?:en|ar|ame|enme|a)|saquen(?:me)?|sacame|eliminen(?:me)?|eliminame|spam|esto es acoso|(?:me tienen|estoy) (?:hart|cansad|podrid)[oa])\b/;
/** Trae algo para atender: con esto, un «ya tengo» o un «no» no suenan a rechazo. */
const TRAE_ALGO =
  /\b(?:necesit(?:o|aria|amos)|quier(?:o|e|emos)|quisiera|queria|busco|preciso|puedo|podr(?:ia|ian|ias)|pueden|ayuda(?:r|rme)?|consultar(?:les|te)?|cotizar?|cuanto (?:sale|cuesta|es|esta)|que (?:hago|tengo que hacer)|me (?:conviene|corresponde|interesa\w*)|interesad[oa]s?|indemnizacion|accidente|despid(?:o|ieron)|juicio (?:de|por|contra))\b/;
/** «No necesito nada», «no quiero ningún plan»: negado, no es algo para atender. */
const NEGADO =
  /\b(?:no|ni|nunca|tampoco|jamas) (?:me |les |los |las |lo |la |le |te |se |nos )?(?:necesit\w+|quier\w+|quis\w+|querem\w+|busc\w+|preci[sz]\w+|interes\w+|puedo|estoy interesad\w+)(?: (?:nada|ningun[oa]?|mas|otr[oa]s?|un|una|de|el|la|los|las|su|sus|mi|es[ae]|este|esta|en)){0,3}(?: \w+)?/g;
/** No le interesa, no es la persona, ya lo resolvió, no sigue o se despide. */
const DICE_QUE_NO = new RegExp(
  [
    "^(?:no|nop|ya|paso|al final|cort\\w+|par[ae]n?)\\b",
    "\\bno (?:me |nos |le )?(?:interes\\w*|estoy interesad[oa]|quiero (?:nada|mas|seguir|saber)|necesito (?:nada|mas)|(?:voy a |quiero )?(?:seguir|avanzar|continuar)|soy (?:quien|yo|el|ella|es[ae]|la persona)|vive)\\b",
    "\\b(?:no|nunca) (?:los |les |te )?(?:consulte|pedi|solicite|complete|llene|deje|escribi|contacte)\\b",
    "\\b(?:decidi|decidimos|prefiero|preferimos|por (?:ahora|el momento)|gracias pero|ahora) no\\b|\\bno (?:muchas )?gracias\\b|\\b(?:desisto|dejalo|equivoc\\w+)\\b|\\bya esta$",
    "\\bya (?:lo |la |me |esta |fue |quedo )*(?:resolv|resuelt|solucion|arregl|compr|cobr|pag|consegu|contrat|firm|cerr|teng|tenem)\\w*",
  ].join("|")
);

/** ¿Puede estar pidiendo que no le escriban? Para frenar algo automático y que lo mire una persona, no para detener. */
export function puedePedirBaja(texto: string | null | undefined): boolean {
  return PIDE_CORTAR.test(normalizar(loQueDijo(texto))) || pideBaja(texto);
}

/**
 * ¿Puede estar diciendo que no, que ya está o que no le escriban? Alcanza con la sospecha: no detiene ni cierra nada, solo
 * evita mandarle un «te contacta un asesor». «Ya tengo los papeles, quiero empezar» trae algo para atender: no suena a rechazo.
 */
export function suenaARechazo(texto: string | null | undefined): boolean {
  if (puedePedirBaja(texto)) return true;
  const t = normalizar(loQueDijo(texto));
  // «Ok, gracias»: no pregunta nada.
  const seDespide = /\bgracias\b/.test(t) && soloAcompanaLaBaja(texto);
  return (seDespide || DICE_QUE_NO.test(t)) && !TRAE_ALGO.test(t.replace(NEGADO, " "));
}
