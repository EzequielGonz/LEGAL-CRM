/**
 * ¿La persona pide que no le escriban más? (25/12) Puras.
 *
 * Es una pregunta distinta de «¿cerró la charla?» (`descartes.ts`), con dos respuestas:
 * - `pideBaja`: está claro. Se registra la detención sin que nadie lo mire, así que ante la duda es no.
 * - `suenaARechazo`: puede ser. No detiene ni cierra nada: solo evita mandarle un «te contacta un asesor» a alguien que
 *   quizá pidió que no le escriban. Ese chat lo mira una persona.
 *
 * Lo que decide es por dónde le hablamos: «no me escriban más» es una baja aunque venga con bronca o con un motivo.
 * «No me llamen más», «no quiero publicidad» o «basta» lo son solo si no dice nada más.
 */
import { loQueDijo, normalizar, palabrasSinReconocer } from "@/lib/hoy/dicho";

const NO_ESCRIBAN = "escrib(?:an|as)|molest(?:en|es)|contact(?:en|es)|busqu(?:en|es)|jod(?:an|as|a)|hinch(?:en|es)|insist(?:an|as)|comuniqu(?:en|es)";
/** «No me contacte»: puede ser «usted» o «yo no me contacté». Con «más» no hay duda. */
const NO_ESCRIBA_USTED = "escriba|(?:molest|contact|busqu|hinch|comuniqu)e";
const NO_LLAMEN = "llam(?:en|es|e)|habl(?:en|es|e)";
const NO_MANDEN = "(?:mand|envi|pas)(?:en|es|e)";
/** Lo que mandamos en cadena. Un audio, una foto o «más precios» es otra cosa. */
const COSAS = "mensajes?|whatsapp|propagandas?|publicidad(?:es)?|promo(?:ciones|s)?|ofertas?|spam|cosas|info|informacion|novedades|avisos|recordatorios|notificaciones|nada|esto|estos";
const ESCRIBIR = "(?:escribir|molestar|contactar|llamar|joder|hinchar|romper|insistir|comunicar)(?:me|nos|le|les|se)?";
const COSAS_O_NADA = `(?:(?:los |tantos |mas |sus )?(?:${COSAS})|por favor|gracias|mas)`;
const SIN_NEGAR = "(?<!\\b(?:no|nunca|tampoco|ni) (?:me |nos )?)(?<!\\b(?:no|tampoco) quiero (?:que )?(?:me )?)";
const ESCRIBIENDO = "(?:escribi|llama|manda|envia|molesta|contacta|insisti|jodi|hincha)(?:e?ndo)(?:me|nos)?";
const COLA = `(?: (?:por favor|mas|nunca|jamas|ya(?= (?:por favor|gracias|basta|no|que|mas|nunca)\\b|$)|por whatsapp|por (?:aca|aqui|este medio)|a este numero|${COSAS}))*`;
/** Después de «no me manden más» solo puede venir esto: «no me manden más precios» o «al centro» no son una baja. */
const SIN_OBJETO = "(?= (?:que|porque|por favor|gracias|ya|y|ni|no|los|me|estoy|basta|senor|loco|che|uds|ustedes)\\b|$)";

