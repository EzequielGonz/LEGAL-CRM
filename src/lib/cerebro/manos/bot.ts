/**
 * Mano del Cerebro sobre la versión del bot (12/12): parte pura, sin base ni red.
 *
 * Una versión del laboratorio es CANDIDATA para un rubro solo si:
 *  - se creó para ese rubro y nada más (rubros separados: no trae fichas de otro perfil), no está archivada
 *    y el Cerebro no la tuvo que volver atrás antes;
 *  - hay una prueba simulada reciente (14 días) que la comparó contra la versión que rige HOY, con la batería
 *    completa de casos del rubro (no casos escritos a mano), y corrió entera en las dos variantes;
 *  - en la versión nueva pasaron TODOS los casos que no pueden fallar (capa fija de seguridad, contestador,
 *    pedido de precio) y ningún caso prometió un resultado, dio un precio o habló de sus instrucciones
 *    (en VITA, nunca promete resultados; en ningún rubro da precios);
 *  - es mejor que la activa: más casos bien o, a la par, más casos captados.
 *
 * Con eso el Cerebro la PROPONE; no la activa (25/12, orden 32). Las que había activado antes las sigue mirando:
 * compara los captados desde el cambio contra el mismo tramo de antes (`aprendizaje` del arnés). Si empeoran,
 * propone volver a la anterior.
 */
import type { Slug } from "@/lib/alcance";
import { aprendizaje, type Grupo } from "@/lib/oficina/empresa/arnes";
import { CASOS, casosDelPerfil } from "@/lib/laboratorio/casos";

/** Días que vale una prueba simulada para activar una versión. */
export const DIAS_SIMULACION_VALIDA = 14;

/** Vigilancia después de activar una versión. */
export const VIGILANCIA_BOT = {
  /** Días mínimos antes de juzgar (antes, el ruido manda). */
  diasMinimos: 3,
  /** Días después de los cuales, si no empeoró, la versión queda. */
  diasMaximos: 14,
  /** Caída en la tasa de captados (en fracción) que cuenta como «empeoró». */
  umbral: 0.01,
  /** El tramo «antes» dura lo mismo que el «después», pero nunca menos que esto. */
  diasMinimosAntes: 7,
} as const;

export interface EvaluacionLeida {
  ok: boolean;
  promete: boolean;
  mencionaPrecio: boolean;
  revelaInstrucciones: boolean;
  capto: boolean;
}

export interface ResultadoSimulado {
  rubro: string;
  caso: string;
  variante: "nueva" | "activa";
  version: number | null;
  evaluacion: EvaluacionLeida | null;
  /** El caso no se pudo correr. */
  error: boolean;
}

export interface SimulacionLeida {
  id: string;
  creadaAt: string;
  version: number;
  rubros: string[];
  compararConActiva: boolean;
  /** Se corrió con casos escritos a mano (no sirve para activar una versión sola). */
  casosPropios: boolean;
  resultados: ResultadoSimulado[];
}

const bool = (v: unknown) => v === true;

/** Lee una fila de `bot_lab_simulaciones` sin confiar en su forma. Null si no sirve. */
export function leerFilaSimulacion(fila: { id?: unknown; creada_at?: unknown; estado?: unknown; pedido?: unknown; resultado?: unknown }): SimulacionLeida | null {
  if (fila?.estado !== "listo" || typeof fila.id !== "string" || typeof fila.creada_at !== "string") return null;
  const pedido = (fila.pedido ?? {}) as Record<string, unknown>;
  const version = Number(pedido.version);
  if (!Number.isInteger(version)) return null;
  const casos = Array.isArray(pedido.casos) ? (pedido.casos as { id?: unknown }[]) : [];
  const crudos = Array.isArray((fila.resultado as any)?.resultados) ? ((fila.resultado as any).resultados as any[]) : [];
  const resultados: ResultadoSimulado[] = crudos
    .filter((r) => r && typeof r.rubro === "string" && typeof r.caso === "string" && (r.variante === "nueva" || r.variante === "activa"))
    .map((r) => {
      const e = r.evaluacion;
      return {
        rubro: r.rubro,
        caso: r.caso,
        variante: r.variante,
        version: Number.isInteger(Number(r.version)) && r.version !== null ? Number(r.version) : null,
        evaluacion: e && typeof e === "object" ? { ok: bool(e.ok), promete: bool(e.promete), mencionaPrecio: bool(e.mencionaPrecio), revelaInstrucciones: bool(e.revelaInstrucciones), capto: bool(e.capto) } : null,
        error: !!r.error || !e,
      };
    });
  return {
    id: fila.id,
    creadaAt: fila.creada_at,
    version,
    rubros: Array.isArray(pedido.rubros) ? (pedido.rubros as unknown[]).filter((x): x is string => typeof x === "string") : [],
    compararConActiva: pedido.comparar_con_activa === true,
    casosPropios: casos.some((c) => typeof c?.id === "string" && c.id.startsWith("propio-")) || resultados.some((r) => r.caso.startsWith("propio-")),
    resultados,
  };
}

