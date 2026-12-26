/**
 * Descartes de «Hoy» (12/11, pedido de la responsable): quien contesta que ya
 * tiene abogado, que ya lo resolvió o que no le interesa no es trabajo
 * pendiente. No se mezcla con quienes sí hay que atender: se reconoce, se saca
 * de la vista y se cierra como perdido con un clic. No se borra nada.
 *
 * Solo frases claras. Ante la duda, NO es descarte (queda en atención humana).
 * Pura: se prueba sola.
 */

import { pareceContestador } from "@/lib/agentes/automaticos";
import { sinContenido } from "@/lib/ai-agent/espera";
import { pideBaja, soloAcompanaLaBaja } from "@/lib/hoy/baja";
import { loQueDijo, normalizar, palabrasSinReconocer } from "@/lib/hoy/dicho";

export interface Descarte {
  clave: "ya_tiene_profesional" | "ya_resuelto" | "no_interesa" | "numero_equivocado" | "no_escribir";
  etiqueta: string;
}

const REGLAS: { clave: Descarte["clave"]; etiqueta: string; patron: RegExp }[] = [
  // La baja se decide en `baja.ts`.
  { clave: "numero_equivocado", etiqueta: "Número equivocado", patron: /\b(?:(?:es |son )?(?:el )?numero (?:es )?equivocado|(?:creo que )?(?:se|te) equivoc(?:o|aste|aron|as|a) (?:de|el) (?:numero|persona|telefono)|(?:se|te) equivoc(?:o|aste|aron)|equivocad[oa]|no soy (?:esa persona|la persona que (?:busca|buscan|buscas)|yo|el|ella))\b/ },
  {
    clave: "ya_tiene_profesional",
    etiqueta: "Ya tiene quien lo atienda",
    // «Tengo una agencia de viajes» es alguien que se presenta: salvo el abogado, piden el «ya».
    patron: /\b(?:ya (?:tengo|tenemos|estoy con|contrate|consegui)|contrate) (?:a )?(?:un |una |mi |otro |otra )?(?:abogad[oa]s?|estudio|asesor[a]?|gestor[a]?|agencia|concesionari[ao]|prepaga|obra social|cobertura|alguien|quien)\b|\b(?:tengo|tenemos|estoy con) (?:un |una |mi |otro |otra )?(?:abogad[oa]s?|prepaga|obra social|cobertura)\b/,
  },
  { clave: "ya_resuelto", etiqueta: "Ya lo resolvió", patron: /\b(?:ya (?:esta|fue|quedo|se) (?:todo )?(?:resuelto|solucionado|soluciono|cerrado|arreglado|arreglo|resolvio)|ya (?:lo |la )?(?:resolvi|resolvimos|solucione|solucionamos|cerre|arregle|arreglamos)|ya (?:lo |la )cobre|caso (?:ya )?(?:esta )?(?:resuelto|cerrado)|ya cobre|ya me pagaron|ya (?:lo |me )?compre)\b/ },
  { clave: "no_interesa", etiqueta: "No le interesa", patron: /\bno me interesan?(?: (?:hacer )?nada)?\b|\bno estoy interesad[oa]\b|\bno (?:muchas )?gracias\b|^no$|^(?:ya )?no quiero(?: (?:mas )?nada)?(?: (?:muchas )?gracias)?$|\bpor (?:ahora|el momento) no\b(?! me\b)|\b(?:ahora|gracias pero) no\b(?! me\b)/ },
];

/**
 * 25/12: la frase de cierre tiene que ser el mensaje entero. «Ya compré el auto y me salió fallado» o «tengo obra social
 * y me niegan la cirugía» traen un «ya compré» o un «tengo obra social», pero son consultas: antes se cerraban solas como
 * perdidas. Se saca lo que se reconoce y, si queda una sola palabra que no, lo ve una persona.
 */
