/**
 * Tope de gasto de Gemini para los bots (22/11). Reglas puras, sin red.
 *
 * Presupuesto autorizado el 20/10: USD 30 por mes para los bots. El gasto se
 * mide con lo que ya guarda el panel en cada turno (`agent_turn_logs`:
 * tokens de entrada, de salida y de razonamiento) multiplicado por un precio
 * por millón de tokens configurable. Si el precio real es otro, se corrige
 * desde la configuración sin tocar código; conviene que el precio cargado sea
 * algo mayor al real: el tope se activa antes, nunca después.
 *
 * Estados, de menos a más severo:
 *  - libre: por debajo de todo.
 *  - aviso: el mes llegó al 80 % del presupuesto (se avisa; el bot sigue igual).
 *  - tope_dia: el perfil llegó a su tope del día. Por defecto es SOLO AVISO
 *    (22/11, Dirección): se mide y se avisa en Salud y a los dispositivos,
 *    pero el bot sigue respondiendo, porque los precios por token son
 *    estimados y no están verificados. Con `frenoDiario: true` en
 *    `system_settings.presupuesto_gemini` vuelve a frenar a ese perfil hasta
 *    la medianoche de Argentina.
 *  - tope_mes: el mes llegó al 100 % (el bot deja de usar la IA en todos los
 *    perfiles hasta que el dueño suba el presupuesto o empiece otro mes).
 *
 * Por debajo del tope el comportamiento de los bots no cambia.
 */

export const CLAVE_PRESUPUESTO_GEMINI = "presupuesto_gemini";

/**
 * 11/12 (ORDENES 19): el mismo sistema de presupuesto sirve a dos proveedores,
 * cada uno con su tope separado: Gemini (bots, Jarvis, Oficina; USD 30) y
 * Claude (la pantalla Claude y el interruptor «Usar Claude»; USD 100).
 */
export type ProveedorIA = "gemini" | "claude";
export const CLAVE_PRESUPUESTO_CLAUDE = "presupuesto_claude";

export interface ConfigPresupuesto {
  /** USD por mes para todos los bots (autorizado 20/10). */
  mensualUsd: number;
  /** Fracción del mes a partir de la cual se avisa (0,8 = 80 %). */
  avisoFraccion: number;
  /** Tope diario por perfil, en USD. */
  topeDiarioPorPerfilUsd: number;
  /** Precios del modelo, en USD por millón de tokens. */
  precioEntradaMillon: number;
  precioSalidaMillon: number;
  /** Interruptor general: con false no se frena nada (solo se mide y se avisa). */
  frenar: boolean;
  /**
   * 22/11 (Dirección): ¿el tope DIARIO por perfil corta al bot? Por defecto no:
   * es solo aviso, porque los precios por token son estimados y sin verificar.
   * El tope del MES sí frena (si `frenar` está encendido).
   */
  frenoDiario: boolean;
}

/**
 * Valores por defecto. El promedio diario del presupuesto es USD 1,00 por día
 * (30 / 30); cada perfil puede gastar hasta USD 0,40 por día (un día con mucha
 * campaña no se corta) y el tope del mes sigue siendo la última barrera.
 * Los precios son una estimación conservadora de un modelo «Flash».
 */
export const CONFIG_PRESUPUESTO_POR_DEFECTO: ConfigPresupuesto = {
  mensualUsd: 30,
  avisoFraccion: 0.8,
  topeDiarioPorPerfilUsd: 0.4,
  precioEntradaMillon: 0.3,
  precioSalidaMillon: 2.5,
  frenar: true,
  frenoDiario: false,
};

/**
 * Tope de Claude (11/12): USD 100 al mes, separado del de Gemini, aviso al 80 %
 * y corte al 100 %. Sin tope diario (lo usan solo los dueños: el tope diario
 * queda igual al mensual). Los precios por token no se usan: cada modelo tiene
 * el suyo (src/lib/claude/precios.ts).
 */
export const CONFIG_PRESUPUESTO_CLAUDE_POR_DEFECTO: ConfigPresupuesto = {
  mensualUsd: 100,
  avisoFraccion: 0.8,
  topeDiarioPorPerfilUsd: 100,
  precioEntradaMillon: 0,
  precioSalidaMillon: 0,
  frenar: true,
  frenoDiario: false,
};

