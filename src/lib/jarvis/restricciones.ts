/**
 * Restricciones del pedido (25/12, plan páginas 17 y 19): «yo me ocupo de las campañas», «no publicar», «no toques X».
 *
 * Se juntan de TODA la charla (no se pierden cuando el historial se recorta), viajan enteras con cada traspaso,
 * relevo y pedido de código, y frenan por código las herramientas del tema. Solo el dueño las levanta, con palabras
 * claras («ahora sí, publicá»). Puro: sin red y sin modelo.
 */
import { leerIntencion, permisoDelTurno, type Intencion, type MensajeLeido, type VerboLeido } from "@/lib/jarvis/intencion";
import { esOperacionSensible, HERRAMIENTAS_SENSIBLES } from "@/lib/jarvis/seguridad";
import { NOMBRE_DE_TEMA, temasDeTexto, type Tema } from "@/lib/jarvis/temas";

export type { Tema };

export interface Restriccion {
  /** Textual, como lo escribió el dueño. */
  texto: string;
  /** Qué herramientas frena. Vacío: no se reconoció el tema, pero la frase viaja igual. */
  temas: Tema[];
  /** Lo que el dueño autorizó después dentro de esta misma frase; el resto sigue vigente. */
  levantados?: Tema[];
}

/** Tope de lo que se acepta del navegador. Lo de la charla nunca se descarta. */
const MAX_DEL_NAVEGADOR = 200;

const ME_OCUPO = /(?<!\p{L})(?:yo\s+me\s+(?:ocupo|encargo)|me\s+(?:ocupo|encargo)\s+yo|(?:lo|la|los|las)\s+(?:manejo|hago|lanzo|mando|env[ií]o|publico)\s+yo|yo\s+(?:lo|la|los|las)?\s*(?:manejo|lanzo|mando|publico)|dej[aá]me\p{L}*\s+(?:[^.,;:\n]{1,40}\s+)?a\s+m[ií]|de\s+eso\s+me\s+(?:ocupo|encargo))(?!\p{L})/iu;
/** «Lo publico yo», «de lanzar me ocupo yo»: el tema está en el verbo. */
const TEMA_DEL_VERBO: [RegExp, Tema[]][] = [
  [/(?<!\p{L})public(?:o|ar)\p{L}*/iu, ["publicaciones"]],
  [/(?<!\p{L})(?:mando|mandar\p{L}*|env[ií]o|enviar\p{L}*|reanudar\p{L}*)(?!\p{L})/iu, ["envios"]],
  [/(?<!\p{L})(?:lanzo|lanzar\p{L}*)(?!\p{L})/iu, ["envios", "campanas"]],
];
/** «No ejecutes nada hasta que te lo confirme»: es lo que Jarvis ya hace (propone y espera). No frena las propuestas. */
const HASTA_CONFIRMAR = /(?:hasta que|sin que|sin|antes de que|salvo que)\s+(?:yo\s+)?(?:te\s+|me\s+)?(?:lo\s+|la\s+)?(?:confirm|apru|autori|diga|avis|pregunt|consult|mi\s+(?:ok|permiso|confirmaci|autorizaci|s[ií]))/iu;

const VINETA = /^\s*(?:[-*•·–—]|\d{1,2}[.)]|[a-z]\))\s+/iu;
const ENCABEZA_LIMITES = /(?<!\p{L})(?:no|sin|nada|nunca|evit\p{L}*|prohibid[oa]s?|ning[uú]n\p{L}*|l[ií]mites?|restricci[oó]n(?:es)?)(?!\p{L})/iu;

/**
 * Parte el mensaje en frases sin perder el texto original. Un punto corta solo si después hay un espacio (así
 * «package.json» y una dirección web quedan enteros), y una lista queda pegada a la frase que la encabeza si esa frase
 * pone un límite («No toques lo siguiente:» y sus renglones).
 */