const FRASES_DE_CIERRE = new RegExp(REGLAS.map((r) => r.patron.source).join("|"), "g");
/** Lo que puede acompañar a un cierre sin cambiarlo: «ya compré uno en otra agencia», «tengo obra social OSDE». */
const ACOMPANA =
  /\b(?:en|con|de|por) otr[oa] (?:lado|lugar|parte|agencia|estudio|concesionaria|abogad[oa]|asesor[a]?|empresa|persona|colega)\b|\b(?:uno|una|otr[oa]|todo|de confianza|de la familia|particular|por mi cuenta)\b|\bhace (?:poco|mucho|rato|tiempo|anos?|meses|dias|(?:un|una|dos|tres|varios|unos|\d+) (?:anos?|mes(?:es)?|dias?|semanas?))\b|\b(?:que )?(?:me|nos) (?:lleva|atiende|asesora|representa|ayuda)(?: (?:el|la|con el|con la) (?:caso|tema|causa|juicio|asunto))?\b|\bque maneja (?:las |mis |nuestras )?redes\b|\b(?:el|mi|ese|este|todo el) (?:problema|tema|caso|asunto|inconveniente|reclamo)\b|\b(?:osde|galeno|swiss medical|omint|medife|medicus|sancor(?: salud)?|avalian|pami|ioma|osecac|osprera|union personal|premedic)\b|\bhacer nada\b/g;

/** «Ya compré el auto». «Ya se arregló el auto» puede ser la novedad de un choque. */
const EL_AUTO = /\b(?:el |un |mi |otro |una |la )?(?:auto|coche|vehiculo|camioneta|moto|cero|0 ?km)\b/g;

/**
 * «Por ahora no» suelto no es un «no me interesa» (26/12): contesta «¿ya tenés abogado?» o es un «después», y cerrarlo perdía
 * a quien justo buscaba uno.
 */
const POR_AHORA_NO =
  /^(?:(?:hola|holis|buen(?:as?|os)?(?: (?:dias?|tardes?|noches?))?|ok|bueno|dale|no|nop) )*(?:(?:por )?ahora no|(?:ahora|por el momento) no(?: (?:muchas )?gracias)?)$/;

/** «No tengo abogado» es lo contrario de «ya tengo abogado» (26/12). «No, tengo abogado» sí cierra: se mira cada parte. */
const NO_TIENE =
  /\b(?:no|nunca|ni|tampoco|sin) (?:tengo|tenemos|estoy con|contrate|consegui) (?:a )?(?:un |una |ningun |ninguna |mi |otro |otra )?(?:abogad|estudio|asesor|gestor|agencia|concesionari|prepaga|obra social|cobertura|alguien|quien|nadie)\w*|\bno (?:es|esta|soy) (?:un |el )?(?:numero )?equivocad\w*|\bno (?:me|se|te) equivo\w*/;

/** «Ya tengo abogado, no me llames»: además de cerrar, pide que no le escriban. «Tengo abogado pero no me llama» cuenta otra cosa. */
const QUE_NO_LE_ESCRIBAN = /\b(?:no|ni) (?:me |nos )?(?:llam(?:en|es?)|contact(?:en|es?)|escrib(?:an|as?)|mand(?:en|es?)|molest(?:en|es?)|insist(?:an|as?)|busqu(?:en|es?))\b/g;
const pideQueNoLeEscriban = (t: string) => t.search(QUE_NO_LE_ESCRIBAN) >= 0;

const enPartes = (dicho: string) => dicho.split(/[.,;:!\n]+| y /i);

function soloCierra(dicho: string, clave: Descarte["clave"]): boolean {
  return enPartes(dicho).every((parte) => {
    const t = normalizar(parte);
    const sinCierre = t.replace(FRASES_DE_CIERRE, " ");
    // El acompañamiento vale pegado al cierre. A «no soy yo» y a «no me interesa» no se les suma nada: «no me interesa el
    // usado» dice qué sí le interesa.
    const admite = sinCierre !== t && (clave === "ya_resuelto" || clave === "ya_tiene_profesional");
    return palabrasSinReconocer((admite ? sinCierre.replace(ACOMPANA, " ").replace(/\bcompre\b/.test(t) ? EL_AUTO : /$^/, " ") : sinCierre).replace(QUE_NO_LE_ESCRIBAN, " ")).length === 0;
  });
}

const AHORA_NO = /\b(?:por )?(?:ahora|el momento) no\b(?! me\b)/;
/** «Ahora no», «sí, por ahora no», «por ahora no, señora»: todo el mensaje es un «después». Con un «gracias» es un no amable. */
export function diceAhoraNo(texto: string | null | undefined): boolean {
  const t = normalizar(loQueDijo(texto));
  return POR_AHORA_NO.test(t) || (AHORA_NO.test(t) && !/\bgracias\b/.test(t) && palabrasSinReconocer(t.replace(AHORA_NO, " ")).length === 0);
}

