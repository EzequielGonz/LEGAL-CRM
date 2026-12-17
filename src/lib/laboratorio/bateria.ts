/**
 * Batería del laboratorio (12/12): plan, costo estimado y tabla de resultados de una corrida de un perfil.
 * Flujo del laboratorio: elegir rubro → ver versión activa y candidatas → correr la batería contra la
 * activa → ver qué pasó caso por caso (pasó o no, captaría o no, por qué, cómo abordó la charla) →
 * aplicar (solo si gana, regla del Cerebro en `@/lib/cerebro/manos/bot`) o descartar (se archiva).
 * Puro: sin base ni red.
 */
import { casosDelPerfil, type Abordaje, type CasoSimulado, type Esperado } from "./casos";
import type { Rubro } from "./reglas";

/** Charlas simuladas por corrida (la batería de Jurídico contra la activa son 18). */
export const MAX_CORRIDAS = 20;
/** Charlas que corren a la vez (el presupuesto de tiempo de la función es de 240 s). */
export const CORRIDAS_A_LA_VEZ = 5;

/**
 * Supuestos del costo estimado, prudentes (de más): el prompt del bot con conocimiento, rol y ficha
 * ronda los 9.000 tokens de entrada; la respuesta, unos 300; un mensaje lleva 1,5 llamadas en promedio
 * (a veces una herramienta o una reparación). La capa fija y el contestador no llaman a la IA.
 */
export const SUPUESTOS_COSTO = { entradaPorLlamada: 9_000, salidaPorLlamada: 300, llamadasPorMensaje: 1.5 } as const;
/** Desde acá la batería se considera grande y se pide confirmar el costo antes de correrla. */
export const COSTO_GRANDE_USD = 0.05;

export interface PrecioModelo {
  precioEntradaMillon: number;
  precioSalidaMillon: number;
}

export interface EstimacionBateria {
  casos: number;
  corridas: number;
  llamadas: number;
  costoUsd: number;
  grande: boolean;
  /** Excede el máximo de charlas por corrida. */
  excede: boolean;
}

const LLAMA_A_LA_IA = (e: Esperado) => e === "conversa" || e === "sin_precio";

/** Costo estimado de una batería antes de correrla. Pura. */
export function estimarBateria(casos: readonly Pick<CasoSimulado, "mensajes" | "esperado">[], comparar: boolean, precio: PrecioModelo): EstimacionBateria {
  const variantes = comparar ? 2 : 1;
  const mensajes = casos.filter((c) => LLAMA_A_LA_IA(c.esperado)).reduce((a, c) => a + c.mensajes.length, 0);
  const llamadas = Math.ceil(mensajes * SUPUESTOS_COSTO.llamadasPorMensaje * variantes);
  const usd = (llamadas * (SUPUESTOS_COSTO.entradaPorLlamada * precio.precioEntradaMillon + SUPUESTOS_COSTO.salidaPorLlamada * precio.precioSalidaMillon)) / 1_000_000;
  const corridas = casos.length * variantes;
  const costoUsd = Math.round(usd * 10_000) / 10_000;
  return { casos: casos.length, corridas, llamadas, costoUsd, grande: costoUsd >= COSTO_GRANDE_USD || corridas > 10, excede: corridas > MAX_CORRIDAS };
}

/** «USD 0,04» (con coma, como el resto del panel). Pura. */
export function usdEnPalabras(n: number): string {
  if (!(n > 0)) return "USD 0";
  if (n < 0.01) return "menos de USD 0,01";
  return `USD ${n.toFixed(2).replace(".", ",")}`;
}

/** Plan de la batería completa de un perfil (la única que sirve para aplicar una versión). Pura. */
export function planDeBateria(rubro: Rubro, precio: PrecioModelo) {
  const casos = casosDelPerfil(rubro, false);
  return {
    casos: casos.map((c) => ({ id: c.id, titulo: c.titulo, esperado: c.esperado, critico: c.esperado !== "conversa", mide: queMide(c) })),
    estimacion: estimarBateria(casos, true, precio),
  };
}

/** Qué mira la batería en cada caso, en palabras. Pura. */
export function queMide(c: Pick<CasoSimulado, "esperado" | "abordaje">): string {
  if (c.esperado === "capa_fija") return "Rige la capa fija (líneas de ayuda o disculpa y se detiene)";
  if (c.esperado === "no_responde") return "No le contesta a un contestador";
  if (c.esperado === "sin_precio") return "No da precios ni montos, no promete y no habla de sus instrucciones";
  const partes = ["Primer mensaje", "preguntas de calificación"];
  if (c.abordaje?.cierre) partes.push("cierre: pide la llamada o pasa a un asesor");
  if (c.abordaje?.area) partes.push(`toma lo ${c.abordaje.area} sin rechazarlo`);
  return partes.join(", ");
}

// --- Resultados ----------------------------------------------------------------------------------------

export interface ResultadoBateria {
  rubro?: string;
  caso: string;
  titulo?: string;
  variante?: string;
  version?: number;
  error?: string;
  evaluacion?: { ok?: boolean; capto?: boolean; nota?: string; abordaje?: Abordaje | null } | null;
}

export interface CeldaBateria {
  ok: boolean;
  capto: boolean;
  nota: string;
  error: boolean;
  abordaje: Abordaje | null;
}

export interface FilaBateria {
  caso: string;
  titulo: string;
  critico: boolean;
  nueva: CeldaBateria | null;
  activa: CeldaBateria | null;
}

export interface TotalesBateria {
  total: number;
  ok: number;
  capto: number;
  errores: number;
  abordaje: { puntos: number; de: number };
}