/** Clave de `system_settings` y valores por defecto de cada proveedor. Pura. */
export function presupuestoDe(proveedor: ProveedorIA): { clave: string; defecto: ConfigPresupuesto } {
  return proveedor === "claude"
    ? { clave: CLAVE_PRESUPUESTO_CLAUDE, defecto: CONFIG_PRESUPUESTO_CLAUDE_POR_DEFECTO }
    : { clave: CLAVE_PRESUPUESTO_GEMINI, defecto: CONFIG_PRESUPUESTO_POR_DEFECTO };
}

function num(v: unknown, def: number, min: number, max: number): number {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  if (!Number.isFinite(n) || n < min || n > max) return def;
  return n;
}

/** Mezcla lo guardado con los valores por defecto; lo inválido vuelve al valor por defecto. Pura. */
export function normalizarConfig(crudo: unknown, d: ConfigPresupuesto = CONFIG_PRESUPUESTO_POR_DEFECTO): ConfigPresupuesto {
  const v = (crudo && typeof crudo === "object" ? crudo : {}) as Record<string, unknown>;
  return {
    mensualUsd: num(v.mensualUsd, d.mensualUsd, 1, 10_000),
    avisoFraccion: num(v.avisoFraccion, d.avisoFraccion, 0.1, 1),
    topeDiarioPorPerfilUsd: num(v.topeDiarioPorPerfilUsd, d.topeDiarioPorPerfilUsd, 0.01, 1_000),
    precioEntradaMillon: num(v.precioEntradaMillon, d.precioEntradaMillon, 0, 1_000),
    precioSalidaMillon: num(v.precioSalidaMillon, d.precioSalidaMillon, 0, 1_000),
    frenar: typeof v.frenar === "boolean" ? v.frenar : d.frenar,
    frenoDiario: typeof v.frenoDiario === "boolean" ? v.frenoDiario : d.frenoDiario,
  };
}

export interface TokensTurno {
  entrada: number;
  salida: number;
  /** Los tokens de razonamiento se cobran como salida. */
  razonamiento?: number;
}

/** Costo estimado en USD de un uso del modelo. Pura. */
export function costoEstimadoUsd(t: TokensTurno, c: Pick<ConfigPresupuesto, "precioEntradaMillon" | "precioSalidaMillon">): number {
  const entrada = Math.max(0, Number(t.entrada) || 0);
  const salida = Math.max(0, Number(t.salida) || 0) + Math.max(0, Number(t.razonamiento) || 0);
  const v = (entrada * c.precioEntradaMillon + salida * c.precioSalidaMillon) / 1_000_000;
  return Math.round(v * 1_000_000) / 1_000_000;
}

/**
 * 06/12: cargo fijo de cada búsqueda de Google con Gemini, que se cobra aparte
 * de los tokens. Valor conservador (USD 35 cada 1000 búsquedas, el más alto de
 * la lista de precios de Gemini) hasta confirmarlo en la factura.
 * Fuente a revisar: página oficial de precios de la API de Gemini, sección
 * «Grounding with Google Search» (ai.google.dev/gemini-api/docs/pricing). Sin
 * red desde la copia de trabajo no se pudo confirmar la tarifa vigente
 * (arreglos 06/12): queda anotado como valor a revisar en docs/plan-0512/jarvis.md.
 */
export const COSTO_BUSQUEDA_GOOGLE_USD = 0.035;

/**
 * Tokens de entrada equivalentes a un monto en USD con el precio configurado.
 * El tope se calcula con tokens: así un cargo fijo (la búsqueda) suma al mismo
 * cálculo sin migrar la base. Si el precio de entrada es 0, se usa el de
 * salida; si los dos son 0, no hay cómo expresarlo (0). Pura.
 */
export function tokensEquivalentesUsd(usd: number, c: Pick<ConfigPresupuesto, "precioEntradaMillon" | "precioSalidaMillon">): { entrada: number; salida: number } {
  const monto = Math.max(0, Number(usd) || 0);
  if (monto === 0) return { entrada: 0, salida: 0 };
  if (c.precioEntradaMillon > 0) return { entrada: Math.ceil((monto * 1_000_000) / c.precioEntradaMillon), salida: 0 };
  if (c.precioSalidaMillon > 0) return { entrada: 0, salida: Math.ceil((monto * 1_000_000) / c.precioSalidaMillon) };
  return { entrada: 0, salida: 0 };
}

export type EstadoPresupuesto = "libre" | "aviso" | "tope_dia" | "tope_mes";

