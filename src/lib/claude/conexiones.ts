/**
 * Conexiones del chat Claude con el panel (11/12, orden 19 ampliada). Pura: declaraciones de
 * herramientas de SOLO LECTURA, sus etiquetas («Consultó: Chats de VITA») y la salida segura.
 * La ejecución (con la base) está en conexiones-servidor.ts.
 */
import { SLUGS_PERFIL, esSlugPerfil, marcaDe, type SlugPerfil } from "@/lib/marca";

/** Clave del selector para Gemini (no es un identificador de modelo: el modelo real lo elige el panel). */
export const ID_GEMINI = "gemini";
export const esGemini = (id: unknown): boolean => id === ID_GEMINI;

interface Conexion {
  nombre: string;
  descripcion: string;
  propiedades: Record<string, unknown>;
  requeridas: string[];
  /** Cuánto del perfil necesita: «perfil» obligatorio, «opcional» o «ninguno». */
  perfil: "obligatorio" | "opcional" | "ninguno";
  etiqueta: (perfil: SlugPerfil | null) => string;
}

const PERFIL = { type: "string", enum: [...SLUGS_PERFIL], description: "Perfil (rubro): juridico, coberturas_medicas, agencia_0km o marketing. Cada consulta es de uno solo." };
const nombrePerfil = (p: SlugPerfil | null) => (p ? marcaDe(p).nombre : "el panel");
const corto = (p: SlugPerfil | null) => (p ? marcaDe(p).nombre.replace(/^Estudio Jurídico /, "").replace(/^Kocos /, "") : "");

export const CONEXIONES: readonly Conexion[] = [
  {
    nombre: "cifras_del_perfil",
    descripcion: "Cifras actuales de un perfil: captados, captados sin derivar, personas que esperan respuesta, en conversación, seguimiento, perdidos, campañas y publicaciones programadas. Solo lectura.",
    propiedades: { perfil: PERFIL },
    requeridas: ["perfil"],
    perfil: "obligatorio",
    etiqueta: (p) => `Cifras de ${corto(p)}`,
  },
  {
    nombre: "chats_que_esperan",
    descripcion: "Personas de un perfil que esperan respuesta (la misma lista que «Responder a N personas» de Hoy), con nombre reducido, desde cuándo y por qué. Teléfonos y datos personales vienen tapados. Solo lectura.",
    propiedades: { perfil: PERFIL },
    requeridas: ["perfil"],
    perfil: "obligatorio",
    etiqueta: (p) => `Chats de ${corto(p)}`,
  },
  {
    nombre: "captados_del_perfil",
    descripcion: "Últimos captados de un perfil (nombre reducido, fecha, si ya se derivó y próxima cita). Solo lectura.",
    propiedades: { perfil: PERFIL, solo_sin_derivar: { type: "boolean", description: "true para ver solo los que falta derivar" }, limite: { type: "integer", description: "Cantidad (1 a 20)" } },
    requeridas: ["perfil"],
    perfil: "obligatorio",
    etiqueta: (p) => `Captados de ${corto(p)}`,
  },
  {
    nombre: "campanas_del_perfil",
    descripcion: "Campañas de un perfil con su estado y, si están pausadas, el motivo. Solo lectura.",
    propiedades: { perfil: PERFIL },
    requeridas: ["perfil"],
    perfil: "obligatorio",
    etiqueta: (p) => `Campañas de ${corto(p)}`,
  },
  {
    nombre: "salud_del_bot",
    descripcion: "Puntaje (0 a 100) del bot de un perfil con resultados reales, sus componentes y qué conviene mejorar. Solo lectura.",
    propiedades: { perfil: PERFIL },
    requeridas: ["perfil"],
    perfil: "obligatorio",
    etiqueta: (p) => `Salud del bot de ${corto(p)}`,
  },
  {
    nombre: "memoria_del_cerebro",
    descripcion: "Busca en la memoria del Cerebro: órdenes de los dueños, reglas, estado verificado, pendientes, bitácora y lo que se le enseñó. Con perfil, solo lo de ese rubro y lo general. Solo lectura.",
    propiedades: { pregunta: { type: "string", description: "Qué querés saber, en palabras simples" }, perfil: PERFIL },
    requeridas: ["pregunta"],
    perfil: "opcional",
    etiqueta: (p) => (p ? `Cerebro (${corto(p)})` : "Memoria del Cerebro"),
  },
  {
    nombre: "mapa_del_codigo",
    descripcion: "Busca en el mapa del código del panel: pantallas, archivos y documentos, con la ruta y la línea. Solo lectura.",
    propiedades: { consulta: { type: "string", description: "Qué buscar (nombre de pantalla, función o tema)" } },
    requeridas: ["consulta"],
    perfil: "ninguno",
    etiqueta: () => "Mapa del código",
  },
  {
    nombre: "bitacora_del_cerebro",
    descripcion: "Últimas anotaciones de la bitácora común del Cerebro: qué hizo cada pieza del panel (bots, Jarvis, Oficina, Claude Code, este chat), qué aprendió y qué quedó pendiente. Con perfil, solo ese rubro y lo general. Solo lectura.",
    propiedades: { perfil: PERFIL, limite: { type: "integer", description: "Cantidad (1 a 20, por defecto 10)" } },
    requeridas: [],
    perfil: "opcional",
    etiqueta: (p) => (p ? `Bitácora (${corto(p)})` : "Bitácora del Cerebro"),
  },
  {
    nombre: "gasto_de_ia",
    descripcion: "Gasto de IA del mes: Gemini (bots y resto del panel, con el tope mensual y el de cada perfil por día), Claude (tope de USD 120) y lo que usó Gemini desde este chat. Sirve para saber si hay que cargar crédito o si algo está frenado por tope. Solo lectura.",
    propiedades: {},
    requeridas: [],
    perfil: "ninguno",
    etiqueta: () => "Gasto de IA",
  },
];

