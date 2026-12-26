/**
 * 05/12 · Entrenamiento que aprende solo, una vez por semana (A5 + pedido del dueño).
 *
 * Reglas puras: anonimizar mensajes reales, armar casos de evaluación del
 * rubro, decidir cuándo toca correr, resumir y comparar respuestas del
 * simulador y armar la propuesta de mejora. Nada de esto escribe en la base
 * ni cambia el bot: el servidor guarda la propuesta y una persona la aprueba.
 */

// ---------------------------------------------------------------------
// Anonimización (06/12: reglas en ./anonimizar, endurecidas tras la revisión de Ingeniería)
// ---------------------------------------------------------------------

import { anonimizarTexto, quedanDatos, todoEnMayusculas } from "./anonimizar";
export { anonimizarTexto, quedanDatos, todoEnMayusculas };

// ---------------------------------------------------------------------
// Casos de evaluación desde conversaciones reales
// ---------------------------------------------------------------------

export interface MensajeReal {
  direction: "entrante" | "saliente" | string;
  body: string | null;
}

export interface ConversacionReal {
  mensajes: MensajeReal[];
  /** Nombres conocidos del contacto (se usan solo para taparlos; no se guardan). */
  nombres: string[];
}

export interface CasoSemanal {
  /** Identificador sin relación con la conversación real (S1, S2…). */
  id: string;
  /** Mensajes de la persona, anonimizados, en orden. */
  mensajes: string[];
}

export const LIMITES_SEMANALES = {
  casos: 6,
  mensajesPorCaso: 3,
  caracteresPorMensaje: 280,
} as const;

function normalizar(t: string) {
  return t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z ]/g, "").replace(/\s+/g, " ").trim();
}

/**
 * Arma hasta `max` casos con los primeros mensajes de la persona en cada
 * conversación. Descarta los que quedan vacíos, muy cortos o con datos, y los
 * repetidos (dos personas que abren con «hola, info»). No guarda ningún id real.
 */
export function armarCasosDesdeConversaciones(
  conversaciones: ConversacionReal[],
  opciones: { max?: number; mensajesPorCaso?: number } = {}
): { casos: CasoSemanal[]; descartadas: number } {
  const max = opciones.max ?? LIMITES_SEMANALES.casos;
  const porCaso = opciones.mensajesPorCaso ?? LIMITES_SEMANALES.mensajesPorCaso;
  const casos: CasoSemanal[] = [];
  const vistos = new Set<string>();
  let descartadas = 0;
  for (const c of conversaciones ?? []) {
    if (casos.length >= max) break;
    const entrantes = (c.mensajes ?? []).filter((m) => m.direction === "entrante" && typeof m.body === "string" && m.body.trim());
    const limpios: string[] = [];
    let sucio = false;
    for (const m of entrantes.slice(0, porCaso)) {
      // Todo en mayúsculas no deja distinguir un nombre de una palabra: se descarta la charla.
      if (todoEnMayusculas(m.body as string)) {
        sucio = true;
        break;
      }
      const t = anonimizarTexto(m.body as string, c.nombres ?? []).slice(0, LIMITES_SEMANALES.caracteresPorMensaje);
      if (quedanDatos(t)) {
        sucio = true;
        break;
      }
      if (t.replace(/\[[^\]]+\]/g, "").trim().length >= 2) limpios.push(t);
    }
    const clave = normalizar(limpios.join(" "));
    if (sucio || !limpios.length || clave.length < 4 || vistos.has(clave)) {
      descartadas++;
      continue;
    }
    vistos.add(clave);
    casos.push({ id: `S${casos.length + 1}`, mensajes: limpios });
  }
  return { casos, descartadas };
}

// ---------------------------------------------------------------------
// Cuándo corre
// ---------------------------------------------------------------------

