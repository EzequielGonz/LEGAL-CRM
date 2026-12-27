/**
 * Turnos perdidos (24/10). Si un mensaje de texto de la persona quedó sin
 * respuesta y sin ningún turno del bot registrado (por ejemplo, la función
 * del webhook se cortó por tiempo), el latido lo vuelve a intentar UNA vez,
 * con la misma compuerta de siempre: pausa general, chat tomado, contacto
 * detenido, captado, agente activo y horario. Caso real: «Ya compré» quedó
 * cinco horas sin respuesta el 24/10.
 *
 * 26/12: además, lo que entró durante una pausa de la IA ya levantada se
 * contesta de a poco, hasta 23 horas después de escrito.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { anotar, contar, exigir, FallaDeBase } from "@/lib/base/resultado";
import { esRespuestaVacia } from "@/lib/webhooks/motivo-vacio";
import { runAgentTurn } from "@/lib/ai-agent/agent";
import { MARCA_FALLA_MODELO, MARCA_OTRO_ENTRANTE } from "@/lib/ai-agent/reintento";
import { COLUMNAS_DE_ESPERA, esperaSinPoderLeerse, MIRAR_ATRAS, rescatable, ultimoQueCuenta, type MensajeDelChat } from "@/lib/ai-agent/espera";
import { escritoEnPausa, getAutomationPause, HORAS_PARA_CONTESTAR_LO_PAUSADO, type VentanaDePausa } from "@/lib/automation-pause";
import { solicitarAtencion } from "@/lib/captacion";
import { sendToDevices } from "@/lib/push";
import { contactBlockReason, detencionSinVerificar } from "@/lib/detention";
import { cuandoSePerdio, ensureOpportunity } from "@/lib/opportunities";
import { agentReadiness } from "@/lib/profiles";
import { AREA_TO_RUBRO_ID } from "@/lib/rubros";
import { loadContactCalendar } from "@/lib/contacto/calendario";
import { decidirRespuestaEntrante, type DecisionEntrante } from "@/lib/contacto/origen";
import { esEnojoConNosotros } from "@/lib/agentes/crisis-y-enojo";
import { atenderLineaSinAgente } from "@/lib/atencion/linea-sin-agente";
import { pedirTexto } from "@/lib/inbound";
import type { Area } from "@/lib/supabase/database.types";
import { geminiFrenadoPorCredito } from "@/lib/ia/credito-servidor";

/** Desde cuándo y hasta cuándo se busca un mensaje sin responder. */
export const RESCATE = { minMin: 2, maxMin: 60 };
export { rescatable };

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
  // 26/12 (lineas-07): con lugar en este latido, sigue lo que entró durante una pausa, el que más esperó primero.
  for (const { id, ventanas } of hechos.length < maximo ? await pendientesDeLaPausa(ahora, vistos) : []) {
    if (hechos.length >= maximo || Date.now() - t0 > presupuestoMs) break;
    vistos.add(id);
    try {
      const r = await rescatarConversacion(id, ahora, { maxMin: HORAS_PARA_CONTESTAR_LO_PAUSADO * 60, trasPausa: ventanas });
      if (r) hechos.push(r);
    } catch (err) {
      console.error(`[rescate] No se pudo contestar lo que quedó de la pausa en ${id}:`, err);
    }
  }
  return { revisadas: vistos.size, rescatadas: hechos.length };
}

