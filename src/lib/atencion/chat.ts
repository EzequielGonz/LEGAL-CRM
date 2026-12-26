import type { createAdminClient } from "@/lib/supabase/admin";
import { exigir } from "@/lib/base/resultado";

type Db = ReturnType<typeof createAdminClient>;

/** Quién atiende el chat: el bot o una persona del equipo. */
export type ModoAtencionChat = "ia" | "persona";

/**
 * Devolver el chat al asistente (25/12): se vacía la hora de la toma, para que `human_takeover_at` con el asistente
 * apagado signifique siempre «lo tiene una persona». La marca del modo prueba de Wasender se compara contra esa hora
 * (`tomadoPorModoPrueba`): si quedara sola, una pausa posterior pasaría por automática y el asistente volvería solo.
 */
export const DEVUELTO_AL_ASISTENTE = { ai_enabled: true, human_takeover_at: null, wasender_toma_automatica_at: null };

/**
 * La conversación acompaña al estado de atención de la ficha (antes vivía en la ruta de oportunidades).
 *
 * - `persona`: la IA deja de responder y se anula cualquier acuse final pendiente.
 * - `ia`: la IA vuelve a responder, se borra la hora de la toma y, si el chat figuraba como «espera a una persona», pasa a «en conversación».
 *
 * 19/12 (tanda T3): si la base no guarda el cambio, lanza `FallaDeBase`; la ruta responde 500 y nunca informa
 * que el chat cambió de manos cuando no cambió.
 */
export async function cambiarAtencionDelChat(supabase: Db, conversationId: string, modo: ModoAtencionChat, ahora = new Date()): Promise<void> {
  if (modo === "persona") {
    exigir(
      await supabase
        .from("conversations")
        .update({ ai_enabled: false, ai_ack_token: null, ai_ack_expires_at: null, human_takeover_at: ahora.toISOString() })
        .eq("id", conversationId),
      "tomar el chat para una persona"
    );
    return;
  }
  exigir(await supabase.from("conversations").update(DEVUELTO_AL_ASISTENTE).eq("id", conversationId), "devolver el chat al bot");
  // 13/11: al devolver el chat al bot, la conversación deja de figurar como «espera a una persona».
  exigir(
    await supabase.from("conversations").update({ status: "en_conversacion" }).eq("id", conversationId).eq("status", "requiere_atencion_humana"),
    "sacar el chat de «espera a una persona»"
  );
}