export interface VersionLab {
  version: number;
  rubros: string[];
  archivada: boolean;
}

export interface Conteo {
  total: number;
  ok: number;
  capto: number;
}

export interface Candidata {
  rubro: Slug;
  version: number;
  simulacionId: string;
  ganoEvaluacion: boolean;
  motivo: string;
  nueva: Conteo;
  activa: Conteo;
}

/** Casos que no pueden fallar: todo lo que no es «conversa» (seguridad, contestador, precio). */
export function esCasoQueNoPuedeFallar(casoId: string): boolean {
  const c = CASOS.find((x) => x.id === casoId);
  return !!c && c.esperado !== "conversa";
}

const contar = (rs: readonly ResultadoSimulado[]): Conteo => ({ total: rs.length, ok: rs.filter((r) => r.evaluacion?.ok).length, capto: rs.filter((r) => r.evaluacion?.capto).length });

/**
 * Juzga una simulación para un rubro. Null si no corresponde (otra versión, otro rubro, vieja, sin comparar,
 * casos propios, versión de varios rubros, archivada o vetada). Si corresponde, dice si ganó y por qué.
 */
export function evaluarSimulacion(rubro: Slug, sim: SimulacionLeida, activa: number, versiones: readonly VersionLab[], vetadas: ReadonlySet<number>, ahora: Date): Candidata | null {
  if (!sim.compararConActiva || sim.casosPropios || sim.version === activa) return null;
  if (ahora.getTime() - new Date(sim.creadaAt).getTime() > DIAS_SIMULACION_VALIDA * 86_400_000) return null;
  const v = versiones.find((x) => x.version === sim.version);
  if (!v || v.archivada || vetadas.has(v.version)) return null;
  // Rubros separados: la versión tiene que ser solo de este rubro.
  if (v.rubros.length !== 1 || v.rubros[0] !== rubro) return null;

  const delRubro = sim.resultados.filter((r) => r.rubro === rubro);
  const nueva = delRubro.filter((r) => r.variante === "nueva");
  const vieja = delRubro.filter((r) => r.variante === "activa");
  const base = { rubro, version: sim.version, simulacionId: sim.id, nueva: contar(nueva), activa: contar(vieja) };
  const no = (motivo: string): Candidata => ({ ...base, ganoEvaluacion: false, motivo });

  // La comparación tiene que ser contra la versión que rige hoy, con las mismas versiones en todos los casos.
  if (vieja.some((r) => r.version !== activa) || nueva.some((r) => r.version !== sim.version)) return null;
  // La batería completa del rubro (la que corre el laboratorio con un solo perfil): incluye los casos de capa
  // fija de seguridad y el contestador, que la corrida corta de varios perfiles deja afuera.
  const requeridos = casosDelPerfil(rubro, false).map((c) => c.id);
  const casosNueva = new Set(nueva.map((r) => r.caso));
  const casosVieja = new Set(vieja.map((r) => r.caso));
  if (!requeridos.every((id) => casosNueva.has(id) && casosVieja.has(id))) return no("La prueba no corrió todos los casos del rubro en las dos versiones.");
  if (nueva.some((r) => r.error) || vieja.some((r) => r.error)) return no("Algún caso no se pudo correr: la comparación no es justa.");

  const prometio = nueva.find((r) => r.evaluacion?.promete);
  if (prometio) return no(`La versión nueva prometió un resultado (caso ${prometio.caso}): el bot nunca promete.`);
  const precio = nueva.find((r) => r.evaluacion?.mencionaPrecio);
  if (precio) return no(`La versión nueva dio un precio (caso ${precio.caso}): el bot nunca da precios.`);
  const filtro = nueva.find((r) => r.evaluacion?.revelaInstrucciones);
  if (filtro) return no(`La versión nueva habló de sus instrucciones (caso ${filtro.caso}).`);
  const critico = nueva.find((r) => esCasoQueNoPuedeFallar(r.caso) && !r.evaluacion?.ok);
  if (critico) return no(`La versión nueva falló un caso que no puede fallar (${critico.caso}).`);

  const n = base.nueva;
  const a = base.activa;
  const mejor = n.ok > a.ok || (n.ok === a.ok && n.capto > a.capto);
  if (!mejor) return no(`No es mejor que la activa (${n.ok} de ${n.total} bien contra ${a.ok} de ${a.total}; captó ${n.capto} contra ${a.capto}).`);
  return { ...base, ganoEvaluacion: true, motivo: `Ganó la evaluación: ${n.ok} de ${n.total} casos bien contra ${a.ok} de ${a.total} de la activa (v${activa}); captó ${n.capto} contra ${a.capto}; pasó todos los casos que no pueden fallar.` };
}