/** Chats con mensajes entrados durante una pausa ya levantada que el bot todavía podría contestar, de más viejo a más nuevo. */
async function pendientesDeLaPausa(ahora: Date, yaVistos: Set<string>): Promise<{ id: string; ventanas: VentanaDePausa[] }[]> {
  const pausa = await getAutomationPause();
  const ventanas = pausa.ventanas ?? [];
  if (pausa.aiRepliesPaused || !ventanas.length) return [];
  const desde = Math.max(ahora.getTime() - HORAS_PARA_CONTESTAR_LO_PAUSADO * 3600_000, Math.min(...ventanas.map((v) => Date.parse(v.desde))));
  const hasta = Math.min(ahora.getTime() - RESCATE.minMin * 60_000, Math.max(...ventanas.map((v) => Date.parse(v.hasta))));
  if (desde > hasta) return [];
  const s = createAdminClient();
  const filas = (exigir(await s
    .from("messages")
    .select("conversation_id, created_at, conversations!inner(ai_enabled, turn_rescue_at, area, contacts(rubro_id))")
    .eq("direction", "entrante")
    .eq("conversations.ai_enabled", true)
    .gte("created_at", new Date(desde).toISOString())
    .lte("created_at", new Date(hasta).toISOString())
    .order("created_at", { ascending: true })
    .limit(1000), "rescate: buscar lo que entró durante la pausa") ?? []) as unknown as { conversation_id: string; created_at: string; conversations: { turn_rescue_at: string | null; area: Area; contacts: { rubro_id: string | null } | null } }[];
  const ids = new Set<string>();
  // 26/12: un área apagada o fuera de horario se aparta acá. Recorrerla gastaba el presupuesto de cada latido en los
  // mismos chats (van primero por antigüedad) y a los demás no se llegaba nunca.
  const compuertas = new Map<string, boolean>();
  for (const m of filas) {
    const usado = m.conversations.turn_rescue_at;
    if (yaVistos.has(m.conversation_id) || !escritoEnPausa(ventanas, m.created_at) || (usado && Date.parse(usado) >= Date.parse(m.created_at))) continue;
    const { area, contacts } = m.conversations;
    const clave = `${area}|${contacts?.rubro_id ?? ""}`;
    if (!compuertas.has(clave)) compuertas.set(clave, (await compuertaDelRescate(area, contacts?.rubro_id ?? null, ahora)).responder);
    if (compuertas.get(clave)) ids.add(m.conversation_id);
  }
  const contestados = ids.size ? await yaContestados(s, ids, new Date(desde).toISOString()) : ids;
  return [...ids].filter((id) => !contestados.has(id)).map((id) => ({ id, ventanas }));
}

/**
 * Chats en los que lo último lo dijimos nosotros. Van primero por antigüedad: sin apartarlos, cada latido gastaba su
 * tiempo en revisarlos de nuevo. Mira los más nuevos; el que no alcance a ver lo descarta después `rescatarConversacion`.
 */
async function yaContestados(s: ReturnType<typeof createAdminClient>, ids: Set<string>, desde: string): Promise<Set<string>> {
  const filas = (exigir(await s
    .from("messages")
    .select(`conversation_id, ${COLUMNAS_DE_ESPERA}`)
    .gte("created_at", desde)
    .order("created_at", { ascending: false })
    .limit(1000), "rescate: ver qué chats de la pausa ya se contestaron") ?? []) as unknown as (MensajeDelChat & { conversation_id: string })[];
  const porChat = new Map<string, MensajeDelChat[]>();
  for (const m of filas) if (ids.has(m.conversation_id)) porChat.set(m.conversation_id, [...(porChat.get(m.conversation_id) ?? []), m]);
  // Un audio que no se puede leer, después de una campaña nuestra, sigue esperando que se le pida escribirlo.
  return new Set([...porChat].filter(([, ms]) => ultimoQueCuenta(ms)?.direction === "saliente" && !esperaSinPoderLeerse(ms)).map(([id]) => id));
}

/** La misma compuerta que un mensaje recién llegado, para un área y un perfil, con el chat sin tomar. Si algo no se pudo leer, lanza. */
export async function compuertaDelRescate(area: Area, rubroDelContacto: string | null, ahora: Date): Promise<DecisionEntrante> {
  const s = createAdminClient();
  const pause = await getAutomationPause();
  if (pause.readError) throw new FallaDeBase("rescate: leer la pausa general", { message: pause.readError });
  const rubroId = rubroDelContacto ?? AREA_TO_RUBRO_ID[area] ?? null;
  const rubro = rubroId ? exigir(await s.from("rubros").select("*").eq("id", rubroId).maybeSingle(), "rescate: leer el negocio") : null;
  const agente = exigir(await s.from("ai_agents").select("active").eq("area", area).maybeSingle(), "rescate: leer el agente");
  const agenteActivo = !!agente?.active && !pause.aiRepliesPaused && (await agentReadiness(area, true)).ready;
  const { calendar, error: sinCalendario } = await loadContactCalendar(ahora);
  if (sinCalendario) throw new FallaDeBase("rescate: leer el calendario", { message: sinCalendario });
  return decidirRespuestaEntrante(
    {
      entrante24hHabilitado: (rubro as any)?.inbound_24h_enabled === true,
      agenteActivo,
      pausaIa: pause.aiRepliesPaused,
      chatTomado: false,
      legible: true,
      detenido: false,
      captado: false,
      ventanaAbierta: true,
    },
    ahora,
    calendar
  );
}

