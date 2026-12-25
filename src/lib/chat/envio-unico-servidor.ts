/**
 * Reserva de la clave de un envío a mano (25/12, plano 04 · 3.7). Solo servidor.
 *
 * El índice único de `chat_envios_manuales` (0734) decide quién gana: insertar la clave es tomarla. Si algo falla
 * después de tomarla, la fila queda «reservada» y a los 2 minutos se lee como dudosa: nunca se manda sola.
 */
import { esTablaFaltante } from "@/lib/base/falta-tabla";
import { anotar, exigir, FallaDeBase } from "@/lib/base/resultado";
import { classifySendFailure } from "@/lib/envios/errores";
import { CanalSinEnvioError, MensajeEnviadoSinRegistroError } from "@/lib/messaging";
import { createAdminClient } from "@/lib/supabase/admin";
import { LineaWasenderNoDisponible } from "@/lib/wasender/envio";
import { decidirConClave, type DecisionClave, type EstadoEnvio } from "./envio-unico";

/** `id: null`: la tabla todavía no está aplicada; se manda sin reserva, como hasta ahora. */
export type Reserva = { tomada: true; id: string | null } | { tomada: false; motivo: Exclude<DecisionClave, "reintentar"> };

const tabla = () => createAdminClient().from("chat_envios_manuales");

/** Toma la clave. Lanza `FallaDeBase` si no se pudo saber: quien llama no manda. */
export async function reservarClave(envio: { rubroId: string; conversationId: string; clave: string }, ahora = new Date()): Promise<Reserva> {
  const momento = ahora.toISOString();
  const nueva = await tabla()
    .insert({ rubro_id: envio.rubroId, conversation_id: envio.conversationId, clave: envio.clave, actualizado_at: momento })
    .select("id")
    .single();
  if (!nueva.error) return { tomada: true, id: String(nueva.data.id) };
  if (esTablaFaltante(nueva.error)) return { tomada: true, id: null };
  if (nueva.error.code !== "23505") throw new FallaDeBase("envío a mano: reservar la clave", nueva.error);

  const fila = exigir(
    await tabla().select("id, estado, actualizado_at").eq("conversation_id", envio.conversationId).eq("clave", envio.clave).single(),
    "envío a mano: leer la clave"
  ) as { id: string; estado: string; actualizado_at: string };
  const decision = decidirConClave(fila, ahora);
  if (decision !== "reintentar") return { tomada: false, motivo: decision };

  // Condicionada al estado: de varios reintentos a la vez, uno solo encuentra «no_salio».
  const ganadas = exigir(
    await tabla().update({ estado: "reservado", actualizado_at: momento }).eq("id", fila.id).eq("estado", "no_salio").select("id"),
    "envío a mano: volver a reservar"
  ) as { id: string }[];
  return ganadas.length ? { tomada: true, id: fila.id } : { tomada: false, motivo: "en_curso" };
}

/** Anota cómo terminó. Si no se puede guardar, la reserva queda y vence como dudosa. */
export async function cerrarReserva(id: string | null, estado: Exclude<EstadoEnvio, "reservado">, messageId: string | null = null): Promise<void> {
  if (!id) return;
  await anotar(
    tabla().update({ estado, message_id: messageId, actualizado_at: new Date().toISOString() }).eq("id", id),
    `envío a mano: anotar «${estado}»`
  );
}

/**
 * Cómo queda un envío que terminó en error. Solo es «no salió» lo que consta: el canal no envía, la línea por QR no
 * está disponible, Meta lo rechazó o lo frenó el entorno. Todo lo demás es dudoso.
 */
export function estadoDeLaFalla(err: unknown): Exclude<EstadoEnvio, "reservado"> {
  if (err instanceof MensajeEnviadoSinRegistroError) return "enviado";
  if (err instanceof CanalSinEnvioError || err instanceof LineaWasenderNoDisponible || classifySendFailure(err).certainNotSent) return "no_salio";
  return "dudoso";
}
