/**
 * Turnos perdidos (24/10). Si un mensaje de texto de la persona quedó sin
 * respuesta y sin ningún turno del bot registrado (por ejemplo, la función
 * del webhook se cortó por tiempo), el latido lo vuelve a intentar UNA vez,
 * con la misma compuerta de siempre: pausa general, chat tomado, contacto
 * detenido, captado, agente activo y horario. Caso real: «Ya compré» quedó
 * cinco horas sin respuesta el 24/10.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { anotar, contar, esFallaDeBase, exigir } from "@/lib/base/resultado";
import { esRespuestaVacia } from "@/lib/webhooks/motivo-vacio";
import { runAgentTurn } from "@/lib/ai-agent/agent";
import { MARCA_FALLA_MODELO } from "@/lib/ai-agent/reintento";
import { getAutomationPause } from "@/lib/automation-pause";
import { contactBlockReason } from "@/lib/detention";
import { ensureOpportunity } from "@/lib/opportunities";
import { agentReadiness } from "@/lib/profiles";
import { AREA_TO_RUBRO_ID } from "@/lib/rubros";
import { loadContactCalendar } from "@/lib/contacto/calendario";
import { decidirRespuestaEntrante } from "@/lib/contacto/origen";
import { geminiFrenadoPorCredito } from "@/lib/ia/credito-servidor";

/** Desde cuándo y hasta cuándo se busca un mensaje sin responder. */
export const RESCATE = { minMin: 2, maxMin: 60 };
const TIPOS_LEGIBLES = ["text", "button", "interactive"];

/**
 * ¿El bot puede leer el mensaje? Igual que al recibirlo: un audio, solo si ya está pasado a texto; una foto, un video o
 * un documento, solo si la persona escribió algo con el archivo (25/12). Pura.
 */
export function rescatable(m: { message_type?: string | null; audio_texto_estado?: string | null; metadata?: unknown }): boolean {
  const tipo = m.message_type ?? "text";
  const epigrafe = (m.metadata as { epigrafe?: unknown } | null | undefined)?.epigrafe;
  return TIPOS_LEGIBLES.includes(tipo) || (tipo === "audio" && m.audio_texto_estado === "hecha") || (typeof epigrafe === "string" && !!epigrafe.trim());
}

/** ¿El mensaje está en la franja de rescate? Pura. */
export function enFranjaDeRescate(creado: string, ahora: Date): boolean {
  const edad = ahora.getTime() - Date.parse(creado);
  return edad >= RESCATE.minMin * 60_000 && edad <= RESCATE.maxMin * 60_000;
}

export async function rescatarTurnosPerdidos({ presupuestoMs = 15_000, maximo = 1, ahora = new Date() } = {}): Promise<unknown> {
  const t0 = Date.now();
  // 10/12: con Gemini sin crédito (un 402 en los últimos 15 min) no se reintenta en bucle: el bot ya pasó
  // esos chats a una persona.
  if (await geminiFrenadoPorCredito(ahora).catch(() => false)) return { revisadas: 0, rescatadas: 0, frenado: "gemini_sin_credito" };
  const s = createAdminClient();
  const desde = new Date(ahora.getTime() - RESCATE.maxMin * 60_000).toISOString();
  const hasta = new Date(ahora.getTime() - RESCATE.minMin * 60_000).toISOString();
  // Si no se pudo leer, lanza: el latido lo muestra como etapa con error y no como «0 revisadas».
  const entrantes = exigir(await s
    .from("messages")
    .select("conversation_id, created_at")
    .eq("direction", "entrante")
    .gte("created_at", desde)
    .lte("created_at", hasta)
    .order("created_at", { ascending: false })
    .limit(300), "rescate: buscar mensajes sin responder");
  const vistos = new Set<string>();
  const hechos: string[] = [];
  for (const m of (entrantes ?? []) as { conversation_id: string; created_at: string }[]) {
    if (hechos.length >= maximo || Date.now() - t0 > presupuestoMs) break;
    if (vistos.has(m.conversation_id)) continue;
    vistos.add(m.conversation_id);
    try {
      const r = await rescatarConversacion(m.conversation_id, ahora);
      if (r) hechos.push(r);
    } catch (err) {
      if (esRespuestaVacia(err)) console.warn(`[rescate] Turno vacío en la conversación ${m.conversation_id}: el reintento también falló y pasa a una persona. ${err.message}`);
      else console.error(`[rescate] No se pudo revisar la conversación ${m.conversation_id}:`, err);
    }
  }
  return { revisadas: vistos.size, rescatadas: hechos.length };
}

/**
 * 13/11: exportada para «Devolver al bot» desde la ficha. Con `maxMin` se amplía la
 * franja (por defecto, la del rescate automático): al devolver un chat, el bot
 * contesta el mensaje que quedó esperando si es de las últimas horas. La compuerta
 * es la misma (pausa, detención, captado, agente activo y horario).
 */
