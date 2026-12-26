/**
 * Jarvis con Claude (11/12, ORDENES 19): el mismo bucle de herramientas que
 * corre con Gemini (hasta 8 vueltas, mismos plazos y mismas herramientas), pero
 * llamando a Claude. Recibe el historial y las declaraciones en el formato de
 * Gemini y los convierte (src/lib/claude/mensajes.ts). El gasto va a
 * claude_gasto (tope de Claude), no al de Gemini.
 */
import { claude, mensajeErrorClaude } from "./cliente";
import { parametrosDeModelo } from "./modelos";
import { avisoDeCorte, contenidosGeminiAClaude, declaracionesAHerramientas, textoDeBloques, type MensajeClaude } from "./mensajes";
import { usoDeRespuesta, type OrigenGastoClaude, type UsoClaude } from "./precios";
import { anotarGastoClaude } from "@/lib/presupuesto/llamada";
import type { MotorClaude } from "@/lib/ia/motor";
import { conLimite, JarvisSinTiempoError, PLAZOS_JARVIS, planDeHerramientas, plazoParaHerramienta, SALIDA_HERRAMIENTA_VENCIDA, salidaLiviana } from "@/lib/jarvis/sin-ia";

/** Claude piensa antes de responder: cada llamada puede usar todo lo que queda del total (no solo 15 s). */
const PLAZOS_CLAUDE = { porLlamadaMs: PLAZOS_JARVIS.totalMs, totalMs: PLAZOS_JARVIS.totalMs, minimoPorVueltaMs: PLAZOS_JARVIS.minimoPorVueltaMs };

function plazo(inicio: number, totalMs: number): number {
  const queda = totalMs - Math.max(0, Date.now() - inicio);
  if (queda < PLAZOS_CLAUDE.minimoPorVueltaMs) return 0;
  return Math.min(totalMs, queda);
}

/** 20/12: `plazoTotalMs` acota la charla cuando Claude entra de respaldo (ya se gastó tiempo con Gemini); `etiqueta` queda en el registro de uso. */
export interface OpcionesBucleClaude {
  plazoTotalMs?: number;
  etiqueta?: string | null;
  /** 25/12: el uso de cada vuelta, para sumar el gasto del turno en curso y conciliar con el costo real. */
  alUso?: (uso: Required<UsoClaude>) => void;
  /** 25/12: antes de cada vuelta nueva, ¿lo gastado en este turno todavía deja seguir? */
  frenar?: () => Error | null;
}

export async function bucleConHerramientasClaude(
  contents: unknown[],
  sistema: string,
  declaraciones: unknown[],
  ejecutarUna: (nombre: string, args: Record<string, unknown>) => Promise<Record<string, unknown>>,
  motor: MotorClaude,
  origen: OrigenGastoClaude = "jarvis",
  opciones: OpcionesBucleClaude = {}
): Promise<string> {
  const totalMs = Math.min(PLAZOS_CLAUDE.totalMs, Math.max(0, opciones.plazoTotalMs ?? PLAZOS_CLAUDE.totalMs));
  const mensajes: MensajeClaude[] = contenidosGeminiAClaude(contents, { imagenes: motor.modelo.imagenes, pdf: motor.modelo.pdf });
  const tools = declaracionesAHerramientas(declaraciones);
  const params = parametrosDeModelo(motor.modelo, motor.esfuerzo, 8_000);
  const inicio = Date.now();
  const uso: Required<UsoClaude> = { entrada: 0, salida: 0, cacheEscritura: 0, cacheLectura: 0 };
  let llamadas = 0;
  const anotar = (resultado: "enviado" | "sin_texto" | "error", error?: string | null) =>
    llamadas === 0 && resultado !== "error"
      ? Promise.resolve()
      : anotarGastoClaude({ origen, modelo: motor.modelo.id, precio: motor.modelo.precio, uso, llamadas, latenciaMs: Date.now() - inicio, resultado, error: error ?? (resultado === "error" ? null : opciones.etiqueta) });

  try {
    for (let i = 0; i < 8; i++) {
      const ms = plazo(inicio, totalMs);
      if (ms === 0) throw new JarvisSinTiempoError("total", totalMs);
      const sinPlata = i > 0 ? opciones.frenar?.() : null;
      if (sinPlata) throw sinPlata;
      let r: any;
      try {
        r = await claude().messages.create(
          { model: motor.modelo.id, ...params, system: sistema, messages: mensajes, ...(tools.length > 0 ? { tools, tool_choice: { type: "auto" } } : {}) } as any,
          { timeout: ms, maxRetries: 0 }
        );
      } catch (e) {
        if (e instanceof Error && /timed? ?out/i.test(e.name + e.message)) throw new JarvisSinTiempoError("total", totalMs);
        throw new Error(mensajeErrorClaude(e));
      }
      llamadas++;
      const u = usoDeRespuesta(r.usage);
      uso.entrada += u.entrada;
      uso.salida += u.salida;
      uso.cacheEscritura += u.cacheEscritura;
      uso.cacheLectura += u.cacheLectura;
      opciones.alUso?.(u);
      if (r.stop_reason === "refusal") {
        await anotar("sin_texto", "refusal");
        return avisoDeCorte("refusal") ?? "";
      }
      const pedidas = ((r.content ?? []) as any[]).filter((b) => b?.type === "tool_use");
      if (r.stop_reason !== "tool_use" || pedidas.length === 0) {
        const texto = textoDeBloques(r.content);
        await anotar(texto ? "enviado" : "sin_texto");
        return texto;
      }
      // La respuesta completa vuelve al historial tal cual (incluidos los bloques de pensamiento).
      mensajes.push({ role: "assistant", content: r.content });
      const correr = async (b: any): Promise<Record<string, unknown>> => {
        const limite = plazoParaHerramienta(inicio, Date.now(), totalMs);
        if (limite === 0) return { ...SALIDA_HERRAMIENTA_VENCIDA };
        const VENCIDA = Symbol("vencida");
        try {
          const salida = await conLimite<Record<string, unknown> | typeof VENCIDA>(ejecutarUna(String(b.name ?? ""), (b.input ?? {}) as Record<string, unknown>), limite, VENCIDA);
          return salida === VENCIDA ? { ...SALIDA_HERRAMIENTA_VENCIDA } : salidaLiviana(salida);
        } catch (err) {
          return { error: String((err as Error)?.message ?? err).slice(0, 200) };
        }
      };
      const plan = planDeHerramientas(pedidas.map((b) => String(b.name ?? "")));
      const salidas: Record<string, unknown>[] = new Array(pedidas.length);
      if (plan.enSerie) {
        for (const k of plan.orden) salidas[k] = await correr(pedidas[k]);
      } else {
        (await Promise.all(pedidas.map(correr))).forEach((x, k) => (salidas[k] = x));
      }
      mensajes.push({
        role: "user",
        content: pedidas.map((b, k) => ({ type: "tool_result", tool_use_id: String(b.id), content: JSON.stringify(salidas[k] ?? {}), ...("error" in (salidas[k] ?? {}) ? { is_error: true } : {}) })),
      });
    }
    await anotar("sin_texto");
    return "";
  } catch (e) {
    await anotar("error", e instanceof Error ? e.message : String(e));
    throw e;
  }
}
