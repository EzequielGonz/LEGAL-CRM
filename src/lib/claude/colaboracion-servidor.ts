/**
 * Lectura del gasto de Gemini del chat de Claude y del estado del tope (12/12). Igual que la
 * Oficina: el gasto sale de agent_turn_logs (lo anota `llamarGemini`) y los bots van primero.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { chequearTopeGemini, leerGastoGeminiConCache } from "@/lib/presupuesto/servidor";
import { costoEstimadoUsd, inicioDeMesArgentina } from "@/lib/presupuesto/reglas";
import { MARCA_GASTO_CHAT, evaluarGeminiChat, type EstadoGeminiChat } from "./colaboracion";

let memoria: { at: number; usd: number } | null = null;
const VIGENCIA_MS = 30_000;

/** USD de Gemini que usó el chat de Claude este mes (hora argentina). null si no se pudo medir. */
export async function gastoGeminiChatMesUsd(ahora: Date = new Date()): Promise<number | null> {
  if (memoria && ahora.getTime() - memoria.at < VIGENCIA_MS) return memoria.usd;
  try {
    const { data, error } = await (createAdminClient() as any)
      .from("agent_turn_logs")
      .select("costo_usd, tokens_entrada, tokens_salida, tokens_razonamiento")
      .gte("created_at", inicioDeMesArgentina(ahora).toISOString())
      .contains("herramientas", [MARCA_GASTO_CHAT])
      .limit(20_000);
    if (error) return null;
    const usd = ((data ?? []) as any[]).reduce((t, f) => {
      const c = Number(f.costo_usd);
      return t + (Number.isFinite(c) && c > 0 ? c : costoEstimadoUsd({ entrada: Number(f.tokens_entrada) || 0, salida: (Number(f.tokens_salida) || 0) + (Number(f.tokens_razonamiento) || 0) }, { precioEntradaMillon: 0.3, precioSalidaMillon: 2.5 }));
    }, 0);
    memoria = { at: ahora.getTime(), usd };
    return usd;
  } catch {
    return null;
  }
}

/** Después de una llamada, que la próxima lectura vaya a la base. */
export function vaciarMemoriaGastoChat(): void {
  memoria = null;
}

/** ¿El chat puede usar Gemini ahora? Nunca lanza. */
export async function leerEstadoGeminiChat(ahora: Date = new Date()): Promise<EstadoGeminiChat> {
  const hayClave = !!(process.env.GEMINI_API_KEY ?? "").trim();
  if (!hayClave) return evaluarGeminiChat({ hayClave, chatMesUsd: 0, restoMesUsd: 0, topeBotsUsd: 0 });
  const [chat, total, global] = await Promise.all([
    gastoGeminiChatMesUsd(ahora),
    leerGastoGeminiConCache(ahora).catch(() => null),
    chequearTopeGemini({}, ahora, "en_vivo").catch(() => null),
  ]);
  const resto = chat !== null && total ? Math.max(0, total.gasto.mesUsd - chat) : null;
  return evaluarGeminiChat({
    hayClave,
    chatMesUsd: chat,
    restoMesUsd: resto,
    topeBotsUsd: total?.config.mensualUsd ?? 30,
    globalBloquea: global?.bloquea ?? false,
    globalMotivo: global?.motivo,
  });
}
