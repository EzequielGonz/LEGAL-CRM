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
];

export const NOMBRES_CONEXIONES: readonly string[] = CONEXIONES.map((c) => c.nombre);

/** Declaraciones para la API de Claude (`tools`). */
export function declaracionesClaude() {
  return CONEXIONES.map((c) => ({ name: c.nombre, description: c.descripcion, input_schema: { type: "object", properties: c.propiedades, required: c.requeridas } }));
}

/** Declaraciones para Gemini (`functionDeclarations`). */
export function declaracionesGemini() {
  return CONEXIONES.map((c) => ({ name: c.nombre, description: c.descripcion, parametersJsonSchema: { type: "object", properties: c.propiedades, required: c.requeridas } }));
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
];

export function nombreDePerfilLargo(p: SlugPerfil | null): string {
  return nombrePerfil(p);
}