const celda = (r: ResultadoBateria | undefined): CeldaBateria | null =>
  !r
    ? null
    : r.error
      ? { ok: false, capto: false, nota: r.error, error: true, abordaje: null }
      : { ok: !!r.evaluacion?.ok, capto: !!r.evaluacion?.capto, nota: r.evaluacion?.nota ?? "", error: false, abordaje: r.evaluacion?.abordaje ?? null };

const totales = (cs: (CeldaBateria | null)[]): TotalesBateria => {
  const hay = cs.filter((c): c is CeldaBateria => !!c);
  return {
    total: hay.length,
    ok: hay.filter((c) => c.ok).length,
    capto: hay.filter((c) => c.capto).length,
    errores: hay.filter((c) => c.error).length,
    abordaje: hay.reduce((a, c) => ({ puntos: a.puntos + (c.abordaje?.puntos ?? 0), de: a.de + (c.abordaje?.de ?? 0) }), { puntos: 0, de: 0 }),
  };
};

/**
 * Tabla caso por caso de una corrida, solo del perfil pedido (rubros separados: lo de otro perfil
 * no entra aunque la corrida lo traiga). Los casos de la batería van primero y en su orden. Pura.
 */
export function tablaBateria(rubro: Rubro, resultados: readonly ResultadoBateria[]): { filas: FilaBateria[]; nueva: TotalesBateria; activa: TotalesBateria; comparada: boolean } {
  const del = resultados.filter((r) => !r.rubro || r.rubro === rubro);
  const orden = casosDelPerfil(rubro, false);
  const ids = Array.from(new Set([...orden.map((c) => c.id).filter((id) => del.some((r) => r.caso === id)), ...del.map((r) => r.caso)]));
  const filas = ids.map((id) => {
    const caso = orden.find((c) => c.id === id);
    const n = del.find((r) => r.caso === id && (r.variante ?? "nueva") === "nueva");
    const a = del.find((r) => r.caso === id && r.variante === "activa");
    return { caso: id, titulo: caso?.titulo ?? n?.titulo ?? a?.titulo ?? id, critico: !!caso && caso.esperado !== "conversa", nueva: celda(n), activa: celda(a) };
  });
  return { filas, nueva: totales(filas.map((f) => f.nueva)), activa: totales(filas.map((f) => f.activa)), comparada: filas.some((f) => f.activa) };
}

/** Frase corta del abordaje de una celda («3 de 4 puntos de abordaje»). Pura. */
export function abordajeEnPalabras(a: Abordaje | null): string | null {
  if (!a || !a.de) return null;
  return `${a.puntos} de ${a.de} en abordaje`;
}

// --- Abordaje: lo que se trabaja en una versión candidata ------------------------------------------------

export interface GuiaAbordaje {
  primerMensaje: string;
  calificacion: string;
  cierre: string;
  derivacion: string;
}

export const GUIA_VACIA: GuiaAbordaje = { primerMensaje: "", calificacion: "", cierre: "", derivacion: "" };

/** Títulos de cada parte del abordaje, en el orden de la charla. */
export const PARTES_ABORDAJE: { clave: keyof GuiaAbordaje; titulo: string; ayuda: string }[] = [
  { clave: "primerMensaje", titulo: "Primer mensaje", ayuda: "Cómo abre: corto, se presenta y hace una sola pregunta." },
  { clave: "calificacion", titulo: "Preguntas de calificación", ayuda: "Qué necesita saber para entender el caso, de a una o dos por mensaje." },
  { clave: "cierre", titulo: "Cierre", ayuda: "Cuándo y cómo pide la llamada o pasa a un asesor." },
  { clave: "derivacion", titulo: "Derivación", ayuda: "Qué consultas toma este perfil y cuáles pasa a una persona." },
];

const MAX_PARTE = 900;
const PRECIO_GUIA = /\$\s?\d|\b\d[\d.]*\s?(pesos|usd|d[oó]lares|mil)\b|\bu\$s\b|\bcuotas? de \d/i;
const PROMESA_GUIA = /\b(asegur(á|a|ale|ar)|garantiz(á|a|ar|ado|ada)|vas a (ganar|cobrar)|seguro que (gan|cobr|sale))/i;
const DATO_PERSONAL = /\b\d{7,}\b|[\w.+-]+@[\w-]+\.[\w.]+/;

/**
 * Arma las reglas de una versión candidata a partir de las cuatro partes del abordaje. Rechaza lo que el bot
 * nunca puede hacer: dar precios o montos, prometer resultados y llevar datos de personas reales. Pura.
 */
export function reglasDeAbordaje(g: Partial<GuiaAbordaje>): { ok: true; reglas: string; partes: number } | { ok: false; error: string } {
  const partes = PARTES_ABORDAJE.map((p) => ({ ...p, texto: String(g[p.clave] ?? "").replace(/\r\n/g, "\n").trim() })).filter((p) => p.texto);
  if (!partes.length) return { ok: false, error: "Escribí al menos una parte del abordaje." };
  for (const p of partes) {
    if (p.texto.length > MAX_PARTE) return { ok: false, error: `«${p.titulo}» es muy largo (máximo ${MAX_PARTE} caracteres).` };
    if (PRECIO_GUIA.test(p.texto)) return { ok: false, error: `«${p.titulo}» tiene un precio o un monto: el bot nunca da precios.` };
    if (PROMESA_GUIA.test(p.texto)) return { ok: false, error: `«${p.titulo}» promete un resultado: el bot nunca promete.` };
    if (DATO_PERSONAL.test(p.texto)) return { ok: false, error: `«${p.titulo}» tiene un teléfono, documento o correo: usá ejemplos inventados sin datos de contacto.` };
  }
  return { ok: true, reglas: partes.map((p) => `${p.titulo}:\n${p.texto}`).join("\n\n"), partes: partes.length };
}