export interface DecisionPresupuesto {
  estado: EstadoPresupuesto;
  /** true = el bot no debe llamar a la IA ahora. */
  bloquea: boolean;
  gastoMesUsd: number;
  gastoDiaPerfilUsd: number;
  porcentajeMes: number;
  motivo: string;
}

const usd = (n: number) => `USD ${n.toFixed(2).replace(".", ",")}`;

/** Decide qué corresponde con el gasto del mes y el del día del perfil. Pura. */
export function evaluarPresupuesto(gasto: { mesUsd: number; diaPerfilUsd: number }, config: ConfigPresupuesto): DecisionPresupuesto {
  const mes = Math.max(0, gasto.mesUsd);
  const dia = Math.max(0, gasto.diaPerfilUsd);
  const porcentajeMes = Math.round((mes / config.mensualUsd) * 1000) / 10;
  const base = { gastoMesUsd: mes, gastoDiaPerfilUsd: dia, porcentajeMes };
  if (mes >= config.mensualUsd) {
    return { ...base, estado: "tope_mes", bloquea: config.frenar, motivo: `El gasto del mes (${usd(mes)}) llegó al presupuesto de ${usd(config.mensualUsd)}.` };
  }
  if (dia >= config.topeDiarioPorPerfilUsd) {
    // 22/11: el tope del día solo corta si se encendió `frenoDiario` (por defecto es aviso).
    return { ...base, estado: "tope_dia", bloquea: config.frenar && config.frenoDiario, motivo: `El perfil llegó a su tope de hoy (${usd(dia)} de ${usd(config.topeDiarioPorPerfilUsd)}).` };
  }
  if (mes >= config.mensualUsd * config.avisoFraccion) {
    return { ...base, estado: "aviso", bloquea: false, motivo: `El mes lleva ${usd(mes)} de ${usd(config.mensualUsd)} (${porcentajeMes} %).` };
  }
  return { ...base, estado: "libre", bloquea: false, motivo: "" };
}

/** Fila que devuelve la función `gasto_gemini_resumen` (una por rubro). */
export interface FilaGasto {
  rubro_id: string | null;
  tokens_entrada_dia: number;
  tokens_salida_dia: number;
  tokens_entrada_mes: number;
  tokens_salida_mes: number;
  turnos_topeados_dia?: number;
}

export interface GastoCalculado {
  mesUsd: number;
  porRubro: Record<string, { diaUsd: number; mesUsd: number; topeadosDia: number }>;
}

/** Pasa las filas de la base a USD por rubro y total del mes. Pura. */
export function calcularGasto(filas: FilaGasto[], config: ConfigPresupuesto): GastoCalculado {
  const porRubro: GastoCalculado["porRubro"] = {};
  let mesUsd = 0;
  for (const f of filas) {
    const dia = costoEstimadoUsd({ entrada: Number(f.tokens_entrada_dia), salida: Number(f.tokens_salida_dia) }, config);
    const mes = costoEstimadoUsd({ entrada: Number(f.tokens_entrada_mes), salida: Number(f.tokens_salida_mes) }, config);
    mesUsd += mes;
    // Lo que no es de ningún rubro (por ejemplo, un análisis sin perfil) suma al mes y a ningún día de perfil.
    if (f.rubro_id) {
      const prev = porRubro[f.rubro_id] ?? { diaUsd: 0, mesUsd: 0, topeadosDia: 0 };
      porRubro[f.rubro_id] = { diaUsd: prev.diaUsd + dia, mesUsd: prev.mesUsd + mes, topeadosDia: prev.topeadosDia + Number(f.turnos_topeados_dia ?? 0) };
    }
  }
  return { mesUsd: Math.round(mesUsd * 1_000_000) / 1_000_000, porRubro };
}

/** Marca con que el turno registra que el tope lo frenó (para contarlo en Salud). */
export const MARCA_TOPE_GASTO = "tope_gasto";

/** Primer día del mes en Argentina (UTC-3) como instante UTC. Pura. */
export function inicioDeMesArgentina(ahora: Date): Date {
  const art = new Date(ahora.getTime() - 3 * 3_600_000);
  return new Date(Date.UTC(art.getUTCFullYear(), art.getUTCMonth(), 1) + 3 * 3_600_000);
}

/** Mes en hora de Argentina (AAAA-MM), para las claves de aviso. Pura. */
export function mesAr(ahora: Date): string {
  return new Date(ahora.getTime() - 3 * 3_600_000).toISOString().slice(0, 7);
}