const FIRMES = [
  `(?:no|ni|jamas) (?:mas )?(?:se )?(?:me |nos )?(?:${NO_ESCRIBAN})(?:me|nos)?${COLA}`,
  `(?:no|ni|jamas) (?:se )?(?:me |nos )?(?:${NO_ESCRIBA_USTED}) mas${COLA}`,
  `(?:no|ni|jamas) (?:me |nos )?(?:${NO_MANDEN})(?: por favor)?(?: (?:mas|nunca mas))?(?: por favor)? (?:${COSAS})${COLA}`,
  `(?:no|ni|jamas) (?:me |nos )?(?:${NO_MANDEN})(?: por favor)? (?:mas|nunca mas)${SIN_OBJETO}`,
  `(?:no|nunca|jamas) (?:mas )?(?:me |nos )?(?:quiero que me |quiero que )?(?:vuelv(?:an|as|a) a (?:${ESCRIBIR}|mandar(?:me|nos)?|enviar(?:me|nos)?)|sig(?:an|as|a) ${ESCRIBIENDO})${COLA}`,
  // «Dejen de escribir». No vale «no dejen de escribirme», «no quiero que dejen de…» ni «mi ex no deja de molestarme».
  `${SIN_NEGAR}(?:dej|par)(?:en|a|e|ame|enme|eme|ense)(?: ya)? de (?:${ESCRIBIR}${COLA}|(?:mandar|enviar)(?:me|nos)?(?: ${COSAS_O_NADA}))`,
  `${SIN_NEGAR}(?:corten|cortenla|cortala|corta|paren|para|paren la mano|para la mano|basta)(?: ya)? (?:con|de) (?:(?:los |tantos |sus )?mensajes|${ESCRIBIR})${COLA}`,
  `abst(?:enerse|enganse|engase|enete) de (?:volver a )?${ESCRIBIR}${COLA}`,
  "dej(?:ame|enme|eme) (?:en paz|tranquil[oa])",
  `(?:me )?(?:pued(?:en|es|e)|podes|podr(?:ian|ias|ia))(?: por favor)? (?:dejar de ${ESCRIBIR}|no ${ESCRIBIR} mas)${COLA}`,
  `no (?:quiero|quisiera|deseo|queremos|autorizo|permito|acepto)(?: mas)? que (?:me |nos )?(?:${NO_ESCRIBAN}|(?:${NO_MANDEN})(?: mas)? (?:${COSAS}))${COLA}`,
];
/** Con «más», «nada»…: la misma idea por otro lado. Valen solo si son todo el mensaje. */
const DEBILES = [
  `(?:no|ni|jamas) (?:me |nos )?(?:${NO_LLAMEN})(?: por favor)? (?:mas|nunca mas)(?: a (?:este|mi) (?:numero|celular|telefono))?`,
  `no quiero que me (?:${NO_LLAMEN})(?: mas)?`,
  `no (?:quiero |deseo |acepto )?(?:recibir )?(?:mas |ningun[oa]? )*(?:${COSAS})(?: mas)?(?: (?:de|con) ustedes)?`,
  "no quiero saber (?:mas )?nada(?: mas)?(?: (?:de|con) ustedes)?",
  "basta(?: ya)?(?: (?:con|de)(?: los| tantos)? mensajes)?",
  // «Dar de baja», suelto, puede ser su prepaga: lo lee el bot con la charla entera.
  "(?:pido |quiero |solicito |denme |dame |den |darme |quiero darme |me doy |me quiero dar )?(?:la |mi |de )?baja(?: de (?:la|esta|su) (?:lista|base)| de este grupo| de (?:los|sus) mensajes)?",
  "(?:(?:quiero |pido |necesito )?que me )?(?:saquen|saques|saca|sacame|saquenme|borren|borrame|borrenme|borra|eliminen|eliminenme|eliminame|quiten|quitenme|quitame|desuscriban|desuscribirme|desuscribir)(?: (?:mi|este|el) (?:numero|contacto|telefono|celular)| mis datos(?: personales)?)?(?: de (?:la|esta|su|tu|sus) (?:lista|base|agenda|contactos|sistema))?",
  `si (?:me |nos )?(?:vuelven|vuelve|volves) a ${ESCRIBIR}`,
  "(?:me )?(?:pueden|podes|podrian|puede) (?:borrar|sacar|eliminar|dar de baja)(?:me)?(?: de (?:la|esta|su|tu) (?:lista|base|agenda)| mi numero)?",
  "(?:favor (?:de )?)?no (?:contactar|molestar|escribir|insistir)(?:me)?(?: mas)?",
  "no autorizo (?:el uso de )?mis datos",
  "stop|cancelar suscripcion",
];
const global = (partes: string[]) => new RegExp(`\\b(?:${partes.join("|")})(?= |$)`, "g");
const FIRME = global(FIRMES);
const DEBIL = global(DEBILES);

/** Pegado al pedido: un horario, un plazo, un tema o un formato. No es una baja. */
const CON_LIMITE = new RegExp(
  `\\b(?:no|ni) (?:me |nos )?(?:${NO_ESCRIBAN}|${NO_ESCRIBA_USTED}|${NO_LLAMEN}|${NO_MANDEN}|molestar)(?: por favor)?(?: mas)?(?: mensajes?| whatsapp| nada)?(?: por favor)? (?:hoy|ahora|manana|hasta|antes|despues|entre|durante|mientras|cuando|si|salvo|excepto|solo|tan|tarde|temprano|de(?! (?:ustedes|nuevo|donde|verdad|una vez por todas|parte|la (?:agencia|empresa)|este numero|ese numero))|(?:a|por) (?:la|las|los|ese|esa|esos|esta|estas|estos|el (?:dia|mediodia|momento|horario|feriado))|en|desde|por (?:hoy|ahora|un tiempo|unos dias|telefono|sms|mail|correo|privado|mensaje)|(?:los? )?(?:lunes|martes|miercoles|jueves|viernes|sabados?|domingos?|feriados?|findes?|fines de semana)|al|con|audios?|fotos?|videos?)(?= |$)`
);