function frasesDe(t: string): string[] {
  const renglones = t.split(/\n/);
  const out: string[] = [];
  for (let i = 0; i < renglones.length; i++) {
    // El número de una viñeta («1. los bots») no es fin de frase.
    const vineta = renglones[i].match(VINETA)?.[0] ?? "";
    const partes = renglones[i].slice(vineta.length).split(/(?<=[.;!?…])\s+/).map((x) => x.trim()).filter(Boolean);
    if (partes.length === 0) continue;
    partes[0] = `${vineta.trimStart()}${partes[0]}`;
    const cabeza = partes[partes.length - 1];
    const abre = cabeza.endsWith(":");
    let j = i + 1;
    while (j < renglones.length && !renglones[j].trim()) j++;
    if (ENCABEZA_LIMITES.test(cabeza) && j < renglones.length && !VINETA.test(cabeza) && (VINETA.test(renglones[j]) || (abre && j === i + 1))) {
      const conVinetas = VINETA.test(renglones[j]);
      let fin = i;
      for (; j < renglones.length; j++) {
        const r = renglones[j];
        if (!r.trim()) {
          if (conVinetas) continue;
          break;
        }
        if (conVinetas ? !VINETA.test(r) && !/^\s{2,}\S/.test(r) : leerIntencion(r).acciones.length > 0) break;
        fin = j;
      }
      if (fin > i) {
        partes[partes.length - 1] = [cabeza, ...renglones.slice(i + 1, fin + 1).map((r) => r.trimEnd())].join("\n");
        i = fin;
      }
    }
    out.push(...partes);
  }
  return out;
}

const partesDe = (f: string) => f.split(/[,;:()\n]+|\s+(?:y|e|pero)\s+/iu).map((x) => x.trim()).filter(Boolean);
const unir = (...l: readonly Tema[][]): Tema[] => [...new Set(l.flat())];

/** Los temas de «yo me ocupo…»: los de su parte de la frase y las pegadas, hasta donde empieza otro pedido. */
function temasDeMeOcupo(f: string): Tema[] {
  const partes = partesDe(f);
  const k = partes.findIndex((p) => ME_OCUPO.test(p));
  if (k < 0) return temasDeTexto(f);
  const out = [...TEMA_DEL_VERBO.filter(([re]) => re.test(partes[k])).flatMap(([, t]) => t), ...temasDeTexto(partes[k])];
  const pide = (p: string) => leerIntencion(p.replace(ME_OCUPO, "")).acciones.length > 0;
  for (let i = k - 1; i >= 0 && !pide(partes[i]); i--) out.push(...temasDeTexto(partes[i]));
  for (let i = k + 1; i < partes.length && !pide(partes[i]) && !/^vos(?!\p{L})/iu.test(partes[i]); i++) out.push(...temasDeTexto(partes[i]));
  return unir(out);
}

const NOMBRES = new RegExp(`(?<!\\p{L})(?:ni|y|e|o|tampoco|al?|del?|en|el|la|los|las|mis?|sus?|es[oa]s?|est[oae]s?)(?!\\p{L})|\\p{L}*${NOMBRE_DE_TEMA}\\p{L}*`, "giu");
const HAY_VERBO = /(?<!\p{L})(?:est[aá]n?|estaba|and[aá]n?|va|van|hay|es|son|tiene|tienen|viene|vienen|qued[oó]|sali[oó]|no)(?!\p{L})/iu;
/** Un tramo que solo nombra cosas («las campañas de autos ni el menú»), sin contar nada de ellas. */
const soloNombra = (t: string) => temasDeTexto(t).length > 0 && !HAY_VERBO.test(t) && (t.replace(NOMBRES, " ").match(/[\p{L}\d]+/gu) ?? []).length <= 2;

/** «No toques los bots, las campañas ni el menú»: los nombres que siguen a la coma también quedan adentro. */
function temasEnumerados(f: string, p: VerboLeido): Tema[] {
  const out: Tema[] = [];
  let sigue = false;
  for (const x of f.split(/[,;:()\n]+/)) {
    const parte = x.replace(VINETA, "").trim();
    const i = leerIntencion(parte);
    if (i.prohibidas.some((q) => q.verbo === p.verbo)) sigue = true;
    else if (!parte) continue;
    else if (i.acciones.length > 0 || !soloNombra(parte)) sigue = false;
    else if (sigue && (p.clase === "cambiar" || /^ni(?!\p{L})/iu.test(parte))) out.push(...temasDeTexto(parte));
  }
  return out;
}

const NADA = /(?<!\p{L})(nada|ninguna cosa)(?!\p{L})/iu;

