/**
 * Mensajes que no abren turno del bot (26/12). Antes el «no compatible» se guardaba y nadie se enteraba: si es lo
 * primero que manda alguien después de una campaña y nada indica un contestador, lo ve una persona.
 */
import type { createAdminClient } from "@/lib/supabase/admin";
import { exigir } from "@/lib/base/resultado";
import { pareceContestador, TOPE_BUCLE } from "@/lib/agentes/automaticos";
import { sinContenido } from "@/lib/ai-agent/espera";

export type MotivoSinTurno = "reaccion" | "sticker" | "no_compatible";

/** Por qué este entrante no abre turno, según el rótulo con el que se guarda; null si no es de estos. Pura. */
export function motivoSinTurno(body: string | null | undefined): MotivoSinTurno | null {
  const m = /^\[(Reacción|Sticker|Mensaje no compatible)\b/.exec(body ?? "");
  return !m ? null : m[1] === "Reacción" ? "reaccion" : m[1] === "Sticker" ? "sticker" : "no_compatible";
}

/**
 * ¿Es lo primero que manda desde la última campaña, y nada huele a contestador? Señales: llega al instante del envío
 * (los menús de otros negocios contestan en segundos) o en el chat ya hubo un saludo automático.
 */
export async function primeraRespuestaACampana(
  s: ReturnType<typeof createAdminClient>,
  e: { contactId: string; conversationId: string; messageId: string; llegoAt: number }
): Promise<boolean> {
  const [envio] = (exigir(
    await s.from("campaign_contacts").select("sent_at").eq("contact_id", e.contactId).not("sent_at", "is", null).order("sent_at", { ascending: false }).limit(1),
    "no compatible: leer la última campaña"
  ) ?? []) as { sent_at: string }[];
  if (!envio) return false;
  const enviado = Date.parse(envio.sent_at);
  if (e.llegoAt - enviado <= TOPE_BUCLE.respuestaInmediataSeg * 1000) return false;
  const antes = (exigir(
    await s.from("messages").select("body, message_type, created_at").eq("conversation_id", e.conversationId).eq("direction", "entrante").neq("id", e.messageId).order("created_at", { ascending: false }).limit(50),
    "no compatible: leer lo que ya había escrito"
  ) ?? []) as { body: string | null; message_type: string | null; created_at: string }[];
  return !antes.some((m) => pareceContestador(m.body) || (!sinContenido(m) && Date.parse(m.created_at) >= enviado));
}