/** Pide que le hablen de otra forma o en otro número, o avisa que se comunica después. */
const SIGUE_EL_CONTACTO =
  /\b(?:escrib(?:an|anme|ame|ime|anos)|respond(?:an|anme|ame|eme)|contest(?:en|enme|ame|eme)|llam(?:en|enme|ame|eme)|habl(?:en|enme|ame|eme)|mand(?:en|enme|ame|eme)|envi(?:en|enme|ame|eme)|pas(?:enme|ame|eme)|contact(?:en|enme|ame|eme)|avis(?:en|enme|ame|eme)|dig(?:an|anme|ame)|decime|expli(?:quen|quenme|came|queme)|atiend(?:an|anme|ame)|ayud(?:en|enme|ame|eme)|usen|manejense|prefiero|sord[oa])\b|\bmejor (?:por|un|con|mensaje|whatsapp|mail)\b|\b(?:mensaje|whatsapp|mail) mejor\b|\bsolo (?:por|mensajes?|whatsapp|mail)\b|\b(?:mandar(?:me)?|poner(?:me)?) (?:el|un|al) (?:bot|robot)\b|\b(?:respuestas?|mensajes?|cosas) automatic\w+\b|\b(?:les|te|le|los|lo|la) (?:aviso|escribo|llamo|hablo|contacto|confirmo|mando|paso|envio|llevo|respondo|contesto|busco)\b|\byo me (?:comunico|contacto)\b/;
const OTRO_NUMERO = /\b(?:nuevo|otro|viejo|anterior) (?:numero|celular|telefono)\b|\b(?:numero|celular|telefono) (?:nuevo|viejo|anterior)\b|\bcambie de (?:numero|celular|telefono)\b/;
/** Trae algo para atender: un caso, una compra en marcha, un trámite o un tercero que lo molesta. */
const TRAE_ALGO =
  /\b(?:necesit(?:o|aria|amos)|quier(?:o|e|emos)|quisiera|queria|busco|preciso|puedo|podr(?:ia|ian|ias)|pueden|ayuda(?:r|rme)?|consultar(?:les|te)?|cotizar?|cuanto (?:sale|cuesta|es|esta)|que (?:hago|tengo que hacer)|como (?:hago|lo arreglo)|se puede hacer|me (?:conviene|corresponde|decidi|quedo con|interesa\w*)|interesad[oa]s?|decidid[oa]|(?:lo|la|los|las) compro|sena|senar|transferencia|transferi|deposit\w+|voy (?:el|para|manana|a (?:pasar|ir|estar|firmar|llevar|comprar|avanzar|pagar))|paso (?:manana|el|a)|ya sali|en camino|ya (?:me anote|mande|envie|pague|complete|subi|cargue|firme(?! con otro))|(?:hablando|en contacto) con|ahora lo (?:miro|veo|leo)|me estaf\w+|(?:el|la|mi|tu|su|ese|esa) (?:asesor[a]?|abogad[oa]|vendedor[a]?)|indemnizacion|accidente|despid(?:o|ieron)|juicio (?:de|por|contra)|perimetral|restriccion|cobranzas?|banco|financiera|tarjeta|prestamo|deudas?|deudor(?:es)?|moros[oa]s?|veraz|nosis|cobrador(?:es)?|acreedor(?:es)?)\b/;
/** Cuenta lo que dijo otro, se arrepiente, o el que molesta es otro. */
const NO_ES_SUYO =
  /\b(?:la gente|los clientes|mis clientes|en mi campana|me (?:dice|dicen|dijo|dijeron|pone|puso|escribio|contesta)|no dije|les puse|me arrepenti|era para otr[oa]|me equivoque|sigo interesad[oa]|perdon lo de|todavia|nadie|(?:este|ese|un) (?:tipo|hombre|sujeto)|est[ae] mujer)\b|\b(?:ex|marido|esposo|esposa|pareja|novi[oa]|padre|madre|vecin[oa]|jefe|patron|denuncia para que)\b.*\b(?:me |nos )?(?:escriba|moleste|contacte|busque|llame|hable|joda|hinche)\b|\b(?:escriba|moleste|contacte|busque|llame|hable|joda|hinche)\b.*\b(?:ex|marido|esposo|esposa|pareja|novi[oa]|padre|madre|vecin[oa]|jefe|patron)\b|\b(?:que me|no me) \w+(?: mas)? (?:del|de los|de las|los de)\b/;