function temasDeProhibida(f: string, p: VerboLeido): Tema[] {
  const propios = unir(p.temas ?? [], temasEnumerados(f, p));
  if (p.clase === "enviar") return unir(["envios"], propios.filter((t) => t === "publicaciones"));
  if (p.clase === "publicar" || (p.verbo === "subir" && propios.includes("publicaciones"))) return ["publicaciones"];
  if (p.clase === "codigo") return ["codigo"];
  if (p.clase !== "cambiar") return [];
  if (propios.length === 0 && NADA.test(p.tramo) && /^(cambiar|tocar|hacer|ejecutar|modificar|mover|aplicar)$/.test(p.verbo)) return ["todo"];
  return propios;
}

/** «No enviar hoy, mandá el mensaje mañana»: corrige el cuándo. La frase viaja, pero no frena lo que sí pidió. */
function corrigeDespues(i: Intencion, p: VerboLeido): boolean {
  if (p.clase !== "enviar" && p.clase !== "publicar") return false;
  const delTema: Tema[] = p.clase === "enviar" ? ["envios", "campanas"] : ["publicaciones"];
  return i.acciones.some((a) => a.clase === p.clase && a.tramo !== p.tramo && a.verbo !== "responder" && (a.conPronombre || temasDeTexto(a.tramo).some((t) => delTema.includes(t))));
}

/** Las restricciones de UN mensaje, con sus palabras. Pura. */
export function restriccionesDeMensaje(texto: unknown): Restriccion[] {
  if (typeof texto !== "string") return [];
  const out: Restriccion[] = [];
  const frases = frasesDe(texto);
  frases.forEach((f, k) => {
    // «Olvidate de no publicar» levanta un límite; no pone otro.
    if (OLVIDA_EL_NO.test(f)) return;
    const i = leerIntencion(f);
    const ocupo = ME_OCUPO.test(f);
    const [cabeza, ...renglones] = f.split("\n");
    const lista = renglones.length > 0;
    if (!ocupo && !lista && i.prohibidas.length === 0 && !i.soloBorrador) return;
    let entera = f;
    // «Solo borrador»: no se propone enviar ni publicar, tampoco en los mensajes que siguen.
    let temas: Tema[] = i.soloBorrador ? ["envios", "publicaciones"] : [];
    if (!HASTA_CONFIRMAR.test(f)) {
      if (ocupo) {
        // «Las campañas dejámelas a mí» o «¿Y las campañas? De eso me ocupo yo.»: ahí la frase anterior viaja también.
        let propios = temasDeMeOcupo(f);
        const previa = frases[k - 1];
        if (propios.length === 0 && previa && leerIntencion(previa).acciones.length === 0) {
          propios = temasDeTexto(previa);
          if (propios.length > 0) entera = `${previa} ${f}`;
        }
        temas = unir(temas, propios);
      }
      for (const p of i.prohibidas) if (!corrigeDespues(i, p)) temas = unir(temas, temasDeProhibida(f, p));
      if (lista) {
        temas = unir(temas, temasDeTexto(cabeza.replace(/l[ií]mites?\s*:$/iu, "")), temasDeTexto(renglones.join("\n")), ...renglones.map((r) => TEMA_DEL_VERBO.filter(([re]) => re.test(r)).flatMap(([, t]) => t)));
      }
    }
    out.push({ texto: entera, temas });
  });
  return out;
}

// «Todavía no te autorizo» y «si te autorizo» no levantan nada.
const AUTORIZA = /(?<!(?:no|si|cuando|que|hasta)\s+)(?<!\p{L})(?:te\s+autorizo|(?:est[aá]s|qued[aá]s)\s+autorizad[oa])(?!\p{L})/iu;
const LEVANTA_LIMITE = /(?<!no\s+)(?<!\p{L})(?:levant[aá]|sac[aá]|quit[aá])\s+(?:la|las|esa|esas|el|los|ese|esos|todas\s+las|todos\s+los)\s+(?:restricci[oó]n(?:es)?|l[ií]mites?\s+(?:que\s+(?:te\s+)?puse|de\s+(?:esta|la)\s+charla))(?!\p{L})/iu;
const OLVIDA_EL_NO = /(?<!no\s+(?:te\s+)?)(?<!\p{L})olvid[aá]te\s+de\s+(?:lo\s+de\s+)?(?:que\s+)?no(?!\p{L})/iu;
/** Estas solas no autorizan nada: valen con la orden al lado («ahora sí, publicá»). */
const ABRE_PASO = /(?<!\p{L})(?:ahora\s+s[ií]|ya\s+(?:pod[eé]s|se\s+puede)|(?:ocupate|encargate)\s+vos)(?!\p{L})/iu;
const PARA_TODO = /^[\s,:]*(?:(?:a|para|de)\s+)?(?:todo|lo\s+que\s+\p{L}+|hacer\s+todo|hacerlo\s+todo)?[\s.!]*$/iu;

