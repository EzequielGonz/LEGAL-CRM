/**
 * Jarvis con Claude (11/12, ORDENES 19): el bucle común (`asistente/bucle.ts`) con el conector de Claude. Acá queda solo
 * lo propio: cuánto puede pensar, qué dice si se niega y su gasto, que va a claude_gasto y no al de Gemini.
 */
import { claude } from "./cliente";
import { avisoDeCorte } from "./mensajes";
import { costoClaudeUsd, type OrigenGastoClaude } from "./precios";
import { aConversacion, aHerramientas, correrBucle, type AvanceBucle } from "@/lib/asistente/bucle";
import { conectorClaude } from "@/lib/ia/conectores/claude";
import { ErrorConversar } from "@/lib/ia/conectores/tipos";
import { anotarGastoClaude } from "@/lib/presupuesto/llamada";
import type { MotorClaude } from "@/lib/ia/motor";
import { PLAZOS_JARVIS } from "@/lib/jarvis/sin-ia";

/** 20/12: `plazoTotalMs` acota la charla cuando Claude entra de respaldo (ya se gastó tiempo con Gemini); `etiqueta` queda en el registro de uso. */
export interface OpcionesBucleClaude {
  plazoTotalMs?: number;
  etiqueta?: string | null;
  /** 25/12: el costo de cada vuelta, para sumar el gasto del turno en curso y conciliar con el costo real. */
  alCosto?: (usd: number) => void;
  /** 25/12: antes de cada vuelta nueva, ¿lo gastado en este turno todavía deja seguir? */
  frenar?: () => Error | null;
  avance?: AvanceBucle;
  senal?: AbortSignal;
}

export async function bucleConHerramientasClaude(
  contents: unknown[],
  sistema: string,
  declaraciones: unknown[],
  ejecutar: (nombre: string, args: Record<string, unknown>) => Promise<Record<string, unknown>>,
  motor: MotorClaude,
  origen: OrigenGastoClaude = "jarvis",
  opciones: OpcionesBucleClaude = {}
): Promise<string> {
  const { id, precio } = motor.modelo;
  const inicio = Date.now();
  const uso = { entrada: 0, salida: 0 };
  let costo = 0;
  let llamadas = 0;
  // Claude pide que empiece la persona.
  const mensajes = aConversacion(contents, motor.modelo);
  while (mensajes[0]?.rol === "asistente") mensajes.shift();
  const anotar = (resultado: "enviado" | "sin_texto" | "error", error?: string | null) =>
    llamadas === 0 && resultado !== "error"
      ? Promise.resolve()
      : anotarGastoClaude({ origen, modelo: id, precio, uso, extraUsd: Math.max(0, costo - costoClaudeUsd(uso, precio)), llamadas, latenciaMs: Date.now() - inicio, resultado, error: error ?? (resultado === "error" ? null : opciones.etiqueta) });
  try {
    const r = await correrBucle({
      conversar: conectorClaude({ cliente: claude(), modelo: motor.modelo }),
      sistema,
      mensajes,
      herramientas: aHerramientas(declaraciones),
      ejecutar,
      totalMs: opciones.plazoTotalMs,
      // Claude piensa antes de responder: cada llamada puede usar todo lo que queda del total (no solo 15 s).
      porLlamadaMs: PLAZOS_JARVIS.totalMs,
      esfuerzo: motor.esfuerzo,
      alUso: (u) => {
        llamadas++;
        uso.entrada += u.entrada;
        uso.salida += u.salida;
        costo += u.costoUsd ?? 0;
        opciones.alCosto?.(u.costoUsd ?? 0);
      },
      frenar: opciones.frenar,
      senal: opciones.senal,
      ...opciones.avance,
    });
    await anotar(r.texto && r.corte !== "rechazo" ? "enviado" : "sin_texto", r.corte === "rechazo" ? "refusal" : null);
    return r.corte === "rechazo" ? (avisoDeCorte("refusal") ?? "") : r.texto;
  } catch (e) {
    await anotar("error", e instanceof Error ? e.message : String(e));
    // Sin el código: una falla de Claude no se confunde con una de Gemini (crédito, clave) en el aviso ni en el relevo.
    throw e instanceof ErrorConversar ? new Error(e.message) : e;
  }
}