const BAJA: Descarte = { clave: "no_escribir", etiqueta: "Pidió que no le escriban" };

/**
 * «Ya tengo abogado, dejen de escribirme», «no tengo obra social, no me escriban más»: se saca lo que explica por qué y, si
 * lo que queda es un pedido de baja entero, es una baja. La explicación no la tapa.
 */
const LO_QUE_EXPLICA = new RegExp(`${FRASES_DE_CIERRE.source}|${NO_TIENE.source}`, "g");
function explicaYPideBaja(dicho: string, t: string): boolean {
  const resto = t.replace(LO_QUE_EXPLICA, " ").replace(/\s+/g, " ").trim();
  if (resto !== t && (pideBaja(resto) || (pideQueNoLeEscriban(resto) && soloAcompanaLaBaja(resto.replace(QUE_NO_LE_ESCRIBAN, " "))))) return true;
  const partes = enPartes(dicho);
  const sinLoQueNoTiene = partes.filter((parte) => !NO_TIENE.test(normalizar(parte)));
  return sinLoQueNoTiene.length < partes.length && pideBaja(sinLoQueNoTiene.join(", "));
}

/** Motivo de descarte del último mensaje de la persona, o null si no es un descarte claro. */
export function descarteDe(texto: string | null | undefined): Descarte | null {
  if (pideBaja(texto)) return { ...BAJA };
  const dicho = loQueDijo(texto);
  const t = normalizar(dicho);
  if (t.length <= 160 && explicaYPideBaja(dicho, t)) return { ...BAJA };
  // Una pregunta o un «pero» indican que la charla sigue: no es descarte.
  if (!t || t.length > 160 || dicho.includes("?") || /\b(?:(?<!agradezco )pero(?! no\b| gracias)|aunque|cuanto|como seria|quisiera|me interesa saber)\b/.test(t)) return null;
  if (diceAhoraNo(texto) || enPartes(dicho).some((parte) => NO_TIENE.test(normalizar(parte)))) return null;
  const r = REGLAS.find((regla) => regla.patron.test(t));
  if (!r || !soloCierra(dicho, r.clave)) return null;
  return pideQueNoLeEscriban(t) ? { ...BAJA } : { clave: r.clave, etiqueta: r.etiqueta };
}

/**
 * Cierre claro de la charla (11/12, pedido del dueño). Pura.
 *
 * Un descarte puede ser claro («ya lo resolví», «no me interesa», «no gracias», «ya tengo abogado», «no me
 * escriban más») o dudoso: un «no» suelto puede contestar «¿tenés abogado?» y ser justo un interesado. Solo el
 * cierre claro saca a la persona de la cola humana aunque nadie le haya contestado; el dudoso sigue la regla B1
 * (ver `sin-respuesta.ts`).
 * - «baja»: pidió que no le escriban. Además del cierre, se registra la detención `no_contacto` (el mecanismo de
 *   baja que ya existe: `registrarDetencion`), que frena todo envío automático y manual.
 * - «cierre»: no le interesa o ya lo resolvió. Se cierra como no interesado con el motivo de atención que ya usa
 *   Estadísticas (`estadisticas-personas-reglas.ts`, grupo «No interesados»).
 */
export interface CierreClaro {
  tipo: "baja" | "cierre";
  descarte: Descarte;
  /** Motivo de atención del grupo «No interesados». */
  motivoAtencion: "no_quiere_mensajes" | "caso_resuelto" | "abogado_existente" | "desinteres" | "numero_equivocado";
  /** Detención a registrar (solo la baja). */
  detencion: "no_contacto" | null;
}

const MOTIVO_DE_CLAVE: Record<Descarte["clave"], CierreClaro["motivoAtencion"]> = {
  no_escribir: "no_quiere_mensajes",
  ya_resuelto: "caso_resuelto",
  ya_tiene_profesional: "abogado_existente",
  no_interesa: "desinteres",
  numero_equivocado: "numero_equivocado",
};

/** Respuestas de una palabra que no alcanzan para cerrar: pueden contestar otra pregunta del bot. */
const DUDOSOS = new Set(["no", "no quiero", "ya no quiero"]);
/** «Sí, tengo obra social» es lo que contesta quien se quiere cambiar (25/12): se muestra como descarte posible, no se cierra solo. */
const TIENE_COBERTURA = /\b(?:prepaga|obra social|cobertura)\b/;