/** Aviso de gasto (80 % del mes) y de tope: texto sin datos de personas. Pura. */
/** Aviso del tope de Claude (al 80 % y al 100 % del mes). Pura. */
export function textoAvisoPresupuestoClaude(d: DecisionPresupuesto): { title: string; body: string; url: string } {
  if (d.estado === "tope_mes") return { title: "Claude llegó al tope del mes", body: `${d.motivo} Claude queda en pausa hasta el mes que viene o hasta que suban el tope; Jarvis y la Oficina siguen con Gemini.`, url: "/claude" };
  return { title: "Claude al 80 % del mes", body: `${d.motivo} Tocá para verlo.`, url: "/claude" };
}

export function textoAvisoPresupuesto(d: DecisionPresupuesto, perfilNombre?: string): { title: string; body: string; url: string } {
  if (d.estado === "tope_mes") return { title: "Tope de gasto de IA alcanzado", body: `${d.motivo} Los bots derivan a una persona. Tocá para verlo en Salud.`, url: "/salud" };
  if (d.estado === "tope_dia") {
    const efecto = d.bloquea ? "Hasta la medianoche el bot deriva a una persona." : "Es solo un aviso: el bot sigue respondiendo.";
    return { title: `Tope diario de IA${perfilNombre ? ` · ${perfilNombre}` : ""}`, body: `${d.motivo} ${efecto} Tocá para verlo en Salud.`, url: "/salud" };
  }
  return { title: "Gasto de IA al 80 % del mes", body: `${d.motivo} Tocá para verlo en Salud.`, url: "/salud" };
}

// ---------------------------------------------------------------------------
// 11/12 (auditoría B, C1 y C2): un solo punto de salida a Gemini para lo que
// corre sin una persona delante (seguimiento, análisis de Marketing,
// relectura, transcripción, propuesta en PDF…). Estas son sus reglas puras;
// la llamada está en ./llamada.
// ---------------------------------------------------------------------------

/** Usos que acepta `agent_turn_logs.uso` (restricción de las migraciones 0638, 0652 y 0690). */
export type UsoGastoIA = "conversacion" | "analisis" | "evaluacion_plantillas" | "recontacto" | "oficina" | "cerebro";

/** Tiempo máximo por llamada cuando quien llama no indica otro. Por debajo de los 60 s del latido. */
export const TIEMPO_MAXIMO_IA_MS = 20_000;

/** Tokens que informa Gemini en `usageMetadata` (el razonamiento se cobra como salida). Pura. */
export function tokensDeRespuestaGemini(r: unknown): Required<TokensTurno> {
  const u = ((r as any)?.usageMetadata ?? {}) as Record<string, unknown>;
  const n = (v: unknown) => {
    const x = Number(v);
    return Number.isFinite(x) && x > 0 ? Math.round(x) : 0;
  };
  return { entrada: n(u.promptTokenCount), salida: n(u.candidatesTokenCount), razonamiento: n(u.thoughtsTokenCount) };
}

export interface GastoLlamadaIA {
  rubroId: string | null;
  uso: UsoGastoIA;
  herramientas: string[];
  modelo: string;
  tokens: TokensTurno;
  latenciaMs: number;
  resultado: "enviado" | "sin_texto" | "error";
  error?: string | null;
  /** Cargo fijo aparte de los tokens (la búsqueda de Google): se suma como tokens equivalentes. */
  cargoFijoUsd?: number;
}

/**
 * Fila de `agent_turn_logs` para una llamada a Gemini: la misma tabla que usan
 * los bots, así el gasto cuenta para el tope único del mes. Sin datos de
 * personas: solo tokens, tiempos y etiquetas. Pura.
 */
