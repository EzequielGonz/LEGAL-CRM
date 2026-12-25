/**
 * Reprocesar mensajes retenidos en lote (25/12). Antes se contestaban uno por uno, en orden: a quien había escrito tres
 * veces le salían tres respuestas, y la primera antes de leer que en la última pedía la baja. Ahora se guardan todos y
 * después se decide una sola vez por persona, con la conversación completa a la vista.
 */
import { pideOrigenOBajaDeDatos } from "@/lib/agentes/automaticos";
import { esCrisis, esEnojoConNosotros } from "@/lib/agentes/crisis-y-enojo";
import { reclamoEnMensaje } from "@/lib/atencion/reclamos";
import { contar } from "@/lib/base/resultado";
import { registrarDetencion, solicitarAtencion } from "@/lib/captacion";
import { contactBlockReason } from "@/lib/detention";
import { descarteDe } from "@/lib/hoy/descartes";
import { ensureOpportunity, setOpportunityState } from "@/lib/opportunities";
import { createAdminClient } from "@/lib/supabase/admin";

/** Un mensaje del lote ya guardado en su chat, con lo que falta: decidir qué se hace. */
export interface TurnoPendiente {
  contactId: string;
  conversationId: string;
  /** Lo que escribió la persona (o la transcripción del audio). */
  texto: string;
  legible: boolean;
  /** Cuándo llegó. */
  recibidoAt: string;
  /** El camino de siempre: estados, detenciones y, si corresponde, la respuesta. */
  decidir: () => Promise<unknown>;
}

/** Pasado este tiempo la ventana del canal está cerrada y contestar solo ya no viene al caso. */
export const HORAS_PARA_CONTESTAR_SOLO = 24;

type Senal = "crisis" | "datos" | "reclamo" | "enojo" | "descarte";
type Mensaje = Pick<TurnoPendiente, "texto" | "legible">;

function senalDe(m: Mensaje): Senal | null {
  if (!m.legible) return null;
  if (esCrisis(m.texto)) return "crisis";
  if (pideOrigenOBajaDeDatos(m.texto)) return "datos";
  if (reclamoEnMensaje(m.texto, { captado: false })) return "reclamo";
  if (esEnojoConNosotros(m.texto)) return "enojo";
  return descarteDe(m.texto) ? "descarte" : null;
}

/**
 * Con cuál de los mensajes de una persona se decide: una crisis gana siempre; después, el último que pide algo que hay
 * que respetar (baja, reclamo, enojo, «no me interesa»); si no hay, el último. Pura.
 */
export function mensajeQueDecide<T extends Mensaje>(mensajes: readonly T[]): { mensaje: T; senal: Senal | null } {
  const conSenal = mensajes.map((mensaje) => ({ mensaje, senal: senalDe(mensaje) }));
  const ultimo = conSenal[conSenal.length - 1];
  return conSenal.findLast((x) => x.senal === "crisis") ?? conSenal.findLast((x) => x.senal) ?? ultimo;
}

export interface ResumenDecisiones {
  /** Personas con las que siguió el camino de siempre. */
  decididas: number;
  /** Quedaron para una persona, con el motivo a la vista. */
  aUnaPersona: number;
  /** Solo se guardó: el chat siguió después de ese mensaje. */
  soloGuardadas: number;
}