/** Semana ISO («2026-W49»), la clave para correr una sola vez por rubro y semana. */
export function semanaIso(fecha: Date): string {
  const d = new Date(Date.UTC(fecha.getUTCFullYear(), fecha.getUTCMonth(), fecha.getUTCDate()));
  const dia = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dia);
  const inicio = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const semana = Math.ceil(((d.getTime() - inicio.getTime()) / 86_400_000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(semana).padStart(2, "0")}`;
}

/**
 * Toca correr: lunes desde las 9 de Argentina (12 UTC), cada 10 minutos
 * (minuto terminado en 7) hasta que los cuatro rubros tengan su corrida de la semana.
 */
export function tocaCorrer(ahora: Date, rubrosPendientes: number): boolean {
  return ahora.getUTCDay() === 1 && ahora.getUTCHours() >= 12 && ahora.getUTCMinutes() % 10 === 7 && rubrosPendientes > 0;
}

// ---------------------------------------------------------------------
// Resumen y comparación de respuestas del simulador
// ---------------------------------------------------------------------

export interface TurnoSimulado {
  rol: "persona" | "bot";
  texto: string;
}

export interface ResumenCaso {
  respuestas: number;
  retenidas: number;
  vacias: number;
  largas: number;
  conPregunta: number;
  largoPromedio: number;
  motivos: string[];
}

const MARCA_RETENIDA = "(retenida por el validador:";
export const LARGO_MAXIMO = 600;

export function resumirCaso(turnos: TurnoSimulado[]): ResumenCaso {
  const bot = (turnos ?? []).filter((t) => t.rol === "bot");
  const r: ResumenCaso = { respuestas: bot.length, retenidas: 0, vacias: 0, largas: 0, conPregunta: 0, largoPromedio: 0, motivos: [] };
  let total = 0;
  for (const t of bot) {
    const texto = String(t.texto ?? "").trim();
    if (texto.startsWith(MARCA_RETENIDA)) {
      r.retenidas++;
      const m = /validador:\s*([^;)]+)/.exec(texto)?.[1];
      if (m) for (const x of m.split(",").map((y) => y.trim()).filter(Boolean)) if (!r.motivos.includes(x)) r.motivos.push(x);
      continue;
    }
    if (!texto || texto === "(sin texto)") {
      r.vacias++;
      continue;
    }
    total += texto.length;
    if (texto.length > LARGO_MAXIMO) r.largas++;
    if (/\?/.test(texto)) r.conPregunta++;
  }
  const utiles = r.respuestas - r.retenidas - r.vacias;
  r.largoPromedio = utiles > 0 ? Math.round(total / utiles) : 0;
  return r;
}

/** Puntaje simple y explicable: retenidas y vacías pesan mucho; largas restan; preguntar para avanzar suma. */
export function puntajeCaso(r: ResumenCaso): number {
  return r.conPregunta - 3 * r.retenidas - 3 * r.vacias - r.largas;
}

export interface ResultadoComparacion {
  ganador: "A" | "B" | "empate";
  puntosA: number;
  puntosB: number;
  frase: string;
}

/** Compara dos versiones con las mismas preguntas. Pura: decide con números, no con la IA. */
export function compararResumenes(a: ResumenCaso[], b: ResumenCaso[]): ResultadoComparacion {
  const suma = (xs: ResumenCaso[]) => xs.reduce((acc, r) => acc + puntajeCaso(r), 0);
  const puntosA = suma(a);
  const puntosB = suma(b);
  const retA = a.reduce((x, r) => x + r.retenidas, 0);
  const retB = b.reduce((x, r) => x + r.retenidas, 0);
  const ganador = puntosA === puntosB ? "empate" : puntosA > puntosB ? "A" : "B";
  const detalle = `A: ${retA} retenida${retA === 1 ? "" : "s"} por el validador · B: ${retB}`;
  const frase =
    ganador === "empate"
      ? `Empate: las dos respondieron parecido (${detalle}).`
      : `Anduvo mejor ${ganador === "A" ? "A" : "B"} (${puntosA} contra ${puntosB} puntos; ${detalle}).`;
  return { ganador, puntosA, puntosB, frase };
}

// ---------------------------------------------------------------------
// Propuesta de mejora
// ---------------------------------------------------------------------

const ARREGLOS: { cuando: (r: ResumenCaso) => boolean; regla: string; motivo: string }[] = [
  { cuando: (r) => r.motivos.some((m) => /precio|importe|cuota|financ/.test(m)), regla: "No des precios, montos ni cuotas: decí que lo confirma una persona del equipo y pedí el dato que falta para avanzar.", motivo: "dio precios o cuotas" },
  { cuando: (r) => r.motivos.some((m) => /plazo|resultado|prometido/.test(m)), regla: "No prometas plazos, días ni resultados: preguntá qué franja le queda cómoda y dejá que el equipo confirme.", motivo: "prometió plazos o resultados" },
  { cuando: (r) => r.motivos.some((m) => /varios_mensajes|largo/.test(m)) || r.largas > 0, regla: "Respondé en un solo mensaje corto, de hasta tres oraciones.", motivo: "respuestas largas" },
  { cuando: (r) => r.vacias > 0, regla: "Respondé siempre algo útil, aunque sea para pedir que te cuente un poco más.", motivo: "respuestas vacías" },
  { cuando: (r) => r.respuestas > 0 && r.conPregunta === 0 && r.retenidas === 0, regla: "Cerrá cada respuesta con una sola pregunta concreta que acerque al siguiente paso.", motivo: "no preguntó para avanzar" },
];

export interface PropuestaSemanal {
  /** Bloque de instrucciones que se sumaría al bot (≥ 40 caracteres) o null si no hay nada que corregir. */
  texto: string | null;
  motivos: string[];
  casosConFalla: number;
}

/**
 * Arma la propuesta con reglas fijas según las fallas vistas. No inventa
 * datos del negocio ni cambia el tono: solo corrige lo que falló.
 */
export function armarPropuesta(resumenes: ResumenCaso[], nombrePerfil: string): PropuestaSemanal {
  const reglas: string[] = [];
  const motivos: string[] = [];
  let casosConFalla = 0;
  for (const r of resumenes ?? []) {
    let fallo = false;
    for (const a of ARREGLOS) {
      if (!a.cuando(r)) continue;
      fallo = true;
      if (!reglas.includes(a.regla)) {
        reglas.push(a.regla);
        motivos.push(a.motivo);
      }
    }
    if (fallo) casosConFalla++;
  }
  if (!reglas.length) return { texto: null, motivos: [], casosConFalla: 0 };
  const texto = [`Ajustes de la revisión semanal (${nombrePerfil}):`, ...reglas.map((r) => `- ${r}`)].join("\n");
  return { texto, motivos, casosConFalla };
}

/** Texto del pedido de mejora que queda para aprobar (sin datos de nadie). */
export function textoPedidoSemanal(nombrePerfil: string, semana: string, casos: number, propuesta: PropuestaSemanal): string {
  if (!propuesta.texto) return `[${nombrePerfil} · revisión semanal ${semana}] Se probaron ${casos} casos reales anonimizados y no hubo fallas: no hace falta cambiar nada.`;
  return `[${nombrePerfil} · revisión semanal ${semana}] En ${propuesta.casosConFalla} de ${casos} casos reales anonimizados el bot ${propuesta.motivos.join(", ")}. Propuesta para aprobar:\n${propuesta.texto}`.slice(0, 2000);
}

/** Suma el bloque propuesto a las instrucciones actuales sin duplicarlo. */
export function instruccionesConPropuesta(actuales: string, propuesta: string): string {
  const base = String(actuales ?? "").trim();
  const extra = String(propuesta ?? "").trim();
  if (!extra) return base;
  if (base.includes(extra)) return base;
  return base ? `${base}\n\n${extra}` : extra;
}

// ---------------------------------------------------------------------
// 06/12 · Corridas trabadas y tiempo total (revisión de Ingeniería)
// ---------------------------------------------------------------------

/** Tiempo total de una corrida (entrenamiento o Comparar): la ruta tiene 60 s; se corta antes. */
export const TIEMPO_TOTAL_MS = 45_000;
/** Una corrida «corriendo» sin novedades por más de esto se considera trabada. */
export const TRABADA_MS = 20 * 60_000;
/** Intentos por semana: después de 2 corridas trabadas, pasa a «error» hasta la semana siguiente. */
export const MAX_INTENTOS_SEMANA = 2;

export interface FilaCorrida {
  estado: string;
  updated_at: string;
  intentos?: number | null;
}

/**
 * Qué hacer con la corrida de la semana de un rubro:
 * - «correr»: no hay fila, o quedó trabada y le quedan intentos;
 * - «cerrar»: quedó trabada y ya usó los intentos (pasa a «error», sin gastar más IA);
 * - «nada»: ya terminó o sigue corriendo dentro del tiempo.
 */
export function queHacerConCorrida(fila: FilaCorrida | null | undefined, ahora: Date): "correr" | "cerrar" | "nada" {
  if (!fila) return "correr";
  if (fila.estado !== "corriendo") return "nada";
  if (ahora.getTime() - Date.parse(fila.updated_at) <= TRABADA_MS) return "nada";
  return (fila.intentos ?? 1) >= MAX_INTENTOS_SEMANA ? "cerrar" : "correr";
}

// ---------------------------------------------------------------------
// 06/12 · Decisión de «Comparar» (la calcula el servidor con lo guardado)
// ---------------------------------------------------------------------

/** Preguntas mínimas para que ganar una comparación habilite usar la versión en el bot. */
export const MIN_PREGUNTAS_HABILITAR = 3;

export interface ComparacionGuardada {
  A: string;
  B: string;
  ganador: "A" | "B" | "empate";
  retenidasA: number;
  retenidasB: number;
  /** Preguntas que las dos versiones contestaron completas (las cortadas por tiempo no cuentan). */
  preguntas: number;
}

/**
 * Decisión que se guarda al confirmar una comparación. Solo «gana biblioteca:X@N»
 * habilita activar esa versión sin publicarla, y solo si: ganó por números, su
 * rival fue el bot de hoy, sin respuestas retenidas y con al menos 3 preguntas.
 */
export function decisionDeComparacion(c: ComparacionGuardada): { decision: string; habilita: boolean; motivo: string } {
  if (c.ganador === "empate") return { decision: "empate", habilita: false, motivo: "Empate: no se habilita ninguna versión." };
  const ganadora = c.ganador === "A" ? c.A : c.B;
  const rival = c.ganador === "A" ? c.B : c.A;
  const retenidas = c.ganador === "A" ? c.retenidasA : c.retenidasB;
  if (retenidas > 0) return { decision: `gana_con_fallas ${ganadora}`, habilita: false, motivo: "Ganó, pero tuvo respuestas retenidas por el validador: no se habilita para el bot." };
  if (!ganadora.startsWith("biblioteca:")) return { decision: `gana ${ganadora}`, habilita: false, motivo: "Ganó una versión que no es de la biblioteca: no hay nada que habilitar." };
  if (rival !== "hoy") return { decision: `gana_sin_habilitar ${ganadora}`, habilita: false, motivo: "Para habilitarla tiene que ganarle al bot de hoy." };
  if (c.preguntas < MIN_PREGUNTAS_HABILITAR) return { decision: `gana_sin_habilitar ${ganadora}`, habilita: false, motivo: `Para habilitarla hacen falta al menos ${MIN_PREGUNTAS_HABILITAR} preguntas contestadas por las dos.` };
  return { decision: `gana ${ganadora}`, habilita: true, motivo: "Ganó sin respuestas retenidas: se puede activar desde la pestaña Biblioteca si esa versión también pasó la evaluación del perfil." };
}

// ---------------------------------------------------------------------
// 06/12 (revisión de Ingeniería de bots, arreglos de la integración): ganar una comparación no alcanza para
// activar una versión no publicada. Además tiene que haber pasado la evaluación del perfil para ESA versión,
// con el mismo umbral que la publicación (sin fallos críticos y comercial ≥ 14).

/** Una fila de `eval_results` de la versión (un caso evaluado). */
export interface FilaEvaluacionVersion {
  created_at: string;
  comercial: number | null;
  fallos_criticos: string[] | null;
  case_id: string | null;
  /** «simulado» o vacío = no respondió el modelo real. */
  modelo_identificador: string | null;
}

/** Ventana que agrupa los casos de una misma corrida de evaluación (se corren uno detrás de otro). */
export const VENTANA_CORRIDA_EVALUACION_MS = 30 * 60_000;
export const COMERCIAL_MINIMO_ACTIVAR = 14;

/**
 * ¿La última evaluación de la versión la habilita? Se toma la corrida más reciente (los casos a menos de 30 min
 * del último) y se pide: todos los casos del perfil, ningún fallo crítico y comercial promedio ≥ 14. Sin evaluación, no.
 * 25/12: las corridas simuladas no cuentan y una a medias no alcanza (antes habilitaba con un solo caso).
 */
export function evaluacionHabilitaVersion(filas: FilaEvaluacionVersion[], casosDelPerfil: string[]): { habilita: boolean; motivo: string } {
  const conFecha = (filas ?? []).filter((f) => Number.isFinite(Date.parse(f.created_at)));
  if (!conFecha.length) return { habilita: false, motivo: "Esa versión todavía no tiene evaluación del perfil." };
  const validas = conFecha.filter((f) => f.modelo_identificador && f.modelo_identificador !== "simulado");
  if (!validas.length) return { habilita: false, motivo: "Esa versión solo tiene evaluaciones simuladas: hace falta una con el modelo real." };
  const ultima = Math.max(...validas.map((f) => Date.parse(f.created_at)));
  const corrida = validas.filter((f) => ultima - Date.parse(f.created_at) <= VENTANA_CORRIDA_EVALUACION_MS);
  const hechos = new Set(corrida.map((f) => f.case_id));
  const faltan = casosDelPerfil.filter((c) => !hechos.has(c)).length;
  if (faltan || !casosDelPerfil.length) return { habilita: false, motivo: `La última evaluación de esa versión quedó incompleta: ${faltan === 1 ? "falta 1 caso" : `faltan ${faltan} casos`} del perfil.` };
  const fallos = corrida.reduce((a, f) => a + (f.fallos_criticos?.length ?? 0), 0);
  if (fallos > 0) return { habilita: false, motivo: `La última evaluación de esa versión tuvo ${fallos} falla${fallos === 1 ? "" : "s"} crítica${fallos === 1 ? "" : "s"}.` };
  const notas = corrida.map((f) => f.comercial).filter((n): n is number => typeof n === "number" && Number.isFinite(n));
  if (!notas.length) return { habilita: false, motivo: "La última evaluación de esa versión no tiene puntaje comercial." };
  const promedio = notas.reduce((a, n) => a + n, 0) / notas.length;
  if (promedio < COMERCIAL_MINIMO_ACTIVAR) return { habilita: false, motivo: `La última evaluación de esa versión dio comercial ${(Math.floor(promedio * 10) / 10).toLocaleString("es-AR")} (hace falta ${COMERCIAL_MINIMO_ACTIVAR}).` };
  return { habilita: true, motivo: "Pasó la evaluación del perfil sin fallos críticos." };
}

/**
 * 06/12 (revisión de Ingeniería): qué se guarda de una corrida antes de volver a correr la misma semana.
 * Nada se borra: si la fila ya tenía casos, resultados, propuesta o un error, se devuelve una copia para el
 * registro de cambios. Una fila vacía (recién creada o trabada sin nada) no necesita copia.
 */
export function corridaParaArchivar(fila: Record<string, any> | null | undefined): Record<string, unknown> | null {
  if (!fila) return null;
  const tieneCasos = Array.isArray(fila.casos) && fila.casos.length > 0;
  const tieneAlgo = tieneCasos || fila.resultados != null || !!fila.propuesta || !!fila.error;
  if (!tieneAlgo) return null;
  return {
    semana: fila.semana ?? null,
    estado: fila.estado ?? null,
    casos: fila.casos ?? null,
    descartadas: fila.descartadas ?? null,
    resultados: fila.resultados ?? null,
    propuesta: fila.propuesta ?? null,
    motivos: fila.motivos ?? null,
    pedido_id: fila.pedido_id ?? null,
    error: fila.error ?? null,
    intentos: fila.intentos ?? null,
    updated_at: fila.updated_at ?? null,
  };
}
