/**
 * Lo que dijo la persona, listo para comparar (25/12): sin la marca de un audio pasado a texto ni el rótulo de una foto,
 * sin tildes ni signos, y con los errores de tipeo más comunes corregidos. Puras.
 */
import { MARCA_AUDIO_AGENTE } from "@/lib/audios/reglas";

/** «(Mensaje de voz, pasado a texto) …» y «[Foto] …» los agrega el sistema: no son parte de lo que dijo. */
export function loQueDijo(texto: string | null | undefined): string {
  const t = (texto ?? "").trim();
  if (t.startsWith(MARCA_AUDIO_AGENTE)) return t.slice(MARCA_AUDIO_AGENTE.length).trim();
  return t.replace(/^\[[^\]]{1,40}\]\s+(?=\S)/, "");
}

const TIPEO: [RegExp, string][] = [
  [/(\p{L})\1{2,}/gu, "$1"], // «nooo», «masss»
  [/\s*\+\s*/g, " mas "],
  [/\bnome\b/g, "no me"],
  [/\bno m\b/g, "no me"],
  [/\b(?:q|k|ke|qe)\b/g, "que"],
  [/\bxq\b/g, "porque"],
  [/\bkier/g, "quier"],
  [/\bmass?\b/g, "mas"],
  [/\b(?:escriv|esciv|escib|ecriv|ecrib|eskrib|eskriv|escirb|esrib|esriv|excrib|excriv)(?=[aeio])/g, "escrib"],
  [/\b(?:porfa(?:s|vor)?|porfis?|xfa(?:vor|s)?|x favor|pls)\b/g, "por favor"],
  [/\bgra(?:s|c|z)ias?\b|\bgrax\b/g, "gracias"],
  [/\binter[ei]?[sz](?=a)/g, "interes"],
  [/\bno m? ?inter/g, "no me inter"],
  [/\b(?:wh?ats?s?app?s?|wasaps?|whasaps?|guasaps?|wsp|wpp|wapp|wp)\b/g, "whatsapp"],
  [/\b(?:msjs?|msgs?|mjs?|mensajitos?|mensages?)\b/g, "mensajes"],
  [/\bnum\b/g, "numero"],
];

export function normalizar(texto: string): string {
  let t = texto.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  t = t.replace(/[^\p{L}\p{N}+]+/gu, " ");
  for (const [de, a] of TIPEO) t = t.replace(de, a);
  return t.replace(/\s+/g, " ").trim();
}

/** Palabras que no dicen nada por sí solas. */
const SIN_PESO = new Set("el la los las lo un una uno unos unas de del en a al y e o u que con por para mi mis me te se le les nos ya es esta este eso esto ese esa su sus mas si sisi aca aqui ahi hoy ayer pero ustedes usted uds vos yo tu che eh ah jaja jajaja emm mira mire miren bueno pues entonces igual realmente sinceramente la verdad".split(" "));

/** Saludos, agradecimientos y disculpas. */
export const CORTESIA =
  /\bno (?:muchas )?gracias\b|\b(?:hola|holis|buen[oa]?s?(?: (?:dias?|tardes?|noches?))?|feliz|navidad|muchas|muchisimas|muy|mil|gracias|igualmente|saludos?|disculp[ae]n?|perdon|por favor|amables?|ok|okey|oka|dale|listo|perfecto|genial|barbaro|joya|estimad[oa]s?|senor(?:a|es|ita)?|chicos|amig[oa]s?|suerte|exitos|abrazo|bendiciones|chau|adios|cordiales|conformes?|content[oa]s?|tranquil[oa]s?)\b|\b(?:estoy|estamos) (?:muy |re )?(?:bien|conformes?|content[oa]s?|tranquil[oa]s?)\b|\b(?:gracias )?a dios\b|\bpor (?:escribir(?:me|nos)?|avisar(?:me)?|contactar(?:me|te|se|nos)?|comunicar(?:te|se)|preguntar|responder|contestar|todo|ahora|el momento|suerte|(?:el|tu|su) (?:mensaje|contacto|tiempo|interes|atencion|ayuda))\b|\bque tenga[ns]?(?: un)? (?:buen|lindo|excelente) (?:dia|fin de semana|ano)\b|\b(?:te|les|se los|se lo) agradezco(?: pero)?\b|\bde todas formas\b|\bde todos modos\b/g;

/** «No necesito nada», «no hace falta que me llamen»: acompaña, no agrega nada. */
export const NO_NECESITA =
  /\b(?:ya )?no (?:necesito|necesitamos|preciso|busco|estoy buscando|estoy necesitando|ando buscando|quiero|me hace falta|hace falta|hacia falta|es necesario|tengo interes)(?: (?:nada|mas|otr[oa]s?|por ahora|por el momento|que me (?:llamen|escriban|contacten|ayuden)|ningun[oa]?|un|una|ayuda|asesoramiento|asesoria|asesor[a]?|abogad[oa]s?|agencia|cobertura|servicios?|plan|auto))*(?= |$)/g;

/** Las palabras que quedan después de sacar lo que se reconoce. Si no queda ninguna, se entendió el mensaje entero. */
export function palabrasSinReconocer(resto: string): string[] {
  return resto.replace(NO_NECESITA, " ").replace(CORTESIA, " ").replace(/^\s*no\b/, " ").split(" ").filter((p) => p && !SIN_PESO.has(p));
}
