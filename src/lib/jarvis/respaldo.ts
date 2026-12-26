/**
 * Jarvis con Claude de respaldo y agente barato (20/12, ORDENES 19 y pedido del dueño del 20/12).
 * Funciones puras, sin red:
 *  - cuándo Gemini falló de una forma que justifica probar con Claude (402, 429, 5xx, tiempo agotado);
 *  - si se puede usar Claude de respaldo (clave, tope mensual de Claude, sin acciones ya guardadas);
 *  - el modelo más barato de la lista (Haiku);
 *  - el interruptor «Agente barato» y qué preguntas cuentan como sencillas.
 */
import { debeProbarClaude } from "@/lib/ai-agent/reintento";
import { esFaltaDeCreditoGemini } from "@/lib/ia/credito";
import type { OpcionModelo } from "@/lib/claude/modelos";
import { leerIntencion } from "@/lib/jarvis/intencion";

/** «tope» y «sin_clave» se saben antes de llamar (25/12, plan página 19): también se prueba el otro proveedor. */
export type CausaRespaldo = "sin_credito" | "limite" | "caida" | "tiempo" | "tope" | "sin_clave";

/** Por qué falló Gemini, si vale la pena probar con Claude; null si no (un 400 común, por ejemplo). Pura. */
export function causaDeRespaldo(err: unknown): CausaRespaldo | null {
  const e: any = err;
  if (e?.name === "TopeDeGastoError") return "tope";
  const texto = `${e?.name ?? ""} ${e?.message ?? ""}`;
  const esTiempo = /JarvisSinTiempoError|TiempoAgotadoError|AbortError|tiempo agotado|timed? ?out|ETIMEDOUT|deadline|sin tiempo/i.test(texto);
  // El tiempo agotado de Jarvis («se quedó sin tiempo») no lo reconoce debeProbarClaude: se suma acá.
  if (!debeProbarClaude(err) && !esTiempo) return null;
  if (esFaltaDeCreditoGemini(err)) return "sin_credito";
  const status = Number(e?.status ?? e?.code ?? e?.response?.status);
  if (status === 429 || /RESOURCE_EXHAUSTED/i.test(String(e?.message ?? ""))) return "limite";
  if (esTiempo) return "tiempo";
  return "caida";
}

export const MARGEN_MINIMO_RESPALDO_MS = 8_000;

export interface EntradaRespaldo {
  causa: CausaRespaldo | null;
  /** Ya respondía Claude (interruptor «Usar Claude» o agente barato): no hay segundo respaldo. */
  yaEsClaude: boolean;
  hayClave: boolean;
  /** Tope mensual de Claude (el mismo de /claude): null si no se pudo medir. */
  tope: { bloquea: boolean; motivo: string } | null;
  /** Jarvis ya guardó propuestas o borradores antes del corte: repetir el turno los duplicaría. */
  hayGuardado: boolean;
  /** Tiempo que queda de la ruta. */
  restanteMs: number;
}

export type DecisionRespaldo = { usar: true; causa: CausaRespaldo } | { usar: false; motivo: string };

/** ¿Se repite el turno con Claude? Si no, devuelve el motivo (para el registro, no para la persona). Pura. */
export function decidirRespaldo(e: EntradaRespaldo): DecisionRespaldo {
  if (!e.causa) return { usar: false, motivo: "el error no justifica el respaldo" };
  if (e.yaEsClaude) return { usar: false, motivo: "ya respondía Claude" };
  if (!e.hayClave) return { usar: false, motivo: "falta la clave de Claude" };
  if (!e.tope) return { usar: false, motivo: "no se pudo medir el tope de Claude" };
  if (e.tope.bloquea) return { usar: false, motivo: e.tope.motivo };
  if (e.hayGuardado) return { usar: false, motivo: "ya había propuestas guardadas" };
  if (e.restanteMs < MARGEN_MINIMO_RESPALDO_MS) return { usar: false, motivo: "no queda tiempo" };
  return { usar: true, causa: e.causa };
}

