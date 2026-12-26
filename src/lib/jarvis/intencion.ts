/**
 * Qué pide el dueño, en español rioplatense (25/12, plan páginas 5 y 19). Puro: sin red y sin modelo.
 *
 * Separa tres cosas que antes se mezclaban: la intención («reanudá los envíos»), la negación («no enviar mensajes»)
 * y el permiso («solo borrador»). Entiende voseo, pedidos con forma de pregunta («¿podés pausar…?») y correcciones
 * («lanzá, digo, pausá»). Ante la duda el pedido queda en solo lectura. Es una señal para FRENAR: ninguna
 * clasificación alcanza para ejecutar, lo que cambia algo sigue necesitando el Sí en su tarjeta.
 */

import { NOMBRE_DE_TEMA, temasDeTexto, type Tema } from "@/lib/jarvis/temas";

/** enviar: sale algo hacia personas. publicar: redes. codigo: programar. cambiar: el resto del panel. preparar: textos, borradores y propuestas. leer: mirar. */
export type ClaseVerbo = "enviar" | "publicar" | "codigo" | "cambiar" | "preparar" | "leer";
type Forma = "imperativo" | "suelto" | "infinitivo" | "presente" | "subjuntivo";

export interface VerboLeido {
  verbo: string;
  clase: ClaseVerbo;
  /** El tramo del pedido donde aparece, con su objeto. */
  tramo: string;
  /** Los temas que alcanza el verbo: su objeto, sin lo que se pidió en el mismo tramo con otro verbo. */
  temas?: Tema[];
  /** Con el pronombre pegado («lanzala»): habla de lo que venía nombrando. */
  conPronombre?: boolean;
}

export interface Intencion {
  tipo: "lectura" | "borrador" | "accion";
  acciones: VerboLeido[];
  /** Lo que pidió expresamente que NO se haga. */
  prohibidas: VerboLeido[];
  soloBorrador: boolean;
  /** El pedido es claramente una consulta (pregunta o verbo de mirar) o dice «solo lectura». */
  lecturaClara: boolean;
  /** No se entendió si pide un cambio: se trata como lectura. */
  ambigua: boolean;
}

/** Raíces por clase: «raíz» o «raíz>raíz del subjuntivo» («public>publiqu»). */
const AR: Record<ClaseVerbo, string> = {
  enviar: "envi mand reenvi lanz>lanc dispar reanud retom reactiv",
  publicar: "public>publiqu",
  codigo: "program despleg>desplegu",
  cambiar:
    "cambi modific>modifiqu edit configur ajust actualiz>actualic paus apag>apagu activ desactiv habilit deshabilit archiv asign deriv fren cancel sac>saqu quit conect desconect borr elimin agreg>agregu sum import carg>cargu guard reprogram aprob>aprueb confirm marc>marqu tom solt>suelt baj aument par arregl termin cerr>cierr complet duplic>dupliqu renombr orden vincul us aplic>apliqu toc>toqu ejecut agend anot ocup descart limpi junt separ pas anul revoc encarg>encargu contact pag>pagu compr contrat gast dej",
  preparar: "prepar arm redact gener cre",
  leer: "mostr>muestr cont>cuent explic>expliqu analiz>analic compar busc>busqu fij mir revis list record>recuerd calcul verific>verifiqu control averigu investig>investigu consult not observ evalu chequ>cheque llev pregunt",
};
const ER: Partial<Record<ClaseVerbo, string>> = {
  enviar: "respond",
  cambiar: "prend encend>enciend pon>pong mov>muev deten>deteng devolv>devuelv volv>vuelv hac>hag resolv>resuelv vend",
  preparar: "propon>propong",
  leer: "le ve",
};
const IR: Partial<Record<ClaseVerbo, string>> = { cambiar: "correg>corrij sub a\u00f1ad inclu>incluy", preparar: "escrib", leer: "resum dec>dig abr" };

const sinTilde = (t: string) => t.normalize("NFD").replace(/[\u0300-\u0302\u0308]/g, "").normalize("NFC");
const base = (t: string) => (/ñ/.test(t) ? t.split("ñ").map(sinTilde).join("ñ") : sinTilde(t));