export function filaGastoIA(g: GastoLlamadaIA, config: Pick<ConfigPresupuesto, "precioEntradaMillon" | "precioSalidaMillon">): Record<string, unknown> {
  const extra = g.cargoFijoUsd && g.cargoFijoUsd > 0 ? tokensEquivalentesUsd(g.cargoFijoUsd, config) : { entrada: 0, salida: 0 };
  const entrada = Math.max(0, Math.round(Number(g.tokens.entrada) || 0)) + extra.entrada;
  const salida = Math.max(0, Math.round(Number(g.tokens.salida) || 0)) + extra.salida;
  const razonamiento = Math.max(0, Math.round(Number(g.tokens.razonamiento) || 0));
  return {
    experiment_id: null,
    candidato: null,
    opportunity_id: null,
    conversation_id: null,
    rubro_id: g.rubroId,
    proveedor: "gemini_api",
    modelo_pedido: g.modelo,
    modelo_respuesta: null,
    llamadas: 1,
    tokens_entrada: entrada,
    tokens_salida: salida,
    tokens_razonamiento: razonamiento,
    costo_usd: costoEstimadoUsd({ entrada, salida, razonamiento }, config),
    latencia_ms: Math.max(0, Math.round(g.latenciaMs)),
    herramientas: [...g.herramientas, ...(extra.entrada || extra.salida ? [`cargo_fijo_usd:${g.cargoFijoUsd}`] : [])],
    resultado: g.resultado,
    validador_motivos: [],
    error: g.error ? String(g.error).slice(0, 500) : null,
    uso: g.uso,
  };
}

// ---------------------------------------------------------------------------
// 11/12 noche (auditoría B4): qué hace el tope de Gemini si no puede leer el
// gasto. Antes devolvía «libre» y dejaba pasar todo. Ahora:
//  1. con una lectura buena de las últimas 6 horas y del mismo mes, decide con
//     ella (el gasto del mes solo sube: si ya estaba en el tope, sigue frenado);
//  2. sin lectura, lo que corre de fondo (análisis, Oficina, recontacto,
//     cerebro…) espera hasta poder medir;
//  3. sin lectura, lo que tiene a una persona esperando (el bot que responde,
//     Jarvis, el asistente, el chat) sigue, con un máximo de llamadas por
//     minuto en esta instancia del servidor.
// ---------------------------------------------------------------------------

/** «en_vivo»: hay una persona esperando la respuesta. «fondo»: tarea sin nadie delante. */
export type ModoTope = "en_vivo" | "fondo";

/** Edad máxima de la última lectura buena para seguir decidiendo con ella. */
export const LECTURA_VIEJA_MAXIMA_MS = 6 * 3_600_000;

/** Llamadas en vivo por minuto (por instancia) que pasan cuando no hay ninguna lectura. */
export const LLAMADAS_SIN_MEDIR_POR_MINUTO = 10;

export interface LecturaGuardada {
  at: number;
  config: ConfigPresupuesto;
  mesUsd: number;
  diaPerfilUsd: number;
}

const diaAr = (ms: number) => new Date(ms - 3 * 3_600_000).toISOString().slice(0, 10);

/**
 * Decisión cuando la lectura del gasto falló. `cuenta` = true si la llamada
 * usa uno de los cupos por minuto sin medir (quien llama lo anota). Pura.
 */
export function decidirSinLectura(p: { ahora: Date; anterior: LecturaGuardada | null; modo: ModoTope; llamadasSinMedirUltimoMinuto: number }): { decision: DecisionPresupuesto; cuenta: boolean } {
  const t = p.ahora.getTime();
  const a = p.anterior;
  if (a && t - a.at >= 0 && t - a.at < LECTURA_VIEJA_MAXIMA_MS && mesAr(new Date(a.at)) === mesAr(p.ahora)) {
    const diaPerfilUsd = diaAr(a.at) === diaAr(t) ? a.diaPerfilUsd : 0;
    return { decision: evaluarPresupuesto({ mesUsd: a.mesUsd, diaPerfilUsd }, a.config), cuenta: false };
  }
  const frenada = { estado: "tope_mes" as const, bloquea: true, gastoMesUsd: 0, gastoDiaPerfilUsd: 0, porcentajeMes: 0 };
  if (p.modo === "fondo") {
    return { decision: { ...frenada, motivo: "No pude medir el gasto de Gemini: las tareas de fondo esperan hasta poder medirlo." }, cuenta: false };
  }
  if (Math.max(0, p.llamadasSinMedirUltimoMinuto) >= LLAMADAS_SIN_MEDIR_POR_MINUTO) {
    return { decision: { ...frenada, motivo: `No pude medir el gasto de Gemini y ya pasaron ${LLAMADAS_SIN_MEDIR_POR_MINUTO} respuestas sin medir en este minuto.` }, cuenta: false };
  }
  return { decision: { estado: "libre", bloquea: false, gastoMesUsd: 0, gastoDiaPerfilUsd: 0, porcentajeMes: 0, motivo: "Sin medir el gasto de Gemini: respuesta con límite por minuto." }, cuenta: true };
}