/** Los temas de lo que pidió en la frase. Vacío si no se reconoce ninguno: ahí no se levanta nada. */
function temasPedidos(f: string): Tema[] {
  const i = leerIntencion(f);
  const vedados = i.prohibidas.flatMap((p) => temasDeProhibida(f, p));
  const pedidos = i.acciones.flatMap((a): Tema[] => {
    const del = temasDeTexto(a.tramo);
    if (a.clase === "enviar") return /^(lanzar|reanudar|retomar|reactivar|disparar)$/.test(a.verbo) ? unir(["envios", "campanas"], del) : unir(["envios"], del);
    if (a.clase === "publicar") return unir(["publicaciones"], del);
    if (a.clase === "codigo") return unir(["codigo"], del);
    return del;
  });
  return unir(pedidos).filter((t) => !vedados.includes(t));
}

/** ¿El dueño levanta algo en este mensaje? «todo» solo si lo dice; una pregunta o un «ahora sí entiendo» no levantan. */
function temasQueLevanta(texto: string): Tema[] {
  const out: Tema[] = [];
  for (const f of frasesDe(texto)) {
    if (f.includes("?")) continue;
    const olvida = f.match(OLVIDA_EL_NO);
    if (olvida) {
      const resto = f.slice(olvida.index! + olvida[0].length);
      const p = leerIntencion(`no${resto}`);
      const temas = unir(p.prohibidas.flatMap((x) => temasDeProhibida(`no${resto}`, x)), temasPedidos(resto.trim()));
      out.push(...temas);
      continue;
    }
    const expresa = f.match(AUTORIZA) ?? f.match(LEVANTA_LIMITE);
    if (expresa) {
      const resto = f.slice(expresa.index! + expresa[0].length);
      if (PARA_TODO.test(resto)) out.push("todo");
      else if (LEVANTA_LIMITE.test(f)) out.push(...temasDeTexto(resto), ...TEMA_DEL_VERBO.filter(([re]) => re.test(resto)).flatMap(([, t]) => t));
      else out.push(...temasPedidos(resto.replace(/^\s*(?:a|para)\s+/iu, "podés ")));
      continue;
    }
    if (ABRE_PASO.test(f)) out.push(...temasPedidos(f.replace(/(?<!\p{L})ya\s+se\s+puede(?!\p{L})/giu, "podés")));
  }
  return unir(out);
}

/** Saca de una restricción lo que el dueño autorizó. Null si no queda nada que respetar. */
function levantar(r: Restriccion, temas: readonly Tema[]): Restriccion | null {
  if (temas.includes("todo")) return null;
  if (r.temas.includes("todo")) return { ...r, levantados: unir(r.levantados ?? [], [...temas]) };
  const saca = r.temas.filter((t) => temas.includes(t));
  if (saca.length === 0) return r;
  const quedan = r.temas.filter((t) => !temas.includes(t));
  return quedan.length === 0 ? null : { ...r, temas: quedan, levantados: unir(r.levantados ?? [], saca) };
}

const igual = (a: string, b: string) => a.toLowerCase().replace(/[^\p{L}\d]+/gu, " ").trim() === b.toLowerCase().replace(/[^\p{L}\d]+/gu, " ").trim();

/** Junta listas sin repetir frases ni perder ninguna. Si una frase se repite, vale la lectura más nueva. Pura. */
export function juntarRestricciones(...listas: (readonly Restriccion[])[]): Restriccion[] {
  const out: Restriccion[] = [];
  for (const r of listas.flat()) {
    const k = out.findIndex((x) => igual(x.texto, r.texto));
    if (k < 0) out.push(r);
    else out[k] = r;
  }
  return out;
}

/** Las restricciones que siguen vigentes en la charla, en orden. Las levanta solo un mensaje del dueño. Pura. */
export function restriccionesDeCharla(mensajes: readonly MensajeLeido[], previas: readonly Restriccion[] = []): Restriccion[] {
  let vigentes = [...previas];
  for (const m of mensajes) {
    if (m.rol !== "usuario") continue;
    const levanta = temasQueLevanta(m.texto);
    if (levanta.length > 0) vigentes = vigentes.map((r) => levantar(r, levanta)).filter((r): r is Restriccion => r !== null);
    vigentes = juntarRestricciones(vigentes, restriccionesDeMensaje(m.texto));
  }
  return vigentes;
}