/** `sinContestar`: el motivo por el que en este lote no se contesta solo a nadie (por ejemplo, quedó gente sin leer). */
export async function decidirPorPersona(turnos: readonly TurnoPendiente[], opts: { ahora?: () => number; hastaMs?: number; sinContestar?: string | null } = {}): Promise<ResumenDecisiones> {
  const ahora = opts.ahora ?? Date.now;
  const r: ResumenDecisiones = { decididas: 0, aUnaPersona: 0, soloGuardadas: 0 };
  const porPersona = new Map<string, TurnoPendiente[]>();
  for (const t of turnos) porPersona.set(t.contactId, [...(porPersona.get(t.contactId) ?? []), t]);
  for (const lista of porPersona.values()) {
    const mensajes = [...lista].sort((a, b) => Date.parse(a.recibidoAt) - Date.parse(b.recibidoAt));
    const ultimo = mensajes[mensajes.length - 1];
    const { mensaje, senal } = mensajeQueDecide(mensajes);
    try {
      if (senal !== "crisis") {
        if (await siguioDespues(ultimo)) {
          r.soloGuardadas++;
          continue;
        }
        // La detención puede ser posterior a este mensaje: no se le contesta solo.
        const bloqueo = await contactBlockReason(ultimo.contactId);
        if (bloqueo) {
          await pasarAPersona(ultimo, `Escribió un contacto detenido (${bloqueo.label})`);
          r.aUnaPersona++;
          continue;
        }
        const vencido = ahora() - Date.parse(ultimo.recibidoAt) > HORAS_PARA_CONTESTAR_SOLO * 3_600_000;
        const motivo = vencido ? `Escribió hace más de ${HORAS_PARA_CONTESTAR_SOLO} h y el mensaje estaba retenido.` : (opts.sinContestar ?? (ahora() > (opts.hastaMs ?? Infinity) ? "El mensaje estaba retenido y no se llegó a contestar." : null));
        if (motivo) {
          await sinContestar(mensaje, senal, motivo);
          r.aUnaPersona++;
          continue;
        }
      }
      await mensaje.decidir();
      r.decididas++;
    } catch (err) {
      // El mensaje ya está en su chat: lo que falló es la respuesta. No se vuelve a intentar sola.
      console.error(`[retenidos] No se pudo decidir la conversación ${ultimo.conversationId}:`, (err as Error)?.message ?? err);
      await pasarAPersona(ultimo, "El mensaje estaba retenido y falló la respuesta.").catch((e) => console.error("[retenidos] No se pudo pedir atención:", (e as Error)?.message ?? e));
      r.aUnaPersona++;
    }
  }
  return r;
}

/** ¿Hubo otro mensaje en el chat después de este? Entonces ya se siguió hablando y no se contesta uno viejo. */
async function siguioDespues(t: TurnoPendiente): Promise<boolean> {
  return (
    contar(
      await createAdminClient().from("messages").select("id", { count: "exact", head: true }).eq("conversation_id", t.conversationId).gt("created_at", t.recibidoAt),
      "ver si el chat siguió después del mensaje retenido"
    ) > 0
  );
}

async function pasarAPersona(t: TurnoPendiente, motivo: string) {
  const opp = await ensureOpportunity({ contactId: t.contactId, conversationId: t.conversationId });
  await setOpportunityState({ opportunityId: opp.id, dimension: "atencion", field: "attention_state", value: "requiere_humano", actor: "sistema", reason: motivo });
}

/** No sale ningún mensaje, pero lo que pidió se respeta igual: la baja y el enojo detienen; lo demás lo ve una persona. */
async function sinContestar(t: TurnoPendiente, senal: Senal | null, motivo: string) {
  if (senal === "datos" || senal === "enojo") {
    await registrarDetencion({
      contactId: t.contactId,
      motivo: senal === "datos" ? "no_contacto" : "enojo",
      actor: "ia",
      nota: `${motivo} ${senal === "datos" ? "Preguntó por sus datos o pidió la baja" : "Se enojó por el contacto"}: no se le contesta y se detiene.`,
      motivoAtencion: senal === "datos" ? (pideOrigenOBajaDeDatos(t.texto) === "origen" ? "pregunta_procedencia" : "solicitud_eliminacion") : "enojo_por_contacto",
    });
    return;
  }
  const reclamo = senal === "reclamo" ? reclamoEnMensaje(t.texto, { captado: false }) : null;
  if (reclamo) {
    const opp = await ensureOpportunity({ contactId: t.contactId, conversationId: t.conversationId });
    await solicitarAtencion({ opportunityId: opp.id, contactId: t.contactId, conversationId: t.conversationId, motivo: reclamo.tipo, actor: "sistema", nota: reclamo.senal.que });
    return;
  }
  await pasarAPersona(t, motivo);
}