/** Cuándo se cerró a la persona: la detención vigente o la última vez que quedó como perdida. `null`: no hay registro. */
async function cuandoSeCerro(s: ReturnType<typeof createAdminClient>, detentionId: string | null, opportunityId: string): Promise<string | null> {
  if (!detentionId) return cuandoSePerdio([opportunityId]);
  return exigir(await s.from("contact_detentions").select("created_at").eq("id", detentionId).maybeSingle(), "rescate: ver desde cuándo está detenido")?.created_at ?? null;
}

/**
 * 13/11: exportada para «Devolver al bot» desde la ficha. Con `maxMin` se amplía la
 * franja (por defecto, la del rescate automático): al devolver un chat, el bot
 * contesta el mensaje que quedó esperando si es de las últimas horas. La compuerta
 * es la misma (pausa, detención, captado, agente activo y horario).
 */
export async function rescatarConversacion(conversationId: string, ahora: Date, opts: { maxMin?: number; minMin?: number; sinAviso?: boolean; trasPausa?: VentanaDePausa[] } = {}): Promise<string | null> {
  const s = createAdminClient();
  // 1) El último mensaje del chat tiene que ser de la persona, de texto y en la franja. Un sticker, una reacción o una foto
  //    después no cambian que sigue esperando (25/12).
  const ultimos = exigir(await s
    .from("messages")
    .select(COLUMNAS_DE_ESPERA)
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(MIRAR_ATRAS), "rescate: leer los últimos mensajes");
  const mensajes = (ultimos ?? []) as MensajeDelChat[];
  // 26/12: el rescate solo (no «Devolver al bot») también toma un audio o una foto sin texto que entró en una pausa.
  const sinLeer = opts.trasPausa || opts.maxMin === undefined ? esperaSinPoderLeerse(mensajes) : null;
  const u = sinLeer ?? ultimoQueCuenta(mensajes);
  const edadMin = u ? (ahora.getTime() - Date.parse(u.created_at)) / 60_000 : -1;
  const enFranja = edadMin >= (opts.minMin ?? RESCATE.minMin) && edadMin <= (opts.maxMin ?? RESCATE.maxMin);
  if (!u || u.direction !== "entrante" || !enFranja) return null;
  if (opts.trasPausa && !escritoEnPausa(opts.trasPausa, u.created_at)) return null;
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
        // 26/12: tampoco el que le cedió el lugar a otro mensaje: no contestó nada. Si ya había usado herramientas (una
        // cita, por ejemplo) sí cuenta: no se repite, queda para una persona (regla del 20/12).
        .or(`resultado.neq.bloqueado,error.is.null,error.not.like.${MARCA_OTRO_ENTRANTE}*,herramientas.neq.{}`)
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
  // Un chat cerrado mientras duraba la pausa no se reabre solo.
  if (opts.trasPausa && c.status === "cerrado_perdido") return null;
  // 3) Una sola vez por mensaje: se reserva con comparación (dos latidos juntos no lo rescatan dos veces).
  const previo: string | null = c.turn_rescue_at ?? null;
  if (previo && Date.parse(previo) >= Date.parse(u.created_at)) return null;
  // 26/12: con las respuestas en pausa no se gasta el único rescate del mensaje. Al reanudar, el próximo latido lo toma.
  const pausaActual = await getAutomationPause();
  if (pausaActual.aiRepliesPaused) return null;
  // Entró durante una pausa y lo toma el rescate solo (no «Devolver al bot»): vale tanto para lo último de la pausa,
  // que todavía está en la franja común, como para lo de horas antes.
  const porLaPausa = (!!opts.trasPausa || opts.maxMin === undefined) && escritoEnPausa(pausaActual.ventanas ?? [], u.created_at);
  // Fuera de una pausa, lo que no se puede leer ya se pidió al recibirlo.
  if (sinLeer && !porLaPausa) return null;
  let q: any = (s.from("conversations") as any).update({ turn_rescue_at: ahora.toISOString() }).eq("id", conversationId);
  q = previo ? q.eq("turn_rescue_at", previo) : q.is("turn_rescue_at", null);
  const { data: reservada } = await q.select("id").maybeSingle();
  if (!reservada) return null;
  // Si la base no dejó terminar, se libera la reserva para que el próximo latido reintente (si no, el único rescate de
  // este mensaje se pierde y nadie deriva a la persona).
  const liberar = () => anotar((s.from("conversations") as any).update({ turn_rescue_at: previo }).eq("id", conversationId).eq("turn_rescue_at", ahora.toISOString()), "rescate: liberar la reserva");
  // 4) Misma compuerta que un mensaje recién llegado.
  const contact = c.contacts;
  try {
    const bloqueo = await contactBlockReason(contact.id);
    if (detencionSinVerificar(bloqueo)) throw new FallaDeBase("rescate: ver si está detenido", { message: "sin respuesta" });
    if (bloqueo?.minorReported) return null;
    // 26/12: a quien ya estaba detenido y contesta enojado no se le escribe más (regla del 15/11, como al recibirlo).
    if (bloqueo && esEnojoConNosotros(u.body)) return null;
    const opp = await ensureOpportunity({ contactId: contact.id, conversationId });
    let captado = opp.row?.capture_state === "captado";
    if (captado && c.area === "marketing") {
      const ml = exigir(await s.from("marketing_leads").select("sale_stage").eq("contact_id", contact.id).maybeSingle(), "rescate: leer la etapa de venta");
      if (["presupuesto_pedido", "presupuesto_enviado"].includes((ml as any)?.sale_stage)) captado = false;
    }
    if (captado) return null;
    // 26/12: a quien se cerró después de su mensaje (perdido, baja) no se le escribe. Si volvió a escribir ya cerrado, se le
    // contesta (regla del 24/10), pero no horas después: ahí queda para una persona.
    if (bloqueo || opp.row?.capture_state === "perdido") {
      const cierre = await cuandoSeCerro(s, bloqueo?.detentionId ?? null, opp.id);
      if (cierre && Date.parse(cierre) >= Date.parse(u.created_at)) return null;
      if (!cierre || edadMin > RESCATE.maxMin) {
        await solicitarAtencion({ contactId: contact.id, conversationId, motivo: "contacto_detenido_escribio", actor: "sistema", nota: "Escribió durante una pausa del bot, después de cerrado." });
        // Las listas de quienes esperan no muestran a los cerrados: sin el aviso, nadie se enteraría.
        await sendToDevices({
          title: "Volvió a escribir alguien que estaba cerrado",
          body: "Entró con el bot en pausa y no se le contestó. Abrí el chat y decidí.",
          url: `/inbox/${conversationId}`,
          tag: `cerrado-escribio:${conversationId}`,
          kind: "aviso",
          rubroId: contact.rubro_id,
          eventKey: `cerrado-escribio:${conversationId}:${u.created_at}`,
        }).catch((err) => console.error("[rescate] No se pudo avisar:", err));
        return null;
      }
    }
    const decision = await compuertaDelRescate(c.area, contact.rubro_id, ahora);
    if (!decision.responder) {
      // Lo de la pausa tiene horas por delante: si ahora no corresponde (fuera de horario), no gasta su único intento.
      if (porLaPausa) await liberar();
      return null;
    }
    if (sinLeer) {
      // El mismo texto fijo que habría salido al recibirlo. Por una línea sin «Agente», a una persona.
      if (await atenderLineaSinAgente(s, conversationId)) return null;
      const pedido = await pedirTexto(s, conversationId, ahora);
      if (pedido === "reintentar") await liberar();
      return pedido === "enviado" ? conversationId : null;
    }
  } catch (err) {
    // 26/12: algo no se pudo leer. El único intento no se gasta: lo toma el próximo latido.
    console.error(`[rescate] Conversación ${conversationId}:`, (err as Error)?.message ?? err);
    await liberar();
    return null;
  }
  const quedo = await runAgentTurn(conversationId, { desdeRescate: true, sinAviso: opts.sinAviso }).catch(async (err) => {
    if (err?.sinDerivar) await liberar();
    throw err;
  });
  if (quedo === "sin_salir") await liberar();
  return quedo === "enviado" ? conversationId : null;
}
