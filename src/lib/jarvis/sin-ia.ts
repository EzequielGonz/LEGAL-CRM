/**
 * Jarvis sin IA (11/12). Funciones puras: sin base, sin red y sin reloj (el instante llega como dato).
 *
 * En producción Jarvis daba «tiempo agotado» al armar su respuesta y Gemini devuelve 402 (sin crédito).
 * Desde ahora:
 * - Cada llamada al modelo tiene un límite claro (`PLAZOS_JARVIS.porLlamadaMs`) y la charla entera un
 *   presupuesto (`totalMs`) por debajo del máximo de la ruta, así nunca la corta Vercel a mitad de camino.
 * - El contexto que va al modelo es más chico (`historialLiviano`) y lo que devuelven las herramientas se
 *   recorta (`salidaLiviana`): sin datos pesados.
 * - Si Gemini no está (402, tiempo agotado o cualquier error), Jarvis contesta igual por reglas con las cifras
 *   del panel (`respuestaPorReglas`): esperan, captados y campañas pausadas con su motivo, y dice en UNA línea
 *   que la IA está sin crédito o caída.
 *
 * «Esperan» es la misma cifra que Hoy (`leerQuienesEsperan` → `cifrasDeEspera`): la arma el servidor y llega
 * acá ya contada; null = no se pudo leer (se dice, nunca se cuenta como cero).
 */
import { esFaltaDeCreditoGemini } from "@/lib/ia/credito";
import { textoResponder } from "@/lib/cifras";
import type { TarjetaJarvis } from "@/lib/jarvis/tablero";

/** Límites de tiempo de Jarvis. La ruta de mensajes tiene 60 s de máximo: el total queda bien por debajo. */
export const PLAZOS_JARVIS = {
  /** Una llamada a Gemini. */
  porLlamadaMs: 15_000,
  /** Toda la charla con herramientas (varias vueltas). */
  totalMs: 40_000,
  /** Una vuelta necesita al menos este margen para intentarse. */
  minimoPorVueltaMs: 3_000,
  /** Cada lectura de la base para el parte o para la respuesta sin IA. */
  lecturaMs: 5_000,
} as const;

/** Error de Jarvis cuando se le acabó el tiempo (por llamada o total). */
export class JarvisSinTiempoError extends Error {
  constructor(que: "llamada" | "total", ms: number) {
    super(que === "llamada" ? `Gemini no respondió en ${Math.round(ms / 1000)} segundos (tiempo agotado).` : `Jarvis se quedó sin tiempo (${Math.round(ms / 1000)} s en total).`);
    this.name = "JarvisSinTiempoError";
  }
}

/**
 * Cuánto puede durar la próxima llamada al modelo: el mínimo entre el límite por llamada y lo que queda del
 * total. 0 = no hay tiempo para otra vuelta (no se intenta).
 */
export function plazoParaLlamada(inicioMs: number, ahoraMs: number, plazos: { porLlamadaMs: number; totalMs: number; minimoPorVueltaMs: number } = PLAZOS_JARVIS): number {
  const queda = plazos.totalMs - Math.max(0, ahoraMs - inicioMs);
  if (queda < plazos.minimoPorVueltaMs) return 0;
  return Math.min(plazos.porLlamadaMs, queda);
}

/** Desde que entra el pedido hasta que suelta el último modelo. Lo que falta hasta los 60 s es para cerrar y contestar por reglas. */
export const PLAZO_RUTA_MS = 50_000;

/** Cuánto tiene este intento: los 40 s de siempre o, si es menos, lo que queda de la ruta. Vale para cualquier modelo. Pura. */
export function plazoDeIntento(venceEn: number | undefined, ahoraMs: number): number {
  return venceEn === undefined ? PLAZOS_JARVIS.totalMs : Math.min(PLAZOS_JARVIS.totalMs, Math.max(0, venceEn - ahoraMs));
}

