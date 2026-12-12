/**
 * Modelos de Claude para los selectores (11/12, ORDENES 19). Pura.
 *
 * La lista se pide en vivo a la API de modelos de Anthropic (nunca se escribe
 * a mano un identificador). De cada modelo se leen sus capacidades: qué
 * niveles de esfuerzo acepta y si piensa de forma adaptativa. El modelo por
 * defecto sale de la variable opcional ANTHROPIC_MODELO_PREDETERMINADO o, si no
 * está, es el primero de la lista (la API los devuelve del más nuevo al más viejo).
 */
import { lineaDeModelo, precioDeModelo, type LineaClaude, type PrecioClaude } from "./precios";

export type Esfuerzo = "low" | "medium" | "high" | "xhigh" | "max";
export const ESFUERZOS: readonly Esfuerzo[] = ["low", "medium", "high", "xhigh", "max"];
export const NOMBRE_ESFUERZO: Record<Esfuerzo, string> = { low: "Bajo", medium: "Medio", high: "Alto", xhigh: "Muy alto", max: "Máximo" };

export interface OpcionModelo {
  id: string;
  nombre: string;
  linea: LineaClaude | null;
  /** Niveles de esfuerzo que acepta (vacío: no se manda esfuerzo). */
  esfuerzos: Esfuerzo[];
  /** Acepta pensamiento adaptativo (el modelo decide cuánto pensar). */
  pensamientoAdaptativo: boolean;
  /** Máximo de `max_tokens` que acepta (null si la API no lo informa). */
  maxSalida: number | null;
  /** Ventana de contexto (null si la API no la informa). */
  contexto: number | null;
  imagenes: boolean;
  pdf: boolean;
  precio: PrecioClaude;
}

const soportado = (v: unknown) => !!(v && typeof v === "object" && (v as any).supported === true);
const entero = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.round(v) : null);

/** Convierte un modelo crudo de la API en una opción del selector; null si no sirve o está retirado. Pura. */
export function normalizarModelo(crudo: unknown): OpcionModelo | null {
  if (!crudo || typeof crudo !== "object") return null;
  const m = crudo as Record<string, any>;
  const id = typeof m.id === "string" ? m.id.trim() : "";
  if (!id) return null;
  // Solo los activos: los «deprecated» están cerrados a usuarios nuevos y los «retired» ya no responden.
  if (m.lifecycle && m.lifecycle !== "active") return null;
  const nombre = typeof m.display_name === "string" && m.display_name.trim() ? m.display_name.trim() : id;
  const cap = (m.capabilities ?? null) as Record<string, any> | null;
  const esfuerzos = cap?.effort && soportado(cap.effort) ? ESFUERZOS.filter((e) => soportado(cap.effort[e])) : [];
  const linea = lineaDeModelo(m.line, nombre);
  return {
    id,
    nombre,
    linea,
    esfuerzos,
    pensamientoAdaptativo: soportado(cap?.thinking?.types?.adaptive),
    maxSalida: entero(m.max_tokens),
    contexto: entero(m.max_input_tokens),
    // Sin capacidades informadas se asume texto solo (no se mandan adjuntos que podrían dar 400).
    imagenes: soportado(cap?.image_input),
    pdf: soportado(cap?.pdf_input),
    precio: precioDeModelo(linea, nombre),
  };
}

/** Normaliza la lista completa, sin repetidos y en el orden de la API. Pura. */
export function normalizarModelos(crudos: unknown[]): OpcionModelo[] {
  const vistos = new Set<string>();
  const out: OpcionModelo[] = [];
  for (const c of crudos ?? []) {
    const o = normalizarModelo(c);
    if (!o || vistos.has(o.id)) continue;
    vistos.add(o.id);
    out.push(o);
  }
  return out;
}

/**
 * El modelo a usar: el pedido si está en la lista; si no, el de la variable
 * de entorno si está en la lista; si no, el primero. Null con la lista vacía. Pura.
 */
export function elegirModelo(opciones: OpcionModelo[], pedido?: string | null, predeterminado?: string | null): OpcionModelo | null {
  const buscar = (id?: string | null) => (id ? opciones.find((o) => o.id === id.trim()) ?? null : null);
  return buscar(pedido) ?? buscar(predeterminado) ?? opciones[0] ?? null;
}

/** Lee un esfuerzo de la entrada; null es «automático» (lo decide el modelo). Pura. */
export function leerEsfuerzo(v: unknown): Esfuerzo | null {
  return typeof v === "string" && (ESFUERZOS as readonly string[]).includes(v) ? (v as Esfuerzo) : null;
}

