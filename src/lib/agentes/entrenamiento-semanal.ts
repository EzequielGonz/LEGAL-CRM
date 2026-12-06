/**
 * 05/12 · Entrenamiento que aprende solo, una vez por semana (A5 + pedido del dueño).
 *
 * Reglas puras: anonimizar mensajes reales, armar casos de evaluación del
 * rubro, decidir cuándo toca correr, resumir y comparar respuestas del
 * simulador y armar la propuesta de mejora. Nada de esto escribe en la base
 * ni cambia el bot: el servidor guarda la propuesta y una persona la aprueba.
 */

// ---------------------------------------------------------------------
// Anonimización
// ---------------------------------------------------------------------

const PALABRAS_NO_NOMBRE = new Set([
  "de", "del", "la", "el", "los", "las", "un", "una", "que", "en", "con", "por", "para", "muy", "bien", "mal", "yo",
  "interesado", "interesada", "cliente", "nuevo", "nueva", "consultando", "buscando", "jubilado", "jubilada", "monotributista",
  "abogado", "abogada", "empleado", "empleada", "mayor", "menor", "socio", "socia", "dueño", "dueña", "casado", "casada", "soltero", "soltera",
]);

function escapar(t: string) {
  return t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Saca de un texto todo dato que identifique a una persona: correos, enlaces,
 * usuarios (@), CUIT/CUIL, DNI, teléfonos, patentes, números largos, nombres
 * conocidos del contacto y lo que sigue a «me llamo», «mi nombre es» o «soy».
 */
export function anonimizarTexto(texto: string, nombresConocidos: string[] = []): string {
  let t = String(texto ?? "").replace(/\s+/g, " ").trim();
  t = t
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[correo]")
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi, "[enlace]")
    .replace(/(^|\s)@[\w.]{2,}/g, "$1[usuario]")
    .replace(/\b\d{2}[-\s.]?\d{7,8}[-\s.]?\d\b/g, "[documento]")
    .replace(/\b\d{1,2}\.\d{3}\.\d{3}\b/g, "[documento]")
    .replace(/\+?\d[\d\s().-]{6,}\d/g, "[teléfono]")
    .replace(/\b[A-Z]{2}\s?\d{3}\s?[A-Z]{2}\b/g, "[patente]")
    .replace(/\b[A-Z]{3}\s?\d{3}\b/g, "[patente]")
    .replace(/\b\d{6,}\b/g, "[número]");
  // Nombres conocidos del contacto (nombre completo, alias del perfil de WhatsApp).
  const palabras = new Set<string>();
  for (const n of nombresConocidos ?? []) {
    for (const p of String(n ?? "").split(/\s+/)) {
      const limpia = p.replace(/[^\p{L}]/gu, "");
      if (limpia.length >= 3 && !PALABRAS_NO_NOMBRE.has(limpia.toLowerCase())) palabras.add(limpia);
    }
  }
  for (const p of palabras) t = t.replace(new RegExp(`(?<![\\p{L}])${escapar(p)}(?![\\p{L}])`, "giu"), "[nombre]");
  // Presentaciones: «me llamo Ana Pérez», «mi nombre es Juan», «soy Carla» (no «soy jubilado»).
  t = t.replace(/(^|[^\p{L}])([Mm]e llamo|[Mm]i nombre es|[Hh]abla|[Tt]e escribe|[Ll]es escribe)\s+([\p{L}'’-]+(?:\s+[\p{Lu}][\p{L}'’-]+){0,2})/gu, (_m, a: string, pre: string) => `${a}${pre} [nombre]`);
  t = t.replace(/(^|[^\p{L}])([Ss]oy)\s+([\p{Lu}][\p{L}'’-]+(?:\s+[\p{Lu}][\p{L}'’-]+){0,2})/gu, (m, a: string, pre: string, nombre: string) =>
    PALABRAS_NO_NOMBRE.has(nombre.split(/\s+/)[0].toLowerCase()) ? m : `${a}${pre} [nombre]`
  );
  return t.replace(/(\[nombre\]\s*){2,}/g, "[nombre] ").trim();
}

/** ¿Quedó algo que parezca un dato personal? Si sí, el mensaje se descarta entero. */
export function quedanDatos(texto: string): boolean {
  const t = String(texto ?? "");
  return /\d{6,}/.test(t) || /@/.test(t) || /https?:|www\./i.test(t) || /\b\d{2,4}[\s-]\d{3,4}[\s-]\d{3,4}\b/.test(t);
}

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