/** Corre una promesa con tiempo máximo; si se pasa o falla, devuelve `porDefecto` (nunca lanza). */
export async function conLimite<T>(p: PromiseLike<T>, ms: number, porDefecto: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Promise.resolve(p),
      new Promise<T>((resolve) => {
        timer = setTimeout(() => resolve(porDefecto), ms);
      }),
    ]);
  } catch {
    return porDefecto;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export interface MensajeCorto {
  rol: "usuario" | "asistente";
  texto: string;
}

/**
 * Historial liviano para el modelo: los últimos 10 mensajes; el último pedido entero (hasta 4000 caracteres) y
 * los anteriores recortados a 1200. Antes iban 16 de 4000. 25/12: del recorte queda el principio y también el final,
 * que es donde suele ir la condición («No publicar»).
 */
export function historialLiviano<T extends MensajeCorto>(mensajes: readonly T[], opts: { cuantos?: number; anteriores?: number; ultimo?: number } = {}): T[] {
  const cuantos = opts.cuantos ?? 10;
  const anteriores = opts.anteriores ?? 1200;
  const ultimo = opts.ultimo ?? 4000;
  const tramo = mensajes.slice(-cuantos);
  return tramo.map((m, i) => {
    const max = i === tramo.length - 1 ? ultimo : anteriores;
    if (m.texto.length <= max) return m;
    const final = Math.floor(max / 4);
    return { ...m, texto: `${m.texto.slice(0, max - final)}…${m.texto.slice(-final)}` };
  });
}

/**
 * Lo que devuelve una herramienta, recortado para el modelo (sin datos pesados): listas de hasta 25 elementos,
 * textos de hasta 1500 caracteres y, si aun así pasa de `max` caracteres, un resumen con el aviso.
 */
export function salidaLiviana(salida: Record<string, unknown>, max = 8000): Record<string, unknown> {
  const recortar = (v: unknown, prof: number): unknown => {
    if (typeof v === "string") return v.length > 1500 ? `${v.slice(0, 1500)}…` : v;
    if (Array.isArray(v)) {
      const lista = v.slice(0, 25).map((x) => recortar(x, prof + 1));
      return v.length > 25 ? [...lista, `(y ${v.length - 25} más; no se muestran)`] : lista;
    }
    if (v && typeof v === "object") {
      if (prof > 5) return "(detalle omitido)";
      return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, recortar(x, prof + 1)]));
    }
    return v;
  };
  const r = recortar(salida, 0) as Record<string, unknown>;
  const texto = JSON.stringify(r);
  if (texto.length <= max) return r;
  return { resumen_recortado: `${texto.slice(0, max)}…`, nota: "La respuesta era muy larga y se recortó: pedí algo más puntual si hace falta." };
}

/**
 * Herramientas que no corren en paralelo con otras: la búsqueda en internet controla que no salgan nombres de
 * personas con `nombresDelTurno`, que se arma con lo que devolvieron las demás herramientas del turno. Si una vuelta
 * trae alguna de estas, toda la vuelta va en serie y ellas al final (11/12, revisión).
 */
export const HERRAMIENTAS_EN_SERIE: readonly string[] = ["buscar_en_internet"];

/** Orden de ejecución de las herramientas de una vuelta: en paralelo, o en serie con las delicadas al final. */
export function planDeHerramientas(nombres: readonly string[]): { enSerie: boolean; orden: number[] } {
  const indices = nombres.map((_, i) => i);
  const delicada = (n: string) => HERRAMIENTAS_EN_SERIE.includes(n);
  if (!nombres.some(delicada)) return { enSerie: false, orden: indices };
  return { enSerie: true, orden: [...indices.filter((i) => !delicada(nombres[i])), ...indices.filter((i) => delicada(nombres[i]))] };
}

/** Tiempo que le queda a una herramienta: lo que falta del total. Menos de 1 s = no se corre. */
export function plazoParaHerramienta(inicioMs: number, ahoraMs: number, totalMs: number = PLAZOS_JARVIS.totalMs): number {
  const queda = totalMs - Math.max(0, ahoraMs - inicioMs);
  return queda < 1_000 ? 0 : queda;
}

/** Lo que recibe el modelo cuando una herramienta no terminó a tiempo. */
export const SALIDA_HERRAMIENTA_VENCIDA = { error: "tardó demasiado" } as const;

/** Lo que Jarvis ya dejó guardado en una charla que se cortó (propuestas y borradores no se pierden). */
export interface ParcialesJarvis {
  propuestas: number;
  borradores: number;
  /** Pedidos de cambio de código que ya entraron a la Bandeja: cuentan como guardados, así el respaldo no los repite (24/12). */
  pedidos?: number;
}

function partesGuardadas(p: ParcialesJarvis): string[] {
  const partes: string[] = [];
  if (p.propuestas > 0) partes.push(p.propuestas === 1 ? "quedó 1 propuesta guardada" : `quedaron ${p.propuestas} propuestas guardadas`);
  if (p.borradores > 0) partes.push(p.borradores === 1 ? "quedó 1 borrador listo" : `quedaron ${p.borradores} borradores listos`);
  const pedidos = p.pedidos ?? 0;
  if (pedidos > 0) partes.push(pedidos === 1 ? "quedó 1 pedido esperando tu permiso" : `quedaron ${pedidos} pedidos esperando tu permiso`);
  return partes;
}