/** «Denme de baja el servicio», «de la obra social»: es otra baja, y en Coberturas es alguien que se quiere cambiar. */
const BAJA_DE_OTRA_COSA =
  /\bbaja\b.*\b(?:servicio|trabajo|medica|laboral|seguro|cuenta|linea|plan|tarjeta|obra social|prepaga|cobertura|sindicato|monotributo|internet|patente|auto|osde|galeno|swiss|omint|medife|medicus|sancor|avalian|pami|ioma|osecac)\b/;

/** «No necesito nada», «no quiero ningún plan»: negado, no es algo para atender. */
const NEGADO =
  /\b(?:no|ni|nunca|tampoco|jamas) (?:me |les |los |las |lo |la |le |te |se |nos )?(?:necesit\w+|quier\w+|quis\w+|querem\w+|busc\w+|preci[sz]\w+|ped\w*|pid\w+|solicit\w+|autoric\w+|interes\w+|teng\w+|tuv\w+|hice|contrat\w+|di|doy|puedo|estoy interesad\w+|voy a \w+)(?: (?:nada|ningun[oa]?|mas|otr[oa]s?|un|una|de|el|la|los|las|su|sus|mi|es[ae]|este|esta|en)){0,3}(?: \w+)?/g;
/** Bronca de siempre: de dónde salió el número, quiénes son, que ya avisó, que lo dejen en paz. */
const BRONCA =
  /\b(?:los|las|te|lo|la|les) (?:voy a )?(?:bloque|denunci|report|demand)\w*\b|\bquien(?:es)? (?:es|sos|son|habla)(?: ustedes| est[eo])?\b|\b(?:(?:quiero|quisiera|queria|necesito|exijo) saber |me (?:pueden|podrian) decir |se puede saber |diganme |digame )?(?:de donde|quien(?:es)?|como|por que|porque|con que)\b(?: \w+){0,5}? (?:numero|telefono|celular|contacto|datos|escriben|llaman|molestan|mandan|son|habla|autorizo|permiso)\b|\b(?:les|te|le|se los|se lo) (?:pido|pedi|ruego|dije|digo|exijo|agradezco|agradeceria|repito)(?: por favor)?\b|\b(?:cans|hart|podrid|molest|odi|detest)\w* (?:de )?que (?:me|nos) \w+\b|\b(?:quiero|necesito|pido) (?:que me dejen (?:en paz|tranquil[oa])|paz|silencio|tranquilidad|descansar)\b|\bque parte (?:de \w+ )?no entienden?\b|\b(?:quiero|necesito|quisiera|queria|preciso|pido|exijo)(?: por favor)?(?: que)?(?= BAJA)/g;
/** «¿Sí?», «¿se entiende?»: no espera respuesta. */
const SIN_RESPUESTA = /\b(?:ok|okey|si|no|entendido|(?:se |no |me )*(?:entiend\w+|entend\w+)|puede ser|esta claro|quedo claro|estamos|BAJA)\b/g;
const TAMPOCO = new RegExp(`\\b(?:no|ni) (?:me |nos )?(?:${NO_ESCRIBAN}|${NO_ESCRIBA_USTED}|${NO_LLAMEN}|${NO_MANDEN})\\b`, "g");

/** Una pregunta que no es de la bronca de siempre es algo para contestar. */
function preguntaAlgo(dicho: string): boolean {
  return dicho
    .split(/(?<=[?])|[.!\n]/)
    .filter((parte) => parte.includes("?"))
    .some((parte) => palabrasSinReconocer(normalizar(parte).replace(FIRME, " ").replace(DEBIL, " ").replace(BRONCA, " ").replace(SIN_RESPUESTA, " ")).length > 0);
}

/** Lo que queda del mensaje sin el pedido ni la bronca de siempre. «BAJA» marca dónde estaba: el «quiero» de «quiero que no me escriban más» no es de consulta. */
const loDemasDe = (t: string) => t.replace(FIRME, "BAJA").replace(DEBIL, "BAJA").replace(BRONCA, " ").replace(TAMPOCO, " ");

