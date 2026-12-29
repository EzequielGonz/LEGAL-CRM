/**
 * 26/12 (lineas-06): lo que se hace con quien escribe a una línea que tiene destildado «Agente»: queda para una persona,
 * con el motivo a la vista. Una baja escrita se registra igual y no pide que nadie la conteste. Lo usan la entrada de
 * mensajes (aunque el turno del bot no vaya a correr: fuera de horario, agente apagado, adjunto), el agente y el rescate.
 */
import type { createAdminClient } from "@/lib/supabase/admin";
import { exigir } from "@/lib/base/resultado";
import { COLUMNAS_DE_ESPERA, MIRAR_ATRAS, tandaDeLaPersona, type MensajeDelChat } from "@/lib/ai-agent/espera";
import { registrarDetencion, solicitarAtencion } from "@/lib/captacion";
import { cierreDeTanda, type CierreClaro } from "@/lib/hoy/descartes";
import { lineaSinAgenteDelChat } from "@/lib/linea-de-envio";

/** La detención que corresponde a una baja escrita. */
export const detencionPorBaja = (c: CierreClaro) => ({ motivo: "no_contacto" as const, menor: false, nota: `Pidió la baja por escrito: ${c.descarte.etiqueta.toLowerCase()}.`, motivoAtencion: c.motivoAtencion });

/** `true` si la línea no contesta con el bot y el chat ya quedó atendido. Lanza si algo no se pudo leer o guardar. */
export async function atenderLineaSinAgente(supabase: ReturnType<typeof createAdminClient>, conversationId: string): Promise<boolean> {
  const chat = exigir(
    await supabase.from("conversations").select("id, area, line_id, contact_id, ai_enabled, channels(type)").eq("id", conversationId).maybeSingle(),
    "línea sin agente: leer el chat"
  ) as any;
  if (!chat?.ai_enabled) return false;
  const linea = await lineaSinAgenteDelChat(chat, supabase);
  if (!linea) return false;
  const filas = (exigir(
    await supabase.from("messages").select(`${COLUMNAS_DE_ESPERA}, audio_texto`).eq("conversation_id", conversationId).order("created_at", { ascending: false }).limit(MIRAR_ATRAS),
    "línea sin agente: leer los últimos mensajes"
  ) ?? []) as unknown as (MensajeDelChat & { audio_texto?: string | null })[];
  const dichos = tandaDeLaPersona(filas.reverse()).map((m) => (m.audio_texto_estado === "hecha" && m.audio_texto) || m.epigrafe || m.body);
  const cierre = cierreDeTanda(dichos);
  if (cierre?.detencion) await registrarDetencion({ contactId: chat.contact_id, actor: "ia", ...detencionPorBaja(cierre) });
  else await solicitarAtencion({ contactId: chat.contact_id, conversationId, motivo: "linea_sin_agente", actor: "sistema", nota: `La línea «${linea.label}» tiene destildado «Agente».` });
  return true;
}