/** Cuando el modelo termina sin escribir nada (24/12): antes decía «Listo.» aunque no hubiera hecho nada. */
export function textoSinRespuesta(p: ParcialesJarvis): string {
  const partes = partesGuardadas(p);
  if (partes.length === 0) return "No me salió una respuesta esta vez y no cambié nada. Probá preguntarlo de nuevo.";
  return `No me salió una respuesta escrita, pero ${partes.join(" y ")}. Lo ves abajo.`;
}

/** Línea para la respuesta sin IA cuando ya quedaron cosas guardadas antes del corte. Vacía si no hay nada. */
export function lineaParciales(p: ParcialesJarvis | null | undefined): string {
  if (!p) return "";
  const partes = partesGuardadas(p);
  if (partes.length === 0) return "";
  const t = `Antes del corte ${partes.join(" y ")}: las ves abajo para revisar y confirmar.`;
  return t;
}

export type MotivoSinIA = "sin_clave" | "tope" | "sin_credito" | "tiempo" | "caida";

/** Por qué no contestó Gemini, a partir del error: 402 = sin crédito; plazo vencido o corte = tiempo; resto = caída. */
export function motivoDeFalla(err: unknown): MotivoSinIA {
  if ((err as { name?: unknown } | null)?.name === "TopeDeGastoError") return "tope";
  if ((err as { name?: unknown } | null)?.name === "SinClaveError") return "sin_clave";
  if (esFaltaDeCreditoGemini(err)) return "sin_credito";
  const e: any = err;
  const nombre = String(e?.name ?? "");
  const texto = String(e?.message ?? e ?? "");
  if (nombre === "JarvisSinTiempoError" || nombre === "TiempoAgotadoError" || nombre === "AbortError" || /tiempo agotado|timed? ?out|aborted|deadline/i.test(texto)) return "tiempo";
  return "caida";
}

/** La línea que dice por qué no hay IA (una sola, sin jerga). */
export function lineaEstadoIA(motivo: MotivoSinIA): string {
  switch (motivo) {
    case "sin_credito":
      return "La IA está sin crédito (Gemini pide recargar en AI Studio): te contesto con los números del panel.";
    case "tiempo":
      return "La IA está caída o tardó demasiado en contestar: te contesto con los números del panel.";
    case "caida":
      return "La IA está caída en este momento: te contesto con los números del panel.";
    case "tope":
      return "Llegué al tope de gasto de IA que dejaste configurado: te contesto con los números del panel.";
    case "sin_clave":
      return "En este entorno no tengo la clave de la IA: te contesto con los números del panel.";
  }
}

/** Frase para el parte del día cuando la IA no está (va al final de las frases del parte, que salen por reglas). */
export function fraseParteSinIA(motivo: MotivoSinIA): string {
  return lineaEstadoIA(motivo).replace(": te contesto con los números del panel.", ": el parte sale con los números del panel, sin IA.");
}

export interface CampanaPausada {
  nombre: string;
  /** `campaigns.pause_reason` tal cual (o null). */
  motivo: string | null;
}

/** Cifras de un perfil para contestar sin IA. null = no se pudo leer (se dice, nunca cero). */
export interface PanelSinIA {
  /** Nombre del perfil para hablar («Jurídico»). */
  perfil: string;
  /** Misma cifra que Hoy («Responder a N personas»). */
  esperan: number | null;
  captadosHoy: number | null;
  captadosSinDerivar: number | null;
  campanasPausadas: CampanaPausada[] | null;
  /** 25/12: cuándo se leyó (ms). */
  leidoAt?: number;
  /** 25/12: la última lectura buena de lo que ahora falló, con su hora. */
  anteriores?: Partial<Record<"esperan" | "captadosHoy" | "captadosSinDerivar", { valor: number; at: number }>>;
}

const horaAr = (ms: number) => new Date(ms - 3 * 3_600_000).toISOString().slice(11, 16);
/** « El último dato es 4, de las 10:32.» Vacío si no hay. */
const datoAnterior = (a: { valor: number; at: number } | undefined) => (a ? ` El último dato es ${a.valor}, de las ${horaAr(a.at)}.` : "");

/** El motivo de pausa en palabras simples (sin códigos de Meta ni nombres internos). */
export function motivoDePausaLegible(motivo: string | null | undefined): string {
  const t = String(motivo ?? "").replace(/\s+/g, " ").trim();
  if (!t) return "sin motivo anotado";
  const n = t.toLowerCase();
  // 26/12: el freno por spam, antes que nada (el nombre de la línea puede traer cualquier palabra).
  if (/131048/.test(n)) return "Meta limitó la línea por spam: la reanudás vos";
  if (/l[ií]mite diario/.test(n)) return "llegó al límite diario";
  // 19/12: el 131049 ya no pausa nada; solo quedan pausas viejas con ese motivo, que se pueden reanudar.
  if (/131049/.test(n)) return "un freno viejo por límites de Meta que ya no se usa: se puede reanudar";
  if (/calidad|quality/.test(n)) return "la calidad de la línea bajó";
  if (/sin cr[eé]dito|402|prepay/.test(n)) return "la IA se quedó sin crédito";
  if (/horario/.test(n)) return "fuera del horario de envío";
  if (/manual|dueñ|pausa general|a mano/.test(n)) return "la pausaron a mano";
  // Sin códigos largos ni datos raros: se corta en una frase.
  return t.replace(/\b\d{5,}\b/g, "").replace(/\s+/g, " ").trim().slice(0, 120) || "sin motivo anotado";
}