/**
 * 20/12 (revisión): si el respaldo no corrió porque el tope de Claude está alcanzado (o no se pudo medir), la
 * respuesta lo dice en vez de quedar solo el error de Gemini. Null en cualquier otro caso. Pura.
 */
export function avisoRespaldoFrenado(e: EntradaRespaldo): string | null {
  if (!e.causa || e.yaEsClaude || !e.hayClave || !e.tope?.bloquea) return null;
  const motivo = e.tope.motivo.trim() || "su tope del mes está alcanzado.";
  return `Claude de respaldo no se usó, para no gastar por encima de su tope: ${motivo}`;
}

const TEXTO_CAUSA: Record<CausaRespaldo, string> = {
  sin_credito: "Gemini no tiene crédito",
  limite: "Gemini estaba saturado",
  caida: "Gemini no respondió",
  tiempo: "Gemini tardó demasiado",
  tope: "Gemini llegó a su tope de gasto",
  sin_clave: "Falta la clave de Gemini",
};

/** Aviso corto para la respuesta. Pura. */
export function avisoRespaldo(causa: CausaRespaldo): string {
  return `${TEXTO_CAUSA[causa]}: respondió Claude de respaldo.`;
}

/** Etiqueta para el registro de uso (claude_gasto.error) y la bitácora. Pura. */
export function etiquetaUsoRespaldo(causa: CausaRespaldo): string {
  return `respaldo de Gemini (${causa})`;
}
export const ETIQUETA_USO_BARATO = "agente barato";

/**
 * Auditoría ola 1: si respondía el agente barato (Haiku) y falló (429, 529, tiempo agotado…), el turno se repite una
 * vez con Gemini, como promete el interruptor («si no se puede, sigue Gemini»). No se repite con el respaldo de
 * Claude ya en uso ni si Jarvis guardó propuestas o borradores antes del corte (se duplicarían). Pura.
 */
export function caeAGeminiTrasBarato(e: { etiqueta: string | null; respaldoUsado: boolean; hayGuardado: boolean }): boolean {
  return e.etiqueta === ETIQUETA_USO_BARATO && !e.respaldoUsado && !e.hayGuardado;
}

/** El modelo Haiku más nuevo de la lista; si no hay, el de menor precio de salida. Null con la lista vacía. Pura. */
export function elegirModeloBarato(modelos: readonly OpcionModelo[]): OpcionModelo | null {
  if (modelos.length === 0) return null;
  const haikus = modelos.filter((m) => m.linea === "haiku");
  if (haikus.length > 0) return haikus[0]; // la API los devuelve del más nuevo al más viejo
  return [...modelos].sort((a, b) => a.precio.salidaMillon - b.precio.salidaMillon)[0];
}

// ---------------------------------------------------------------------------
// Agente barato
// ---------------------------------------------------------------------------

export const GALLETA_BARATO = "ia_barato_jarvis";
export const LARGO_MAXIMO_SENCILLA = 160;

/** Lee el interruptor desde el cuerpo (`barato: true`) o la galleta; todo lo raro es apagado. Pura. */
export function leerPedidoBarato(cuerpo: unknown, cookie: string | null | undefined): boolean {
  const v = cuerpo && typeof cuerpo === "object" ? (cuerpo as Record<string, unknown>).barato : undefined;
  if (v === true || v === false) return v;
  if (!cookie) return false;
  for (const parte of cookie.split(";")) {
    const [k, ...resto] = parte.trim().split("=");
    if (k === GALLETA_BARATO) return resto.join("=") === "1";
  }
  return false;
}

/**
 * Lo que muestra el interruptor en la pantalla, con el mismo criterio que el servidor: lo guardado en este navegador
 * y, si no hay nada (o no se pudo leer), la galleta. Así la pantalla no dice «Apagado» mientras el servidor usa Haiku. Pura.
 */
