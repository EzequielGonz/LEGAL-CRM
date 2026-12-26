import { createAdminClient } from "@/lib/supabase/admin";
import { reemplazoDeConversacion } from "@/lib/wasender/equivalencias";
import { esFallaDeBase, FallaDeBase } from "@/lib/base/resultado";

/**
 * Por dónde sale un mensaje de WhatsApp de una conversación (10/11).
 *
 * Regla: se responde por la línea por la que la persona escribió por última
 * vez. Si ese mensaje llegó por una línea de Wasender, sale por esa línea; si
 * llegó por Meta, sale exactamente como siempre. Si la persona todavía no
 * escribió y la conversación la empezó Wasender (campaña o envío desde su
 * sección), sale por esa línea. Si la línea de Meta del chat se pasó a
 * Wasender (bloque 2, equivalencia marcada a mano), sale por la línea que la
 * reemplaza. Nunca se pasa sola de una línea a otra.
 */

export interface FilaSalida {
  direction: string;
  metadata?: Record<string, unknown> | null;
}

export type Salida = { proveedor: "meta" } | { proveedor: "wasender"; lineaId: string };

function lineaWasender(fila: FilaSalida | null): string | null {
  const md = fila?.metadata ?? null;
  if (!md || md.proveedor !== "wasender") return null;
  const id = md.wasender_line_id;
  return typeof id === "string" && id ? id : null;
}

/** Decisión pura a partir del último mensaje de la persona y del último que salió. */
export function decidirSalida(ultimoEntrante: FilaSalida | null, ultimoSaliente: FilaSalida | null): Salida {
  if (ultimoEntrante) {
    const id = lineaWasender(ultimoEntrante);
    return id ? { proveedor: "wasender", lineaId: id } : { proveedor: "meta" };
  }
  const id = lineaWasender(ultimoSaliente);
  return id ? { proveedor: "wasender", lineaId: id } : { proveedor: "meta" };
}

/**
 * Consulta la conversación y decide. 25/12: si no se pudo leer (con un reintento), lanza `FallaDeBase`. Antes seguía por
 * Meta y a quien había escrito a una línea por QR le contestaba otro número. Quien llama no envía y lo deja para reintentar.
 */
export async function salidaDeConversacion(conversationId: string, supabase = createAdminClient()): Promise<Salida> {
  try {
    return await leerSalida(conversationId, supabase);
  } catch {
    try {
      return await leerSalida(conversationId, supabase);
    } catch (err) {
      console.error(`[wasender] No se pudo leer por qué línea habla la conversación ${conversationId}; no se envía:`, (err as { message?: string })?.message ?? err);
      if (esFallaDeBase(err)) throw err;
      throw new FallaDeBase("leer por qué línea habla la conversación", err as { message?: string; code?: string });
    }
  }
}

async function leerSalida(conversationId: string, supabase: ReturnType<typeof createAdminClient>): Promise<Salida> {
  const ultimo = async (direction: "entrante" | "saliente") => {
    const { data, error } = await supabase
      .from("messages")
      .select("direction, metadata")
      .eq("conversation_id", conversationId)
      .eq("direction", direction)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    return (data as FilaSalida | null) ?? null;
  };
  const entrante = await ultimo("entrante");
  const decision = entrante ? decidirSalida(entrante, null) : decidirSalida(null, await ultimo("saliente"));
  if (decision.proveedor === "wasender") return decision;
  // Bloque 2: si la línea de Meta de este chat se pasó a Wasender (equivalencia
  // marcada por la responsable), sale por la línea de Wasender que la reemplaza.
  const reemplazo = await reemplazoDeConversacion(conversationId, supabase);
  return reemplazo ? { proveedor: "wasender", lineaId: reemplazo } : decision;
}
