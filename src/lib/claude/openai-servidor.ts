/** Solo servidor. Una sugerencia de texto por envío autorizado, sin herramientas ni reintentos. */
import { impedimentoOpenAI } from "./openai";

const MODELOS = {
  "gpt-4.1-mini": { entrada: 0.4, salida: 1.6 },
  "gpt-4.1-nano": { entrada: 0.1, salida: 0.4 },
} as const;

function modeloOpenAI() {
  const id = process.env.OPENAI_MODEL?.trim() || "gpt-4.1-mini";
  return id === "gpt-4.1-mini" || id === "gpt-4.1-nano" ? id : null;
}

/** Es lo único de la configuración que recibe la pantalla. */
export function avisoOpenAI(): string | null {
  if (!process.env.OPENAI_API_KEY?.trim()) return "Falta la clave de OpenAI en el servidor.";
  if (!modeloOpenAI()) return "Revisá el modelo de OpenAI en el servidor.";
  return null;
}

type Respuesta = {
  status?: string;
  output?: { type: string; content?: { type: string; text?: string }[] }[];
  usage?: { input_tokens: number; output_tokens: number };
};

export async function sugerirOpenAI(texto: string, senal: AbortSignal): Promise<{ sugerencia: string | null; paso: string }> {
  const model = modeloOpenAI();
  const clave = process.env.OPENAI_API_KEY?.trim();
  if (!model || !clave) return { sugerencia: null, paso: !clave ? "No se consultó porque falta la clave" : "No se consultó por la configuración del modelo" };
  if (senal.aborted || impedimentoOpenAI(texto, false)) return { sugerencia: null, paso: "No se consultó" };
  const signal = AbortSignal.any([senal, AbortSignal.timeout(12_000)]);
  try {
    const r = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { Authorization: `Bearer ${clave}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        store: false,
        max_output_tokens: 320,
        instructions: "Proponé en español rioplatense una alternativa breve para que otro modelo la evalúe. Marcá supuestos. No inventes datos, nombres ni precios. Sin acciones ni enlaces.",
        input: texto,
      }),
      signal,
      cache: "no-store",
      redirect: "error",
    });
    if (!r.ok) return { sugerencia: null, paso: "No pudo responder" };
    const d = (await r.json()) as Respuesta;
    const sugerencia = d.output?.find((m) => m.type === "message")?.content?.find((c) => c.type === "output_text")?.text?.trim();
    const precio = MODELOS[model];
    const usd = d.usage && (d.usage.input_tokens * precio.entrada + d.usage.output_tokens * precio.salida) / 1e6;
    const costo = usd && Number.isFinite(usd) && usd > 0 ? ` (≈ USD ${usd.toFixed(6).replace(".", ",")})` : "";
    if (d.status !== "completed" || !sugerencia || sugerencia.includes(clave) || impedimentoOpenAI(sugerencia, false)) {
      return { sugerencia: null, paso: `No devolvió una sugerencia utilizable${costo}` };
    }
    return { sugerencia, paso: `Sumó una alternativa${costo}` };
  } catch {
    return { sugerencia: null, paso: signal.aborted ? "Se interrumpió la consulta" : "No pudo responder" };
  }
}