export const NOMBRES_CONEXIONES: readonly string[] = CONEXIONES.map((c) => c.nombre);

/**
 * Declaraciones para la API de Claude (`tools`). Con `streaming`, cada herramienta lleva
 * `eager_input_streaming` (la entrada llega mientras se genera); la entrada se valida igual
 * antes de ejecutar (`errorDeArgumentos`).
 */
export function declaracionesClaude(o: { streaming?: boolean } = {}) {
  return CONEXIONES.map((c) => ({ name: c.nombre, description: c.descripcion, input_schema: { type: "object", properties: c.propiedades, required: c.requeridas }, ...(o.streaming ? { eager_input_streaming: true } : {}) }));
}

/** Herramienta para que Claude le pase a Gemini una tarea liviana (modo «Claude + Gemini»). */
export const HERRAMIENTA_DELEGAR = "pedir_a_gemini";
/** Herramienta para proponer una anotación en el Cerebro que el dueño confirma con un botón. */
export const HERRAMIENTA_PROPONER = "proponer_anotacion";

export function declaracionesEspeciales(o: { delegar: boolean; proponer: boolean; streaming?: boolean }) {
  const eager = o.streaming ? { eager_input_streaming: true } : {};
  const lista: Record<string, unknown>[] = [];
  if (o.delegar)
    lista.push({
      name: HERRAMIENTA_DELEGAR,
      description:
        "Le pasa una tarea mecánica a Gemini Flash (rápido y barato) y devuelve su resultado para que vos lo revises: resumir un texto largo, clasificar una lista, extraer datos de una tabla o documento, traducir, escribir un primer borrador, o buscar datos del panel juntando varias consultas. No sirve para decidir ni para lo que podés contestar en pocas líneas.",
      input_schema: {
        type: "object",
        properties: {
          tarea: { type: "string", enum: ["resumir", "clasificar", "extraer", "traducir", "borrador", "buscar"], description: "Qué tipo de tarea es" },
          instrucciones: { type: "string", description: "Qué tiene que hacer exactamente y con qué formato devolverlo" },
          texto: { type: "string", description: "El material sobre el que trabaja (opcional; vacío para «buscar»)" },
        },
        required: ["tarea", "instrucciones"],
      },
      ...eager,
    });
  if (o.proponer)
    lista.push({
      name: HERRAMIENTA_PROPONER,
      description:
        "Propone dejar anotado en el Cerebro un aprendizaje o un pendiente que surgió en esta charla (por ejemplo, una decisión del dueño o algo a revisar). NO lo anota: el dueño ve un botón y lo confirma. Usala solo cuando valga la pena recordarlo en otras sesiones; nunca con datos personales.",
      input_schema: {
        type: "object",
        properties: {
          resumen: { type: "string", description: "Una línea: qué se va a anotar" },
          perfil: { ...PERFIL, description: "Perfil al que corresponde (omitilo si es general)" },
          que_aprendio: { type: "string", description: "El aprendizaje o la decisión, en una o dos frases" },
          pendiente: { type: "string", description: "Lo que queda por hacer, si hay" },
        },
        required: ["resumen"],
      },
      ...eager,
    });
  return lista;
}

