/**
 * Un solo punto de salida a Gemini para lo que no pasa por el turno del bot
 * (11/12, auditoría B: C1 y C2). Hace las tres cosas que ya hacen los bots:
 *
 *  1. consulta el tope de gasto del mes (`chequearTopeGemini`, el mismo que usa
 *     el agente en vivo); si frena, NO llama y devuelve `{ frenada: true }`
 *     para que quien llama siga por su camino sin IA;
 *  2. corta la llamada a los `tiempoMaximoMs` (aborta el pedido de verdad);
 *  3. anota el gasto en `agent_turn_logs`, la tabla de donde sale el tope.
 *
 * Por debajo del tope no cambia nada de lo que hace quien llama: recibe la
 * misma respuesta del modelo. Un error del proveedor (o el tiempo vencido) se
 * anota y se vuelve a lanzar, igual que antes.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { identificadorModelo } from "@/lib/agentes/modelo";
import { AREA_TO_RUBRO_ID } from "@/lib/rubros";
import { chequearTopeGemini, leerConfigPresupuesto } from "./servidor";
import {
  CONFIG_PRESUPUESTO_POR_DEFECTO,
  filaGastoIA,
  TIEMPO_MAXIMO_IA_MS,
  tokensDeRespuestaGemini,
  type ConfigPresupuesto,
  type DecisionPresupuesto,
  type GastoLlamadaIA,
  type ModoTope,
  type UsoGastoIA,
} from "./reglas";
import { conTiempoMaximo } from "./tiempo";
import { filaGastoClaude, type GastoClaude } from "@/lib/claude/precios";

export interface PedidoIA {
  /** Perfil que paga: `area` o `rubroId` (sin perfil, suma solo al mes). */
  quien: { area?: string | null; rubroId?: string | null };
  /** Etiqueta del registro (agent_turn_logs.uso). */
  uso: UsoGastoIA;
  /** Qué parte del panel llamó (queda en `herramientas`, sin datos de personas). */
  herramientas: string[];
  tiempoMaximoMs?: number;
  /** Cargo fijo aparte de los tokens (la búsqueda de Google). */
  cargoFijoUsd?: number;
  /** Señal de quien llama (por ejemplo, su propio presupuesto de tiempo). */
  senal?: AbortSignal | null;
  /** Modelo que se anota (por defecto, el activo). */
  modelo?: string;
  /**
   * ¿Hay una persona esperando? Si no se puede medir el gasto, lo «en vivo»
   * sigue con límite por minuto y lo de fondo espera. Por defecto, en vivo
   * solo el uso «conversacion».
   */
  enVivo?: boolean;
}

export type ResultadoIA<R> = { frenada: true; decision: DecisionPresupuesto } | { frenada: false; respuesta: R };

/** Dependencias separables para las pruebas (sin base ni red). */
export interface DepsLlamadaIA {
  chequear: (quien: PedidoIA["quien"], modo: ModoTope) => Promise<DecisionPresupuesto>;
  anotar: (g: GastoLlamadaIA) => Promise<void>;
  ahora: () => number;
}

let _config: { at: number; config: ConfigPresupuesto } | null = null;
async function configConMemoria(): Promise<ConfigPresupuesto> {
  if (_config && Date.now() - _config.at < 60_000) return _config.config;
  const config = await leerConfigPresupuesto().catch(() => CONFIG_PRESUPUESTO_POR_DEFECTO);
  _config = { at: Date.now(), config };
  return config;
}

/** Anota el gasto en agent_turn_logs. Nunca lanza: un registro fallido no corta la tarea. */
export async function anotarGastoIA(g: GastoLlamadaIA): Promise<void> {
  try {
    const { error } = await createAdminClient()
      .from("agent_turn_logs" as any)
      .insert(filaGastoIA(g, await configConMemoria()) as any);
    if (error) console.error("[gasto-sin-registrar] No se pudo guardar el gasto de IA (no se cuenta en el tope):", error.message, { uso: g.uso, herramientas: g.herramientas });
  } catch (err) {
    console.error("[gasto-sin-registrar] No se pudo guardar el gasto de IA:", err instanceof Error ? err.message : err);
  }
}

/**
 * Anota el gasto de una llamada a Claude en claude_gasto (11/12): es la tabla
 * del tope de Claude, separado del de Gemini (agent_turn_logs no se toca).
 * Nunca lanza.
 */
export async function anotarGastoClaude(g: GastoClaude): Promise<void> {
  try {
    const { error } = await createAdminClient()
      .from("claude_gasto" as any)
      .insert(filaGastoClaude(g) as any);
    if (error) console.error("[gasto-sin-registrar] No se pudo guardar el gasto de Claude (no se cuenta en el tope):", error.message, { origen: g.origen });
  } catch (err) {
    console.error("[gasto-sin-registrar] No se pudo guardar el gasto de Claude:", err instanceof Error ? err.message : err);
  }
}

const DEPS: DepsLlamadaIA = { chequear: (q, modo) => chequearTopeGemini(q, new Date(), modo), anotar: anotarGastoIA, ahora: () => Date.now() };

function textoDe(r: unknown): string {
  const partes = ((r as any)?.candidates?.[0]?.content?.parts ?? []) as any[];
  return partes.map((p) => (typeof p?.text === "string" ? p.text : "")).join("");
}

/**
 * Llama a Gemini pasando por el tope, con tiempo máximo y anotando el gasto.
 * `llamar` recibe la señal de corte: pasala como `config.abortSignal`.
 */
export async function llamarGemini<R>(pedido: PedidoIA, llamar: (senal: AbortSignal) => Promise<R>, deps: DepsLlamadaIA = DEPS): Promise<ResultadoIA<R>> {
  const modo: ModoTope = (pedido.enVivo ?? pedido.uso === "conversacion") ? "en_vivo" : "fondo";
  const decision = await deps.chequear(pedido.quien, modo);
  if (decision.bloquea) return { frenada: true, decision };
  const rubroId = pedido.quien.rubroId ?? (pedido.quien.area ? AREA_TO_RUBRO_ID[pedido.quien.area] ?? null : null);
  const base = { rubroId, uso: pedido.uso, herramientas: pedido.herramientas, modelo: pedido.modelo ?? identificadorModelo(), cargoFijoUsd: pedido.cargoFijoUsd };
  const inicio = deps.ahora();
  try {
    const respuesta = await conTiempoMaximo(llamar, pedido.tiempoMaximoMs ?? TIEMPO_MAXIMO_IA_MS, pedido.senal);
    await deps.anotar({ ...base, tokens: tokensDeRespuestaGemini(respuesta), latenciaMs: deps.ahora() - inicio, resultado: (textoDe(respuesta) || (respuesta as any)?.text) ? "enviado" : "sin_texto" });
    return { frenada: false, respuesta };
  } catch (err) {
    // El cargo fijo (búsqueda) se anota aunque falle: no sabemos si Google ya la cobró.
    await deps.anotar({ ...base, tokens: { entrada: 0, salida: 0 }, latenciaMs: deps.ahora() - inicio, resultado: "error", error: err instanceof Error ? err.message : String(err) });
    throw err;
  }
}

/** Para quien devuelve un error en vez de seguir sin IA (por ejemplo, la propuesta en PDF). */
export class IAFrenadaPorTopeError extends Error {
  constructor(public readonly decision: DecisionPresupuesto) {
    super(`La IA está frenada por el tope de gasto: ${decision.motivo || "se llegó al presupuesto del mes."}`);
    this.name = "IAFrenadaPorTopeError";
  }
}