export function cierreClaroDe(texto: string | null | undefined): CierreClaro | null {
  const d = descarteDe(texto);
  if (!d) return null;
  const baja = d.clave === "no_escribir";
  const t = normalizar(loQueDijo(texto));
  if (DUDOSOS.has(t) || (d.clave === "ya_tiene_profesional" && TIENE_COBERTURA.test(t))) return null;
  return { tipo: baja ? "baja" : "cierre", descarte: d, motivoAtencion: MOTIVO_DE_CLAVE[d.clave], detencion: baja ? "no_contacto" : null };
}

/** «Gracias», «ok», «saludos»: acompaña a lo que dijo antes. */
const soloAcompana = (dicho: string) => palabrasSinReconocer(normalizar(dicho)).length === 0;

/**
 * Lo último que dijo, cuando escribe en varios mensajes seguidos (de más viejo a más nuevo): el último que dice algo, con
 * las cortesías que le siguen. «No me interesa» + «gracias» es un cierre; antes se leía solo el «gracias». Pura.
 */
export function ultimoDicho(tanda: (string | null | undefined)[]): string | null {
  const dichos = tanda.map((t) => loQueDijo(t)).filter(Boolean);
  if (!dichos.length) return null;
  let i = dichos.length - 1;
  if (!cierreClaroDe(dichos[i])) while (i > 0 && soloAcompana(dichos[i])) i--;
  return dichos.slice(i).join("\n");
}

/**
 * El cierre de una tanda de mensajes seguidos. Todos tienen que decir lo mismo o acompañar («no me escriban más» + «gracias»):
 * si antes o después contó otra cosa, no se cierra ni se detiene por una regla fija y lo lee el bot. Pura.
 * 26/12: el saludo automático del negocio de esa persona no le quita a una baja lo que tiene de claro.
 */
export function cierreDeTanda(tanda: (string | null | undefined)[]): CierreClaro | null {
  const dichos = tanda.map((t) => loQueDijo(t)).filter(Boolean);
  // «[Foto]» suelto es un rótulo del sistema: no le quita a una baja lo que tiene de claro.
  const escritos = dichos.filter((t) => !/^\[[^\]]{1,40}\]$/.test(t));
  const baja = escritos.find((t) => cierreClaroDe(t)?.tipo === "baja");
  if (baja && escritos.every((t) => cierreClaroDe(t) || soloAcompanaLaBaja(t) || pareceContestador(t))) return cierreClaroDe(baja);
  const cierres = dichos.map((t) => cierreClaroDe(t));
  return dichos.every((t, i) => cierres[i] || soloAcompana(t)) ? cierres.reverse().find((c) => c?.tipo === "cierre") ?? null : null;
}

/** El bot no marca «Interesado» si lo último que escribió la persona es un cierre claro o una baja. */
export function interesBloqueadoPorCierre(ultimoEntrante: string | null | undefined): boolean {
  return cierreClaroDe(ultimoEntrante) !== null;
}

export interface MensajeParaCierre {
  direction: string;
  body?: string | null;
  created_at: string;
  message_type?: string | null;
}

/** Último mensaje de la persona (entrante) del chat, aunque después haya escrito el bot o el equipo. Un sticker no cuenta (25/12). Pura. */
export function ultimoMensajeDeLaPersona<T extends MensajeParaCierre>(mensajes: T[]): T | null {
  let ultimo: T | null = null;
  for (const m of mensajes) {
    if (m.direction !== "entrante" || sinContenido(m)) continue;
    if (!ultimo || Date.parse(m.created_at) > Date.parse(ultimo.created_at)) ultimo = m;
  }
  return ultimo;
}

/**
 * 11/12 (decisión del coordinador, queja del dueño: «hay algunos que ya resolvieron y aparecen como interesados»).
 * El cierre o la baja se miran en el ÚLTIMO MENSAJE DE LA PERSONA. Un mensaje posterior del bot (o del equipo) no
 * reabre la charla: solo la reabre un mensaje nuevo de la persona que no sea un cierre. Pura.
 */
export function cierreDelUltimoMensajeDeLaPersona(mensajes: MensajeParaCierre[]): { cierre: CierreClaro; desde: string } | null {
  const m = ultimoMensajeDeLaPersona(mensajes);
  const cierre = m ? cierreClaroDe(m.body) : null;
  return m && cierre ? { cierre, desde: m.created_at } : null;
}