/**
 * ¿Trae algo para atender, sigue el contacto por otro lado o habla de otra persona o de otra baja? Lo usan también los
 * filtros de recepción, que cortan el contacto antes de que el mensaje llegue al bot: «sáquenme de la base de deudores»,
 * «dejen de mandar audios y escriban» o «quiero darme de baja de mi prepaga y entrar con ustedes» son consultas.
 */
export function traeOtraCosa(texto: string | null | undefined): boolean {
  const t = normalizar(loQueDijo(texto));
  if (CON_LIMITE.test(t) || OTRO_NUMERO.test(t) || NO_ES_SUYO.test(t) || BAJA_DE_OTRA_COSA.test(t)) return true;
  const loDemas = loDemasDe(t);
  return SIGUE_EL_CONTACTO.test(loDemas) || TRAE_ALGO.test(loDemas.replace(NEGADO, " "));
}

export function pideBaja(texto: string | null | undefined): boolean {
  const dicho = loQueDijo(texto);
  const t = normalizar(dicho);
  if (!t || t.length > 600 || traeOtraCosa(texto)) return false;
  if (t.replace(FIRME, "BAJA").includes("BAJA")) return !preguntaAlgo(dicho);
  const debil = t.replace(DEBIL, "BAJA");
  return debil.includes("BAJA") && palabrasSinReconocer(debil.replace(BRONCA, " ").replace(/\bno puedo\b/g, "nopuedo").replace(NEGADO, " ").replace(/BAJA|\bno me interesan?\b|\bno estoy interesad[oa]\b/g, " ")).length === 0;
}

/** Un «no», un «basta» o un «dejen» cerca de escribir, llamar o mandar; o que nos va a bloquear o denunciar. */
const PIDE_CORTAR =
  /\b(?:no|ni|nunca|jamas|dejen|dejense|deja|dejar|paren|corten|cortala|basta|abst\w+)\b(?: \w+){0,4} (?:escrib|molest|contact|insist|comuni|llam|mand|envi|jod|hinch|mensaj|romp)\w*|\bsacar(?:me)? de (?:la|esta|su|tu) (?:lista|base)\b|\b(?:los|las|te) (?:voy a )?(?:denunci|report|bloque)\w+|\b(?:basta|stop|baja|borr(?:en|ar|ame|enme|a)|saquen(?:me)?|sacame|eliminen|spam|esto es acoso|(?:me tienen|estoy) (?:hart|cansad|podrid)[oa])\b/;
/** No le interesa, no es la persona, ya lo resolvió, no sigue o se despide. */
const DICE_QUE_NO = new RegExp(
  [
    "^(?:no|nop|ya|paso|al final|cort\\w+|par[ae]n?)\\b",
    "\\bno (?:me |nos |le )?(?:interes\\w*|estoy interesad[oa]|quiero (?:nada|mas|seguir|saber)|necesito (?:nada|mas)|(?:voy a |quiero )?(?:seguir|avanzar|continuar)|soy (?:quien|yo|el|ella|es[ae]|la persona)|vive)\\b",
    "\\b(?:no|nunca) (?:los |les |te )?(?:consulte|pedi|solicite|complete|llene|deje|escribi|contacte)\\b",
    "\\b(?:decidi|decidimos|prefiero|preferimos|por (?:ahora|el momento)|gracias pero|ahora) no\\b|\\bno (?:muchas )?gracias\\b|\\b(?:desisto|dejalo|equivoc\\w+)\\b",
    "\\bya (?:lo |la |me |esta |fue |quedo )*(?:resolv|resuelt|solucion|arregl|compr|cobr|pag|consegu|contrat|firm|cerr|teng|tenem)\\w*",
  ].join("|")
);

/**
 * ¿Puede estar diciendo que no, que ya está o que no le escriban? Alcanza con la sospecha. «Ya tengo los papeles, quiero
 * empezar» trae algo para atender: no suena a rechazo.
 */
export function suenaARechazo(texto: string | null | undefined): boolean {
  const t = normalizar(loQueDijo(texto));
  if (PIDE_CORTAR.test(t)) return true;
  // «Ok, gracias»: no pregunta nada.
  const seDespide = /\bgracias\b/.test(t) && palabrasSinReconocer(t).length === 0;
  return (seDespide || DICE_QUE_NO.test(t)) && !TRAE_ALGO.test(t.replace(NEGADO, " "));
}