/** Valida una propuesta de anotación. Pura. */
export function leerPropuestaAnotacion(v: unknown): { ok: true; resumen: string; rubro: SlugPerfil | null; queAprendio: string | null; pendiente: string | null } | { ok: false; error: string } {
  const x = (v ?? {}) as Record<string, unknown>;
  const txt = (k: string, max: number) => (typeof x[k] === "string" ? String(x[k]).trim().slice(0, max) : "");
  const resumen = txt("resumen", 200);
  if (!resumen) return { ok: false, error: "Falta el resumen." };
  const queAprendio = txt("que_aprendio", 600) || null;
  const pendiente = txt("pendiente", 400) || null;
  if (!queAprendio && !pendiente) return { ok: false, error: "Falta qué se aprendió o qué queda pendiente." };
  if (x.perfil !== undefined && x.perfil !== null && x.perfil !== "" && !perfilDeArgs(x)) return { ok: false, error: "Perfil no válido." };
  return { ok: true, resumen, rubro: perfilDeArgs(x), queAprendio, pendiente };
}

/** Declaraciones para Gemini (`functionDeclarations`). */
/** 12/12 (auditoría): Gemini no lee texto libre de las personas (puede traer domicilios u otros datos). */
export const FUERA_DE_GEMINI = new Set(["chats_que_esperan"]);

export function declaracionesGemini() {
  return CONEXIONES.filter((c) => !FUERA_DE_GEMINI.has(c.nombre)).map((c) => ({ name: c.nombre, description: c.descripcion, parametersJsonSchema: { type: "object", properties: c.propiedades, required: c.requeridas } }));
}

/** El perfil de los argumentos de una herramienta, o null si falta o no es válido. */
export function perfilDeArgs(args: unknown): SlugPerfil | null {
  const v = (args as any)?.perfil;
  return esSlugPerfil(v) ? v : null;
}

/** Etiqueta del chip «Consultó: …» para una herramienta y sus argumentos. */
export function etiquetaConsulta(nombre: string, args: unknown): string {
  const c = CONEXIONES.find((x) => x.nombre === nombre);
  return c ? c.etiqueta(perfilDeArgs(args)) : "Consulta del panel";
}

/** Valida los argumentos de una herramienta: devuelve el texto del error o null si están bien. */
export function errorDeArgumentos(nombre: string, args: unknown): string | null {
  const c = CONEXIONES.find((x) => x.nombre === nombre);
  if (!c) return "Herramienta desconocida.";
  if (c.perfil === "obligatorio" && !perfilDeArgs(args)) return "Falta el perfil: juridico, coberturas_medicas, agencia_0km o marketing.";
  if (c.perfil === "opcional" && (args as any)?.perfil !== undefined && !perfilDeArgs(args)) return "Perfil no válido.";
  for (const campo of c.requeridas) {
    if (campo === "perfil") continue;
    if (typeof (args as any)?.[campo] !== "string" || !String((args as any)[campo]).trim()) return `Falta «${campo}».`;
  }
  return null;
}

/** Sugerencias de qué preguntar cuando las conexiones están encendidas. */
export const PREGUNTAS_CON_CONEXIONES: readonly string[] = [
  "¿Cuántas personas esperan respuesta hoy en cada perfil?",
  "¿Qué captados de VITA faltan derivar?",
  "¿Cómo viene el bot de Coberturas médicas y qué mejorarías?",
  "¿Qué decidimos sobre las campañas en las últimas órdenes?",
  "¿Dónde está en el código la pantalla de Hoy?",
  "¿Cuánto llevamos gastado en Gemini y en Claude este mes?",
];

export function nombreDePerfilLargo(p: SlugPerfil | null): string {
  return nombrePerfil(p);
}