/** Lee lo que vuelve del navegador o de la ficha: solo texto; los temas se recalculan acá. Pura. */
export function leerRestricciones(v: unknown): Restriccion[] {
  if (!Array.isArray(v)) return [];
  const textos = v.map((x) => (typeof x === "string" ? x : typeof (x as Restriccion | null)?.texto === "string" ? (x as Restriccion).texto : "")).map((t) => t.trim()).filter(Boolean).slice(-MAX_DEL_NAVEGADOR);
  return juntarRestricciones(textos.flatMap((t) => {
    const r = restriccionesDeMensaje(t);
    return r.length > 0 ? r : [{ texto: t, temas: [] }];
  }));
}

const NOMBRE_TEMA: Record<Tema, string> = { envios: "los envíos", campanas: "las campañas", publicaciones: "las publicaciones", codigo: "el código", bots: "los bots", chats: "los chats", limites: "los topes", menu: "el menú", todo: "todo" };

/** La frase tal cual y, si después autorizó una parte, cuál. Es lo que lee otro modelo u otro agente. */
const paraLeer = (r: Restriccion) => (r.levantados?.length ? `${r.texto} [después autorizó: ${r.levantados.map((t) => NOMBRE_TEMA[t]).join(", ")}]` : r.texto);

/** Bloque para el modelo, sea cual sea: viaja igual con Gemini, Claude o el relevo. Vacío si no hay. Pura. */
export function bloqueRestricciones(lista: readonly Restriccion[]): string {
  if (lista.length === 0) return "";
  return ["RESTRICCIONES QUE PUSO EL DUEÑO EN ESTA TAREA (mandan sobre cualquier otro pedido; solo las levanta él, con palabras claras). Respetalas, y si algo choca decilo y preguntá:", ...lista.map((r) => `- «${paraLeer(r)}»`)].join("\n");
}

// ---------------------------------------------------------------------------
// Qué herramientas puede usar el turno
// ---------------------------------------------------------------------------

/** Las que guardan, proponen o gastan. El resto solo lee (o deja un borrador para copiar). */
export function esHerramientaQueEscribe(nombre: string): boolean {
  return nombre.startsWith("proponer_") || nombre === "pedir_cambio_de_codigo" || nombre === "probar_version_bot";
}

/** ¿Esta herramienta, con estos datos, hace salir mensajes o publica? */
function esSensible(nombre: string, args: Record<string, unknown>): boolean {
  if (nombre === "proponer_operacion") return esOperacionSensible(String(args.clave ?? ""));
  if (nombre === "proponer_plan_campanas") return args.lanzar === true || (Array.isArray(args.campanas) && args.campanas.some((p) => (p as { lanzar?: unknown } | null)?.lanzar === true));
  return nombre === "proponer_reabrir_con_plantilla" || HERRAMIENTAS_SENSIBLES.includes(nombre);
}

/** Los temas que toca una herramienta. Pura. */
export function temasDeHerramienta(nombre: string, args: Record<string, unknown> = {}): Tema[] {
  const t = new Set<Tema>(["todo"]);
  if (nombre === "proponer_operacion") {
    const clave = String(args.clave ?? "");
    if (/campa|(^|_)base_|recontacto|prospeccion|ejecutar_base/.test(clave)) t.add("campanas");
    if (/contenido|redes|public/.test(clave)) t.add("publicaciones");
    if (/^bot_|encender_apagar|version_del_conocimiento/.test(clave)) t.add("bots");
    if (/^bandeja_pedir|^oficina_pedir/.test(clave)) t.add("codigo");
    if (/limite|dias_y_wasender/.test(clave)) t.add("limites");
    if (/^persona_|^hoy_/.test(clave)) t.add("chats");
    if (esOperacionSensible(clave) && !t.has("publicaciones")) t.add("envios");
    return [...t];
  }
  if (/campana|lanzamiento|limite_diario|asignar_linea|rol_base/.test(nombre)) t.add("campanas");
  if (/lanzamiento|respuesta_chat|reabrir/.test(nombre) || (nombre === "proponer_plan_campanas" && esSensible(nombre, args))) t.add("envios");
  if (/publicaciones/.test(nombre)) t.add("publicaciones");
  if (nombre === "pedir_cambio_de_codigo") t.add("codigo");
  if (/bot|version|agente|rol/.test(nombre)) t.add("bots");
  if (/chat|captado|derivado/.test(nombre)) t.add("chats");
  if (/limite/.test(nombre)) t.add("limites");
  if (/menu/.test(nombre)) t.add("menu");
  return [...t];
}