const FORMAS = new Map<string, { verbo: string; clase: ClaseVerbo; forma: Forma }>();
const SUELTAS = new Map<string, { verbo: string; clase: ClaseVerbo }>();
// Palabras que sin tilde son otra cosa: «para», «marca», «orden», «cuenta», «gasto»…
const NO_SUELTAS = new Set(["para", "marca", "baja", "ve", "le", "nota", "a", "pasa", "usa"]);
function sumar(lista: string | undefined, clase: ClaseVerbo, inf: string, vocal: string, subj: string) {
  for (const par of (lista ?? "").split(" ").filter(Boolean)) {
    const [r, s = r] = par.split(">");
    const verbo = r + inf;
    const poner = (palabra: string, forma: Forma) => {
      if (!FORMAS.has(palabra)) FORMAS.set(palabra, { verbo, clase, forma });
    };
    const tilde = { a: "á", e: "é", i: "í" }[vocal]!;
    const tildeS = { a: "á", e: "é" }[subj]!;
    poner(r + tilde, "imperativo");
    poner(verbo, "infinitivo");
    poner(r + tilde + "s", "presente");
    // «publicás» y «no publiqués»; también «no envíes», «no envie», «no publiquemos».
    for (const raiz of new Set([r, s, ...(r.endsWith("vi") ? [r.replace(/i$/, "í")] : [])])) for (const fin of ["s", "", "n", "mos"]) if (raiz !== r || s === r || raiz.endsWith("í")) poner(raiz + subj + fin, "subjuntivo");
    poner(s + tildeS + "s", "subjuntivo");
    const suelta = r + vocal;
    if (!NO_SUELTAS.has(suelta) && !SUELTAS.has(suelta)) SUELTAS.set(suelta, { verbo, clase });
  }
}
for (const c of Object.keys(AR) as ClaseVerbo[]) sumar(AR[c], c, "ar", "a", "e");
for (const c of Object.keys(ER) as ClaseVerbo[]) sumar(ER[c], c, "er", "e", "a");
for (const c of Object.keys(IR) as ClaseVerbo[]) sumar(IR[c], c, "ir", "i", "a");
// «Hoy se envía»: igual que un sustantivo o una tercera persona, no es una orden.
for (const x of ["envía", "este", "pase", "use", "nota", "gaste", "orden", "cuente"]) FORMAS.delete(x);

const CLITICOS = /(?:me|te|se|nos)?(?:lo|la|los|las|le|les)?$/;

function leerPalabra(palabra: string, inicial: boolean, siguiente: string | undefined): { verbo: string; clase: ClaseVerbo; forma: Forma; clitico: string } | null {
  const directa = FORMAS.get(palabra) ?? (palabra.endsWith("s") ? [...["á", "é", "í"]].map((v) => FORMAS.get(palabra.replace(/[aei](?=s$)/, v))).find((x) => x?.forma === "presente" && inicial) : undefined);
  if (directa) return { ...directa, clitico: "" };
  const clitico = palabra.match(CLITICOS)?.[0] ?? "";
  if (clitico) {
    const raiz = base(palabra.slice(0, -clitico.length));
    const inf = FORMAS.get(raiz);
    if (inf?.forma === "infinitivo") return { ...inf, clitico };
    const imp = SUELTAS.get(raiz) ?? (NO_SUELTAS.has(raiz) && raiz.length > 2 ? { verbo: `${raiz}r`, clase: "cambiar" as const } : undefined);
    // «bajala», «ponele», «hacelo»: con el pronombre pegado es una orden.
    if (imp && (clitico.length > 2 || /^(me|lo|la|le|se|te)$/.test(clitico))) return { ...imp, forma: "imperativo", clitico };
  }
  const suelta = SUELTAS.get(base(palabra));
  // Sin tilde («pausa la campaña») vale como orden solo al empezar y con un objeto detrás.
  if (suelta && inicial && siguiente && /^(el|la|los|las|un|una|unos|unas|este|esta|estos|estas|ese|esa|esos|esas|mi|mis|todo|toda|todos|todas|a|al|lo|que|cual|cuales|cuanto|cuantos|quien|como|en|\d+)$/.test(base(siguiente))) return { ...suelta, forma: "suelto", clitico: "" };
  return null;
}