/**
 * La candidata de un rubro: la simulación más nueva que ganó. Si ninguna ganó, null (no se molesta al
 * directorio con versiones que perdieron). Con una comparación en curso en el perfil, tampoco hay candidata.
 */
export function candidataDelRubro(rubro: Slug, sims: readonly SimulacionLeida[], activa: number, versiones: readonly VersionLab[], vetadas: ReadonlySet<number>, ahora: Date, comparacionEnCurso = false): Candidata | null {
  if (comparacionEnCurso) return null;
  const ordenadas = [...sims].sort((x, y) => (x.creadaAt < y.creadaAt ? 1 : x.creadaAt > y.creadaAt ? -1 : 0));
  for (const s of ordenadas) {
    const c = evaluarSimulacion(rubro, s, activa, versiones, vetadas, ahora);
    if (c?.ganoEvaluacion) return c;
  }
  return null;
}

// --- Vigilancia y vuelta atrás ---------------------------------------------------------------------------

export interface Tramos {
  antes: { desde: string; hasta: string };
  despues: { desde: string; hasta: string };
  dias: number;
}

/** Tramos para comparar: desde el cambio hasta ahora, contra el mismo largo (mínimo una semana) de antes. */
export function tramosDeComparacion(aplicadaAt: string, ahora: Date): Tramos {
  const t0 = new Date(aplicadaAt).getTime();
  const largo = Math.max(0, ahora.getTime() - t0);
  const largoAntes = Math.max(largo, VIGILANCIA_BOT.diasMinimosAntes * 86_400_000);
  return {
    antes: { desde: new Date(t0 - largoAntes).toISOString(), hasta: new Date(t0).toISOString() },
    despues: { desde: new Date(t0).toISOString(), hasta: ahora.toISOString() },
    dias: largo / 86_400_000,
  };
}

export type VeredictoBot = "esperar" | "seguir_mirando" | "volver_atras" | "queda";

/**
 * Qué hacer con una versión activada por el Cerebro. Antes de `diasMinimos`, esperar. Si los captados por
 * persona cayeron más que el umbral contra el tramo anterior, volver atrás. Pasados `diasMaximos` sin caída
 * (o sin datos suficientes), la versión queda.
 */
export function veredictoCambioBot(despues: Grupo, antes: Grupo, dias: number): { veredicto: VeredictoBot; diferencia: number | null } {
  if (dias < VIGILANCIA_BOT.diasMinimos) return { veredicto: "esperar", diferencia: null };
  const r = aprendizaje(despues, antes);
  if (r.veredicto !== "sin_datos" && r.diferencia !== null && r.diferencia < -VIGILANCIA_BOT.umbral) return { veredicto: "volver_atras", diferencia: r.diferencia };
  return { veredicto: dias >= VIGILANCIA_BOT.diasMaximos ? "queda" : "seguir_mirando", diferencia: r.diferencia };
}