/** El esfuerzo que se manda: el pedido solo si el modelo lo acepta; si no, ninguno (el del modelo). Pura. */
export function esfuerzoParaModelo(opcion: OpcionModelo, pedido: Esfuerzo | null): Esfuerzo | null {
  return pedido && opcion.esfuerzos.includes(pedido) ? pedido : null;
}

/**
 * «Pensar más»: sube el esfuerzo a «alto» (o al más alto que acepte el modelo)
 * si el elegido es menor; nunca baja el que ya eligió el dueño. Sin interruptor
 * queda el esfuerzo elegido. Los modelos sin niveles de esfuerzo no cambian. Pura.
 */
export function esfuerzoConPensar(opcion: OpcionModelo, esfuerzo: Esfuerzo | null, pensarMas: boolean): Esfuerzo | null {
  const base = esfuerzoParaModelo(opcion, esfuerzo);
  if (!pensarMas || opcion.esfuerzos.length === 0) return base;
  const orden = (e: Esfuerzo) => ESFUERZOS.indexOf(e);
  const objetivo = opcion.esfuerzos.includes("high") ? "high" : opcion.esfuerzos.reduce((a, b) => (orden(b) > orden(a) ? b : a));
  return base && orden(base) >= orden(objetivo) ? base : objetivo;
}

/** El modelo más barato de la lista (para los títulos automáticos); null con la lista vacía. Pura. */
export function modeloMasBarato(opciones: OpcionModelo[]): OpcionModelo | null {
  return opciones.reduce<OpcionModelo | null>((mejor, o) => {
    if (!mejor) return o;
    const a = o.precio.salidaMillon + o.precio.entradaMillon;
    const b = mejor.precio.salidaMillon + mejor.precio.entradaMillon;
    return a < b ? o : mejor;
  }, null);
}

/**
 * Parámetros de pensamiento y esfuerzo de un pedido a la API, según lo que el
 * modelo acepta. El pensamiento va adaptativo con resumen visible (así el chat
 * muestra qué está pensando); el esfuerzo va dentro de `output_config`. Pura.
 */
export function parametrosDeModelo(
  opcion: OpcionModelo,
  esfuerzo: Esfuerzo | null,
  objetivoSalida: number
): { max_tokens: number; thinking?: { type: "adaptive"; display: "summarized" }; output_config?: { effort: Esfuerzo } } {
  const tope = opcion.maxSalida ?? objetivoSalida;
  const e = esfuerzoParaModelo(opcion, esfuerzo);
  return {
    max_tokens: Math.max(1024, Math.min(objetivoSalida, tope)),
    ...(opcion.pensamientoAdaptativo ? { thinking: { type: "adaptive" as const, display: "summarized" as const } } : {}),
    ...(e ? { output_config: { effort: e } } : {}),
  };
}

/** Lo que viaja al navegador (sin nada que no haga falta para elegir). Pura. */
export function opcionParaPantalla(o: OpcionModelo) {
  return { id: o.id, nombre: o.nombre, esfuerzos: o.esfuerzos, imagenes: o.imagenes, pdf: o.pdf, pensamiento: o.pensamientoAdaptativo, precioEntradaMillon: o.precio.entradaMillon, precioSalidaMillon: o.precio.salidaMillon, precioEstimado: o.precio.estimado };
}
export type OpcionModeloPantalla = ReturnType<typeof opcionParaPantalla>;

/** El más nuevo de una familia (la Models API lista primero los más nuevos). Null si no hay de esa familia. Pura. */
export function masNuevoDeLinea(opciones: OpcionModelo[], linea: LineaClaude): OpcionModelo | null {
  return opciones.find((o) => o.linea === linea) ?? null;
}

/**
 * Predeterminado equilibrado (11/12, pedido del dueño: que no arranque en el
 * más caro). Manda la variable de entorno si está en la lista; si no, el más
 * nuevo de la familia pedida (Sonnet para el chat, Opus para el agente); si no
 * hay de esa familia, el más barato. Sin identificadores fijos. Pura.
 */
export function modeloEquilibrado(opciones: OpcionModelo[], linea: LineaClaude, predeterminado?: string | null): OpcionModelo | null {
  const delEntorno = predeterminado ? opciones.find((o) => o.id === predeterminado.trim()) ?? null : null;
  return delEntorno ?? masNuevoDeLinea(opciones, linea) ?? modeloMasBarato(opciones);
}