const NEGADORES = new Set(["no", "nunca", "jamás", "jamas", "tampoco", "ni", "sin", "evitá", "evita", "evitar", "prohibido", "prohibida"]);
/** «¿Podés…?», «quiero…», «hay que…»: el infinitivo que sigue es un pedido. */
const PIDE_ANTES = /(?:^|\s)(pod[eé]s|podr[ií]as|quiero|querr[ií]a|quisiera|queremos|necesito|necesitamos|hay que|ten[eé]s que|deb[eé]s|vamos a|me gustar[ií]a|te pido|(?<!que )(?:hace )?falta|and[aá] a|empez[aá] a|dale|volv[eé] a|ayudame a|anim[aá]s a)(?:\s+(?:que|me|te|se|lo|la|los|las|le|les|vos|ya|hoy|ahora|también|tambien|por|favor)){0,3}\s*$/;
const PIDE_QUE = /(?:^|\s)(quiero|querr[ií]a|quisiera|queremos|necesito|necesitamos|me gustar[ií]a|te pido|hace falta|prefiero) que(?:\s+(?:me|te|se|lo|la|los|las|le|les|vos|ya|hoy|ahora)){0,3}\s*$/;
const PALABRA_DE_PREGUNTA = /^(qué|que|cuánto|cuanto|cuántos|cuantos|cuánta|cuanta|cuántas|cuantas|cuál|cual|cuáles|cuales|cómo|como|dónde|donde|cuándo|cuando|quién|quien|quiénes|quienes|por qué|por que|hay|hubo|tengo|tenemos|tenés|está|están|sigue|siguen)(?![\p{L}])/u;
const CORTESIA = /^(?:(?:por favor|porfa|jarvis|che|dale|bueno|ahora sí|ahora si|ahora|después|despues|luego|entonces|también|tambien|y|e|o|ok|listo|perfecto|sí|si|hoy|mañana|igual|eso sí)\s+)+/u;
const CORRIGE = /^(?:no,?\s+)?(digo|perdón|perdon|mejor dicho|quise decir|me equivoqué|me equivoque|corrijo)(?![\p{L}])/u;
const ANULA = /^(mejor no|no,? mejor no|olvidate|olvidalo|olvidala|dejalo así|dejalo asi|dejala así|dejala asi|no hagas nada|no,? pará|pará|dejá|cancelá eso|nada,? dejá)(?=$|\s*$|\s+(?:de eso|eso|nomás|nomas|todo))/u;
const SOLO_BORRADOR = /(?<!\p{L})(?:(?:s[oó]lo|solamente|[uú]nicamente|nada m[aá]s que)\s+(?:(?:un|una|el|la|en|como|dejame|dejá|deja|quiero|preparame|armame)\s+){0,3}(?:borrador(?:es)?|propuestas?)|dejal[oae]s?\s+(?:en|como)\s+borrador|en borrador,? (?:nada m[aá]s|solamente)|borrador,? (?:nada m[aá]s|solamente))(?!\p{L})/iu;
const SOLO_LECTURA = /(?<!\p{L})(?:s[oó]lo|solamente|[uú]nicamente)\s+(?:quiero\s+)?(?:mir[aáe]\p{L}*|le[eéí]\p{L}*|lectura|dec[ií]me\p{L}*|cont[aá]me\p{L}*|consult\p{L}*|saber|informaci[oó]n|explic\p{L}*|una consulta|una pregunta)/iu;
const SEPARADOR = /[.;:!?¿¡\n,()«»"…]+|\s+(?:pero|sino|aunque|salvo)\s+|\s+(?=(?:s[oó]lo|solamente)\s)/u;

/** «No puedo guardar», «no me deja enviar»: cuenta un problema, no prohíbe. */
const NO_PUEDE = /(?:^|\s)(puedo|puede|pueden|podemos|pude|pudo|pudimos|deja|dejan|dejó|logro|logré|sé|sabe|alcanza|llega|terminó de|termina de)(?:\s+(?:me|te|se|lo|la|los|las|le|les|a))*\s*$/u;

/** Imperativo de voseo que no está en la lista («tuneá», «compactá»), solo al empezar una frase. */
const IMPERATIVO_SUELTO = /^\p{L}{3,}(?:á|é|í)$/u;
const NO_IMPERATIVO = /^(?:está|será|habrá|estará|podrá|quizá|ojalá|mamá|papá|allá|acá|ahí|así|aquí|allí|también|qué|porqué|café|recién|saldrá|tendrá|irá|esté|estaré|voy)$/u;

/** «¿No me mandás…?» y «no te olvides de…» son pedidos, no negaciones. */
function sacarNegacionesFalsas(t: string): string {
  return t
    .replace(/(?<!\p{L})no\s+(?:te\s+|se\s+te\s+)?(?:olvid(?:es|és|e|ate)|dejes|dejés)\s+(?:de\s+)?/giu, "")
    .replace(/(?<!\p{L})no\s+(?:s[oó]lo|solamente)(?!\p{L})/giu, "")
    .replace(/¿\s*no\s+(?=(?:(?:me|nos|lo|la|los|las|le|les|te animás a|te animas a)\s+)*(?:pod[eé]s|podr[ií]as|quer[eé]s|\p{L}+(?:ás|és|ís))(?!\p{L}))/giu, "¿");
}

const DETERMINANTES = "(?:(?:el|la|los|las|un|una|ning[uú]n|ninguna|m[aá]s|otr[oa]s?|nuev[oa]s|mis?|sus?|es[oa]s?|est[oae]s?)\\s+){0,3}";
const CON_TEMA = `(?=${DETERMINANTES}${NOMBRE_DE_TEMA})`;
const DEJA_COMO_ESTA = /(?<!\p{L})dej(?:á|a|e|en|ame|alos|alas|alo|ala)\s+(?:(?:como|tal\s+cual)\s+est[aá]n?|quiet[oa]s?)\s+(?=\p{L})/giu;
const DEJA_X_COMO_ESTA = /(?<!\p{L})dej(?:á|a|e|en|ame)\s+([^.;:,!?\n]{1,80}?)\s+(?:(?:como|tal\s+(?:cual|como))\s+est[aá]n?|quiet[oa]s?|en\s+paz)(?!\p{L})/giu;
const NO_TE_METAS = /(?<!\p{L})no\s+(?:te\s+met[aá]s|se\s+metan|metas\s+mano)\s+(?:con|en|a)\s+/giu;
const NADA_DE = new RegExp(`(?<=^|[.;:,(!¡\\n]\\s*|(?<!\\p{L})(?:y|e|pero|ni|hoy|quiero|bueno|dale)\\s+)(?:nada\\s+de|cero|(?=ning[uú]n(?![^.;!?\\n]*(?:ó|aron|ieron)(?!\\p{L}))))\\s*${CON_TEMA}`, "giu");
const EVITAR = new RegExp(`(?<!(?:para|por|de)\\s)(?<!\\p{L})evit(?:á|a|ar|en|es|emos)\\s+${CON_TEMA}`, "giu");
const NO_QUIERO = new RegExp(`(?<!\\p{L})no\\s+(?:quiero|queremos|quisiera)\\s+(?:que\\s+haya\\s+)?${CON_TEMA}`, "giu");
/** «Que no salga ningún mensaje» prohíbe; «para que no salga dos veces» explica. */
const QUE_NO_SALGA = /(?<!(?:para|as[ií])\s+que\s+)(?<!(?:para|as[ií])\s+)(?<!\p{L})(?:que\s+)?no\s+(?:quiero\s+que\s+)?(?:me\s+)?(?:salgan?|haya)(?!\p{L})/giu;
const SIN_TEMA = new RegExp(`(?<!\\p{L})sin\\s+${CON_TEMA}`, "giu");
/** «Los contactos sin mensajes» describe a quién; no pone un límite. */
const DESCRIBE = /(?:contactos?|personas?|prospectos?|captados?|clientes?|gente|leads?|n[uú]meros?|chats?|bases?|quienes|est[aá]n?|siguen?|qued[oó]|quedaron)\s*$|(?<!\p{L})que(?!\p{L})/iu;

/**
 * Los límites dichos con un sustantivo («nada de envíos», «sin mensajes», «dejá las campañas como están») se leen
 * como «no toques…». Solo para entender: el texto que se guarda es siempre el original. Pura.
 */
function negacionesConNombre(t: string): string {
  return (t.match(/[^.;!?\n]+[.;!?\n]*/g) ?? [t])
    .map((frase) => {
      // Primero «sin X», que mira qué se pidió antes en la frase («¿podés armar la campaña sin envíos?» también vale).
      let f = frase.replace(SIN_TEMA, (m: string, ...resto: unknown[]) => {
        const lugar = resto.find((x): x is number => typeof x === "number") ?? 0;
        const antes = frase.slice(0, lugar).split(/[,:(]/).at(-1)!.replace(/^[\s¿¡\-•*]+/u, "");
        if (antes.trim() && (DESCRIBE.test(antes) || leerIntencion(antes).acciones.length === 0)) return m;
        return ", no toques ";
      });
      if (frase.includes("?")) return f;
      f = f.replace(DEJA_COMO_ESTA, ", no toques ").replace(DEJA_X_COMO_ESTA, ", no toques $1").replace(NO_TE_METAS, ", no toques ");
      f = f.replace(NO_QUIERO, ", no toques ").replace(NADA_DE, ", no toques ").replace(EVITAR, ", no toques ");
      return f.replace(QUE_NO_SALGA, (m: string, ...resto: unknown[]) => {
        const lugar = resto.find((x): x is number => typeof x === "number") ?? 0;
        const conTema = temasDeTexto(f.slice(lugar).split(/[,:(]/)[0]).length > 0;
        return conTema ? ", no toques" : /haya$/iu.test(m) ? m : ", no mandes";
      });
    })
    .join("");
}

interface Tramo {
  texto: string;
  pregunta: boolean;
}

function tramosDe(texto: string): Tramo[] {
  const t = negacionesConNombre(sacarNegacionesFalsas(texto.toLowerCase().normalize("NFC").replace(/\s+/g, (m) => (m.includes("\n") ? "\n" : " ")).trim()));
  const out: Tramo[] = [];
  // Frase por frase, para saber cuáles son preguntas.
  for (const frase of t.match(/[^.;!?\n]+[.;!?\n]*/g) ?? []) {
    const pregunta = /[¿?]/.test(frase);
    for (const p of frase.split(SEPARADOR)) {
      const s = (p ?? "").trim();
      if (s) out.push({ texto: s, pregunta });
    }
  }
  return out;
}

const palabrasDe = (t: string) => t.match(/[\p{L}\d]+/gu) ?? [];

/** Lee intención, negación y permiso de UN mensaje. Pura. */
export function leerIntencion(texto: unknown): Intencion {
  const vacia: Intencion = { tipo: "lectura", acciones: [], prohibidas: [], soloBorrador: false, lecturaClara: false, ambigua: true };
  if (typeof texto !== "string" || !texto.trim()) return vacia;
  const tramos = tramosDe(texto);
  let acciones: VerboLeido[] = [];
  const prohibidas: VerboLeido[] = [];
  let leer = false;
  let preguntas = false;
  let mencion = false;

  for (const { texto: tramo, pregunta } of tramos) {
    if (ANULA.test(tramo)) {
      acciones = [];
      continue;
    }
    if (CORRIGE.test(tramo)) acciones.pop();
    const limpio = tramo.replace(CORRIGE, "").trim().replace(CORTESIA, "");
    const consulta = pregunta || PALABRA_DE_PREGUNTA.test(limpio);
    if (consulta) preguntas = true;
    const palabras = palabrasDe(limpio);
    let negado = false;
    let tras: string | null = null;
    let pidiendo = false;
    // Desde dónde y hasta dónde llega lo prohibido: lo corta el próximo pedido del mismo tramo.
    const vedadas: { v: VerboLeido; i: number; atras: number }[] = [];
    let ultimoPedido = 0;
    const cortarEn = (i: number) => {
      for (const x of vedadas.splice(0)) x.v.temas = temasDeTexto(palabras.slice(x.i, i).join(" ")).concat(x.atras >= 0 ? temasDeTexto(palabras.slice(x.atras, x.i).join(" ")) : []);
    };
    for (let i = 0; i < palabras.length; i++) {
      const w = palabras[i];
      if (NEGADORES.has(w)) {
        negado = true;
        tras = palabras.slice(Math.max(0, i - 1), i)[0] ?? null;
        continue;
      }
      const antes = palabras.slice(0, i).join(" ");
      const inicial = i === 0 || (/^(y|e|o|después|despues|luego)$/.test(palabras[i - 1]) && !negado);
      const v = leerPalabra(w, inicial, palabras[i + 1]);
      if (!v) {
        if (i === 0 && !consulta && IMPERATIVO_SUELTO.test(w) && !NO_IMPERATIVO.test(w)) acciones.push({ verbo: w, clase: "cambiar", tramo });
        continue;
      }
      // Un verbo en imperativo («armá») nunca está negado: corta el alcance del «no» anterior.
      const orden = v.forma === "imperativo" || v.forma === "suelto";
      if (orden) negado = false;
      // «Mandame el informe», «pasame los datos»: es para el dueño, no sale nada.
      const clase: ClaseVerbo = v.clase === "enviar" && v.clitico === "me" && /^(mandar|enviar)$/.test(v.verbo) ? "leer" : v.clase;
      if (negado) {
        // «¿Por qué no mandar…?» pregunta; «para que no mande dos veces» explica. Ninguna prohíbe.
        const explica = (tras !== null && /^(porque|si|que)$/.test(tras) && /(?:^|\s)(para que|porque|si|así que|asi que)\s+no(?:\s|$)/.test(` ${antes} `)) || (v.forma === "infinitivo" && ((consulta && !/(?:^|\s)(pod[eé]s|podr[ií]as)(?:\s|$)/.test(antes)) || NO_PUEDE.test(antes))) || v.forma === "presente";
        if (!explica) {
          const p: VerboLeido = { verbo: v.verbo, clase, tramo };
          prohibidas.push(p);
          // «Las campañas no las toques», «las campañas no tocar»: el objeto va antes.
          const objetoAntes = !!v.clitico || i === palabras.length - 1 || /^(lo|la|los|las)$/.test(palabras[i - 1] ?? "");
          vedadas.push({ v: p, i, atras: objetoAntes ? ultimoPedido : -1 });
          acciones = acciones.filter((a) => a.verbo !== v.verbo);
        }
        continue;
      }
      const pide =
        orden ||
        (v.forma === "infinitivo" && ((i === 0 && !consulta) || PIDE_ANTES.test(antes) || (pidiendo && /^(y|e|o)$/.test(palabras[i - 1] ?? "")))) ||
        (v.forma === "subjuntivo" && PIDE_QUE.test(antes)) ||
        (v.forma === "presente" && pregunta && /^(me|nos|lo|la|los|las|le|les|)$/.test(palabras[i - 1] ?? ""));
      // «Dejá de mandar mensajes»: pide frenar y además prohíbe seguir. «Dejame un borrador» es preparar.
      if (pide && v.verbo === "dejar") {
        if (palabras[i + 1] === "de") {
          acciones.push({ verbo: "frenar", clase: "cambiar", tramo });
          negado = true;
        } else acciones.push({ verbo: v.verbo, clase: "preparar", tramo });
        continue;
      }
      if (!pide) {
        if (clase !== "leer") mencion = true;
        continue;
      }
      pidiendo = true;
      cortarEn(i);
      ultimoPedido = i + 1;
      if (clase === "leer") leer = true;
      else acciones.push({ verbo: v.verbo, clase, tramo, ...(v.clitico ? { conPronombre: true } : {}) });
    }
    cortarEn(palabras.length);
  }

  const soloBorrador = SOLO_BORRADOR.test(texto);
  const soloLectura = SOLO_LECTURA.test(texto);
  if (soloLectura) acciones = [];
  const hayCambio = acciones.some((a) => a.clase !== "preparar");
  const tipo: Intencion["tipo"] = acciones.length === 0 ? (soloBorrador ? "borrador" : "lectura") : hayCambio && !soloBorrador ? "accion" : "borrador";
  const lecturaClara = tipo === "lectura" && (soloLectura || leer || preguntas);
  return { tipo, acciones, prohibidas, soloBorrador, lecturaClara, ambigua: tipo === "lectura" && !leer && !soloLectura && (mencion || !preguntas) };
}

/**
 * El pedido sin los tramos negados de envío, publicación o cambio («No enviar mensajes»), para clasificar por
 * palabras lo que sí pide. En la duda conserva: solo saca un tramo cuando TODO lo que manda está negado. Pura.
 */
export function sinLoNegado(texto: string): string {
  const limpio = sacarNegacionesFalsas(texto.normalize("NFC"));
  const partes = limpio.split(/([.;:!?¿¡\n,]+|\s+(?:pero|sino|aunque|y|e)\s+)/iu);
  let previoNegado = false;
  return partes
    .map((p, i) => {
      if (i % 2 === 1 || !p?.trim()) return p ?? "";
      const r = leerIntencion(p);
      // «No enviar mensajes ni campañas»: el tramo entero se va. «No enviar hoy, mandá mañana»: el segundo queda.
      const sigue = previoNegado && /^\s*ni(?!\p{L})/iu.test(p);
      const negado = (r.prohibidas.length > 0 || sigue) && r.acciones.length === 0;
      previoNegado = negado;
      return negado ? " " : p;
    })
    .join("");
}

const AFIRMA = /^(?:sí|si|dale|ok|okay|listo|hacelo|hacela|hacelos|metele|de una|perfecto|claro|obvio|confirmo|adelante|de acuerdo|está bien|esta bien|bueno|genial|buenísimo|buenisimo|joya)(?![\p{L}])/iu;

export interface MensajeLeido {
  rol: "usuario" | "asistente";
  texto: string;
}

/**
 * El permiso del último pedido mirando la charla: «dale» o un dato suelto («20 por día») contestan lo que Jarvis
 * preguntó, así que valen por el último pedido con acción. Sin nada de eso, solo lectura. Pura.
 */
export function permisoDelTurno(mensajes: readonly MensajeLeido[]): Intencion {
  const ultimo = mensajes[mensajes.length - 1];
  const i = leerIntencion(ultimo?.rol === "usuario" ? ultimo.texto : "");
  if (i.tipo !== "lectura" || i.lecturaClara || i.prohibidas.length > 0) return i;
  const previo = mensajes[mensajes.length - 2];
  if (previo?.rol !== "asistente") return i;
  const t = (ultimo?.texto ?? "").trim();
  const afirma = AFIRMA.test(t);
  if (/^(no|nada)(?![\p{L}])/iu.test(t) || (!afirma && !previo.texto.includes("?"))) return i;
  for (const m of [...mensajes.slice(0, -2)].reverse().filter((x) => x.rol === "usuario").slice(0, 6)) {
    const antes = leerIntencion(m.texto);
    if (antes.tipo !== "lectura") return { ...antes, prohibidas: [], ambigua: false };
    // Un pedido de solo mirar corta la búsqueda: lo de más atrás ya es otro tema (salvo que sea otro dato suelto).
    if (antes.lecturaClara) break;
  }
  // «¿Te lo preparo?» — «Dale»: Jarvis ofreció y el dueño aceptó.
  return afirma && previo.texto.includes("?") ? { ...i, tipo: "accion", ambigua: false } : i;
}