export async function rescatarConversacion(conversationId: string, ahora: Date, opts: { maxMin?: number; minMin?: number; sinAviso?: boolean } = {}): Promise<string | null> {
  const s = createAdminClient();
  // 1) El último mensaje del chat tiene que ser de la persona, de texto y en la franja.
  const ultimo = exigir(await s
    .from("messages")
    .select("direction, created_at, message_type, audio_texto_estado, metadata")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle(), "rescate: leer el último mensaje");
  const u: any = ultimo;
  const edadMin = u ? (ahora.getTime() - Date.parse(u.created_at)) / 60_000 : -1;
  const enFranja = edadMin >= (opts.minMin ?? RESCATE.minMin) && edadMin <= (opts.maxMin ?? RESCATE.maxMin);
  if (!u || u.direction !== "entrante" || !rescatable(u) || !enFranja) return null;
  // 2) Ningún turno del bot registrado después (respondido, retenido o bloqueado ya se ve en el panel).
  // 19/12 (tanda T3): es un freno. Si el conteo no se pudo leer, no se rescata (antes una falla contaba 0 y
  // el bot podía contestar dos veces el mismo mensaje); se vuelve a mirar en el próximo latido.
  let turnosDespues: number;
  try {
    turnosDespues = contar(
      await (s.from("agent_turn_logs" as any) as any)
        .select("id", { count: "exact", head: true })
        .eq("conversation_id", conversationId)
        // 15/11: un turno en el que falló la IA no cuenta: se reintenta una vez. Una falla de
        // envío sí cuenta (el mensaje pudo haber salido: no se repite).
        .or(`resultado.neq.error,error.not.like.${MARCA_FALLA_MODELO}*`)
        .gte("created_at", u.created_at),
      "rescate: contar los turnos del bot"
    );
  } catch (err) {
    console.error(`[rescate] ${conversationId}:`, (err as Error)?.message ?? err);
    return null;
  }
  if (turnosDespues) return null;
  const { data: conv } = await s.from("conversations").select("*, contacts(*)").eq("id", conversationId).maybeSingle();
  const c: any = conv;
  if (!c || !c.ai_enabled || !c.contacts) return null;
  // 3) Una sola vez por mensaje: se reserva con comparación (dos latidos juntos no lo rescatan dos veces).
  const previo: string | null = c.turn_rescue_at ?? null;
  if (previo && Date.parse(previo) >= Date.parse(u.created_at)) return null;
  let q: any = (s.from("conversations") as any).update({ turn_rescue_at: ahora.toISOString() }).eq("id", conversationId);
  q = previo ? q.eq("turn_rescue_at", previo) : q.is("turn_rescue_at", null);
  const { data: reservada } = await q.select("id").maybeSingle();
  if (!reservada) return null;
  // Si la base no dejó terminar, se libera la reserva para que el próximo latido reintente (si no, el único rescate de
  // este mensaje se pierde y nadie deriva a la persona).
  const liberar = () => anotar((s.from("conversations") as any).update({ turn_rescue_at: previo }).eq("id", conversationId).eq("turn_rescue_at", ahora.toISOString()), "rescate: liberar la reserva");
  // 4) Misma compuerta que un mensaje recién llegado.
  const contact = c.contacts;
  const bloqueo = await contactBlockReason(contact.id);
  if (bloqueo && (bloqueo.minorReported || !bloqueo.detentionId)) return null;
  try {
    const opp = await ensureOpportunity({ contactId: contact.id, conversationId });
    let captado = opp.row?.capture_state === "captado";
    if (captado && c.area === "marketing") {
      const { data: ml } = await s.from("marketing_leads").select("sale_stage").eq("contact_id", contact.id).maybeSingle();
      if (["presupuesto_pedido", "presupuesto_enviado"].includes((ml as any)?.sale_stage)) captado = false;
    }
    if (captado) return null;
  } catch (err) {
    if (esFallaDeBase(err)) {
      console.error(`[rescate] Conversación ${conversationId}: ${err.message}`);
      await liberar();
    }
    return null;
  }
  const pause = await getAutomationPause();
  const rubroId = contact.rubro_id ?? AREA_TO_RUBRO_ID[c.area] ?? null;
  const { data: rubro } = rubroId ? await s.from("rubros").select("*").eq("id", rubroId).maybeSingle() : { data: null as any };
  const { data: agente } = await s.from("ai_agents").select("active").eq("area", c.area).maybeSingle();
  const agenteActivo = !!agente?.active && !pause.aiRepliesPaused && (await agentReadiness(c.area)).ready;
  const { calendar } = await loadContactCalendar(ahora);
  const decision = decidirRespuestaEntrante(
    {
      entrante24hHabilitado: (rubro as any)?.inbound_24h_enabled === true,
      agenteActivo,
      pausaIa: pause.aiRepliesPaused,
      chatTomado: !c.ai_enabled,
      legible: true,
      detenido: false,
      captado: false,
      ventanaAbierta: true,
    },
    ahora,
    calendar
  );
  if (!decision.responder) return null;
  const quedo = await runAgentTurn(conversationId, { desdeRescate: true, sinAviso: opts.sinAviso }).catch(async (err) => {
    if (err?.sinDerivar) await liberar();
    throw err;
  });
  if (quedo === "sin_salir") await liberar();
  return quedo === "enviado" ? conversationId : null;
}