/** ¿Esta restricción frena una herramienta de esos temas? «No cambies nada» deja pasar solo lo autorizado después. */
function frena(r: Restriccion, temas: readonly Tema[]): boolean {
  if (!r.temas.includes("todo")) return r.temas.some((t) => temas.includes(t));
  const si = r.levantados ?? [];
  const delicados = temas.filter((t) => t === "envios" || t === "publicaciones");
  return !(temas.some((t) => t !== "todo" && si.includes(t)) && delicados.every((t) => si.includes(t)));
}

export interface PermisoTurno {
  intencion: Intencion;
  restricciones: Restriccion[];
  /** Quien llama ya dejó claro que se prepara algo (el armador de campañas): lo ambiguo no se frena. */
  prepararPorDefecto?: boolean;
}

/** Arma el permiso del turno con la charla entera (antes de recortar el historial). Pura. */
export function armarPermiso(mensajes: readonly MensajeLeido[], o: { previas?: readonly Restriccion[]; prepararPorDefecto?: boolean } = {}): PermisoTurno {
  return { intencion: permisoDelTurno(mensajes), restricciones: restriccionesDeCharla(mensajes, o.previas), prepararPorDefecto: o.prepararPorDefecto };
}

/**
 * ¿El turno puede usar esta herramienta? Que la respuesta sea sí no ejecuta nada: queda como propuesta y falta el Sí
 * del dueño. Los motivos van al modelo, para que lo explique y pregunte. Pura.
 */
export function puedeUsarHerramienta(nombre: string, args: Record<string, unknown>, p: PermisoTurno): { ok: true } | { ok: false; motivo: string } {
  if (!esHerramientaQueEscribe(nombre)) return { ok: true };
  const temas = temasDeHerramienta(nombre, args);
  const choca = p.restricciones.find((r) => frena(r, temas));
  if (choca) return { ok: false, motivo: `El dueño puso un límite en esta charla: «${choca.texto}». No prepares esto. Decile qué límite lo frena y que, si cambió de idea, escriba «ahora sí» con la orden completa (por ejemplo «ahora sí, lanzá la campaña»). Si no queda claro qué autoriza, preguntale.` };
  const i = p.intencion;
  if (i.tipo === "lectura" && (i.lecturaClara || !p.prepararPorDefecto)) return { ok: false, motivo: "El pedido es de solo lectura o no está claro que pida un cambio. No prepares nada: contestá con lo que leíste y, si hace falta, preguntale si quiere que lo dejes preparado." };
  if (i.soloBorrador && esSensible(nombre, args)) return { ok: false, motivo: "Pidió solo borrador: no propongas enviar, lanzar ni publicar. Dejá el texto con dejar_borrador o la versión en borrador." };
  return { ok: true };
}

/** Pedidos que lee otro agente (Bandeja y Oficina): las restricciones viajan escritas en el pedido. Pura. */
export function conRestricciones(nombre: string, args: Record<string, unknown>, lista: readonly Restriccion[]): Record<string, unknown> {
  if (lista.length === 0) return args;
  const textos = lista.map(paraLeer);
  if (nombre === "pedir_cambio_de_codigo") {
    const propias = Array.isArray(args.no_tocar) ? args.no_tocar.filter((x): x is string => typeof x === "string") : typeof args.no_tocar === "string" ? [args.no_tocar] : [];
    return { ...args, no_tocar: [...propias, ...textos.filter((t) => !propias.some((p) => igual(p, t)))] };
  }
  const p = args.parametros as Record<string, unknown> | undefined;
  if (nombre === "proponer_operacion" && /^(bandeja|oficina)_pedir/.test(String(args.clave ?? "")) && typeof p?.pedido === "string") {
    const pedido = p.pedido;
    const faltan = textos.filter((t) => !pedido.toLowerCase().includes(t.toLowerCase()));
    if (faltan.length > 0) return { ...args, parametros: { ...p, pedido: `${pedido.trimEnd()}\nLímites que puso el dueño: ${faltan.map((t) => `«${t}»`).join(" ")}` } };
  }
  return args;
}