const plural = (n: number, uno: string, varios: string) => (n === 1 ? uno : varios);

/** Las frases con las cifras de un perfil (sin la línea de estado de la IA). */
export function frasesDelPanel(p: PanelSinIA): string[] {
  const frases: string[] = [];
  if (p.esperan === null) frases.push(`No pude leer quiénes esperan respuesta: miralo en Hoy.${datoAnterior(p.anteriores?.esperan)}`);
  else if (p.esperan === 0) frases.push("Nadie espera respuesta.");
  else frases.push(`${textoResponder(p.esperan)} (las mismas de Hoy).`);

  if (p.captadosHoy === null) frases.push(`No pude leer los captados de hoy.${datoAnterior(p.anteriores?.captadosHoy)}`);
  else frases.push(p.captadosHoy === 0 ? "Hoy todavía no hay captados." : `Hoy ${plural(p.captadosHoy, "se captó", "se captaron")} ${p.captadosHoy} ${plural(p.captadosHoy, "persona", "personas")}.`);
  if (p.captadosSinDerivar === null) frases.push(`No pude leer los captados sin derivar.${datoAnterior(p.anteriores?.captadosSinDerivar)}`);
  else if (p.captadosSinDerivar > 0) frases.push(`Hay ${p.captadosSinDerivar} ${plural(p.captadosSinDerivar, "captado", "captados")} sin derivar.`);

  if (p.campanasPausadas === null) frases.push("No pude leer las campañas.");
  else if (p.campanasPausadas.length === 0) frases.push("No hay campañas pausadas.");
  else {
    const lista = p.campanasPausadas.slice(0, 5).map((c) => `«${c.nombre}» (${motivoDePausaLegible(c.motivo)})`);
    frases.push(`${p.campanasPausadas.length === 1 ? "Hay 1 campaña pausada" : `Hay ${p.campanasPausadas.length} campañas pausadas`}: ${lista.join("; ")}.`);
  }
  return frases;
}

/**
 * Respuesta armada por reglas cuando Gemini no está. Uno o varios perfiles (en «Los cuatro perfiles» va un
 * bloque por perfil: cada rubro separado, nunca se suman cifras de perfiles distintos).
 */
export function respuestaPorReglas(paneles: readonly PanelSinIA[], motivo: MotivoSinIA, parciales?: ParcialesJarvis | null): { texto: string; tarjetas: TarjetaJarvis[] } {
  const guardado = lineaParciales(parciales);
  const estado = guardado ? `${lineaEstadoIA(motivo)} ${guardado}` : lineaEstadoIA(motivo);
  if (paneles.length === 0) {
    const sinNumeros = lineaEstadoIA(motivo).replace(/: te contesto con los números del panel\.$/, ".");
    return { texto: [sinNumeros, guardado, "No pude leer los números del panel ahora."].filter(Boolean).join(" "), tarjetas: [] };
  }
  const bloques = paneles.length === 1 ? [frasesDelPanel(paneles[0]).join(" ")] : paneles.map((p) => `${p.perfil}: ${frasesDelPanel(p).join(" ")}`);
  const texto = [estado, ...bloques].join("\n\n");
  const tarjetas: TarjetaJarvis[] = paneles.map((p) => ({
    tipo: "estado" as const,
    titulo: paneles.length === 1 ? "El panel ahora (sin IA)" : `${p.perfil} ahora (sin IA)`,
    filas: [
      { etiqueta: "Esperan respuesta", valor: p.esperan === null ? "—" : String(p.esperan), ok: p.esperan === 0 },
      { etiqueta: "Captados hoy", valor: p.captadosHoy === null ? "—" : String(p.captadosHoy), ok: true },
      { etiqueta: "Campañas pausadas", valor: p.campanasPausadas === null ? "—" : String(p.campanasPausadas.length), ok: p.campanasPausadas !== null && p.campanasPausadas.length === 0 },
    ],
    nota: p.leidoAt ? `Cifras de la base, sin IA. Leído a las ${horaAr(p.leidoAt)}.` : "Cifras de la base, sin IA.",
  }));
  return { texto, tarjetas };
}