export function preferenciaBarato(valorLocal: string | null | undefined, cookie: string | null | undefined): boolean {
  if (valorLocal === "1") return true;
  if (valorLocal === "0") return false;
  return leerPedidoBarato(undefined, cookie);
}

/** Valor de la galleta. Pura. */
export function valorGalletaBarato(prendido: boolean): string {
  return prendido ? "1" : "0";
}

// Pedidos de acción o de cambio (voseo e infinitivo): esos van siempre al modelo completo.
const PEDIDO_DE_ACCION =
  /(?<![\p{L}])(cre[aá](r|me)?|arm[aá](r|me)?|cambi[aá](r|me)?|paus[aá](r|me)?|lanz[aá](r|me)?|(re|des)?activ[aá](r|me)?|apag[aá](r|me)?|prend[eé](r|me)?|encend[eé](r|me)?|(des)?habilit[aá](r|me)?|archiv[aá](r|me)?|asign[aá](r|me)?|deriv[aá](r|me)?|ejecut[aá](r|me)?|mov[eé](r|me)?|movés|fren[aá](r|me)?|cancel[aá](r|me)?|sac[aá](r|me)?|quit[aá](r|me)?|conect[aá](r|me)?|desconect[aá](r|me)?|borr[aá](r)?|elimin[aá](r)?|program[aá](r|me)?|mand[aá](r|me)?|envi[aá](r|me)?|public[aá](r|me)?|agreg[aá](r|me)?|modific[aá](r|me)?|edit[aá](r|me)?|configur[aá](r|me)?|propon[eé](r|me)?|import[aá](r|me)?|cargá|cargar|guard[aá](r|me)?|actualiz[aá](r|me)?|reprogram[aá](r|me)?|aprob[aá](r|me)?|confirm[aá](r|me)?|respond[eé](le)?|escrib[ií](le|r)?|redact[aá](r|me)?|gener[aá](r|me)?|campa[ñn]a|plantilla|c[oó]digo|program[aá]|agend[aá](r|me)?|anot[aá](r|me)?|recordame|recordar)(?![\p{L}])/iu;
// Auditoría ola 1: solo cuenta como sencilla una pregunta (con signo, o que empieza con una palabra de pregunta).
// Lo demás —una orden con un verbo que la lista no tiene, por ejemplo— va al modelo completo.
const ES_PREGUNTA =
  /^¿|\?\s*$|^(qu[eé]|cu[aá]nt[oa]s?|cu[aá]l(es)?|c[oó]mo|d[oó]nde|cu[aá]ndo|qui[eé]n(es)?|hay|hubo|tengo|tenemos|ten[eé]s|est[aá]n?|sigue|siguen|ya)(?![\p{L}])/iu;
const PIDE_ANALISIS = /(?<![\p{L}])(analiz[aá]|compar[aá]|resum[ií]|explic[aá]|por qu[eé]|estrategia|plan\b|informe|reporte)/iu;

export interface OpcionesSencilla {
  /** Imágenes, PDF o planillas adjuntas. */
  adjuntos?: number;
}

/**
 * ¿Es una pregunta sencilla? Una pregunta corta (hasta 160 caracteres), de una sola línea, sin adjuntos y sin pedido
 * de acción ni de análisis. Ante la duda, no: va al modelo completo. Pura.
 */
export function esTareaSencilla(texto: unknown, o: OpcionesSencilla = {}): boolean {
  if (typeof texto !== "string") return false;
  const t = texto.trim();
  if (!t || t.length > LARGO_MAXIMO_SENCILLA) return false;
  if (/\n/.test(t)) return false;
  if ((o.adjuntos ?? 0) > 0) return false;
  if (!ES_PREGUNTA.test(t)) return false;
  // 25/12 (JAR-5): «¿Podés reanudar los envíos?» pide un cambio aunque venga como pregunta.
  const i = leerIntencion(t);
  if (i.tipo !== "lectura" || i.prohibidas.length > 0) return false;
  if (PEDIDO_DE_ACCION.test(t) || PIDE_ANALISIS.test(t)) return false;
  return true;
}
