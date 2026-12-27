/**
 * Reprocesar mensajes retenidos en lote (25/12). Antes se contestaban uno por uno, en orden: a quien había escrito tres
 * veces le salían tres respuestas, y la primera antes de leer que en la última pedía la baja. Ahora se guardan todos y
 * después se decide una sola vez por persona, con la conversación completa a la vista.
 */
import { SIN_PRESUPUESTO_SOLO } from "@/lib/ai-agent/espera";
import { pideOrigenOBajaDeDatos } from "@/lib/agentes/automaticos";
import { esCrisis, esEnojoConNosotros } from "@/lib/agentes/crisis-y-enojo";
import { reclamoEnMensaje } from "@/lib/atencion/reclamos";
import { contar } from "@/lib/base/resultado";
import { registrarDetencion, solicitarAtencion } from "@/lib/captacion";
import { contactBlockReason } from "@/lib/detention";
import { pideBaja, puedePedirBaja } from "@/lib/hoy/baja";
import { cierreClaroDe, descarteDe } from "@/lib/hoy/descartes";
import { perfilDeArea } from "@/lib/navegacion";
import type { Area } from "@/lib/supabase/database.types";
import { retenerPresupuestoPorRechazo } from "@/lib/marketing/presupuestos";
import { ensureOpportunity, setOpportunityState } from "@/lib/opportunities";
import { createAdminClient } from "@/lib/supabase/admin";

/** Un mensaje del lote ya guardado en su chat, con lo que falta: decidir qué se hace. */
export interface TurnoPendiente {
  area: Area;
  contactId: string;
  conversationId: string;
  /** Lo que escribió la persona (o la transcripción del audio). */
  texto: string;
  legible: boolean;
  /** Cuándo llegó. */
  recibidoAt: string;
  /** Las marcas de «escribió» (chat y campaña), cuando no sigue el camino de siempre. */
  anotar: () => Promise<void>;
  /** El camino de siempre: estados, detenciones y, si corresponde, la respuesta. */
  decidir: () => Promise<unknown>;
}

/** Pasado este tiempo la ventana del canal está cerrada y contestar solo ya no viene al caso. */
export const HORAS_PARA_CONTESTAR_SOLO = 24;

/** `quiza_baja`: suena a que no quiere que le escriban, pero no es claro. No detiene: lo ve una persona. */
type Senal = "crisis" | "baja" | "datos" | "reclamo" | "enojo" | "quiza_baja" | "descarte";
type Mensaje = Pick<TurnoPendiente, "area" | "texto" | "legible">;
const reclamoDe = (m: Mensaje) => reclamoEnMensaje(m.texto, { captado: false, juridico: perfilDeArea(m.area) === "juridico" });

function senalDe(m: Mensaje): Senal | null {
  if (!m.legible) return null;
  if (esCrisis(m.texto)) return "crisis";
  if (pideBaja(m.texto) || descarteDe(m.texto)?.clave === "no_escribir") return "baja";
  if (pideOrigenOBajaDeDatos(m.texto)) return "datos";
  if (reclamoDe(m)) return "reclamo";
  if (esEnojoConNosotros(m.texto)) return "enojo";
  if (descarteDe(m.texto)) return "descarte";
  return puedePedirBaja(m.texto) ? "quiza_baja" : null;
}

/** De lo que más pesa a lo que menos: un «no gracias» escrito después no tapa un «no me escriban más». */
const PRIORIDAD: Senal[] = ["crisis", "baja", "datos", "enojo", "reclamo", "quiza_baja", "descarte"];

/**
 * Con cuál de los mensajes de una persona se decide: el que trae lo que más pesa (y, si hay varios iguales, el último);
 * si ninguno pide algo que haya que respetar, el último que se puede leer (una reacción o una
 * foto suelta no tapan la pregunta de antes). Pura.
 */
export function mensajeQueDecide<T extends Mensaje>(mensajes: readonly T[]): { mensaje: T; senal: Senal | null } {
  const conSenal = mensajes.map((mensaje) => ({ mensaje, senal: senalDe(mensaje) }));
  const ultimo = conSenal[conSenal.length - 1];
  const pesa = PRIORIDAD.find((s) => conSenal.some((x) => x.senal === s));
  return (pesa && conSenal.findLast((x) => x.senal === pesa)) ?? conSenal.findLast((x) => x.mensaje.legible) ?? ultimo;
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
  const personas = [...porPersona.values()].map((lista) => {
    const mensajes = [...lista].sort((a, b) => Date.parse(a.recibidoAt) - Date.parse(b.recibidoAt));
    return { ultimo: mensajes[mensajes.length - 1], ...mensajeQueDecide(mensajes) };
  });
  // Primero lo que no puede quedar por la mitad si se acaba el tiempo: crisis, bajas y reclamos.
  personas.sort((a, b) => Number(!!b.senal) - Number(!!a.senal));
  for (const { ultimo, mensaje, senal } of personas) {
    try {
      if (senal !== "crisis") {
        const siguio = await siguioDespues(ultimo);
        // Lo que pidió se respeta aunque la charla haya seguido; si no pidió nada, ya está atendido.
        if (siguio && (!senal || senal === "descarte")) {
          r.soloGuardadas++;
          continue;
        }
        // La detención puede ser posterior a este mensaje: no se le contesta solo.
        const bloqueo = await contactBlockReason(ultimo.contactId);
        const vencido = ahora() - Date.parse(ultimo.recibidoAt) > HORAS_PARA_CONTESTAR_SOLO * 3_600_000;
        const motivo = siguio ? "El mensaje estaba retenido y la charla siguió después." : bloqueo ? `Escribió un contacto detenido (${bloqueo.label}).` : vencido ? `Escribió hace más de ${HORAS_PARA_CONTESTAR_SOLO} h y el mensaje estaba retenido.` : (opts.sinContestar ?? (ahora() > (opts.hastaMs ?? Infinity) ? "El mensaje estaba retenido y no se llegó a contestar." : null));
        if (motivo) {
          await ultimo.anotar();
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

/** ¿Volvió a escribir o le escribió alguien del equipo después de este? Un envío automático no cuenta como respuesta, tampoco el presupuesto que salió solo. */
async function siguioDespues(t: TurnoPendiente): Promise<boolean> {
  return (
    contar(
      await createAdminClient().from("messages").select("id", { count: "exact", head: true }).eq("conversation_id", t.conversationId).gt("created_at", t.recibidoAt).or(`direction.eq.entrante,and(sender_type.eq.admin,${SIN_PRESUPUESTO_SOLO}.is.null)`),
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
  if (senal === "baja" || senal === "datos" || senal === "enojo") {
    await registrarDetencion({
      contactId: t.contactId,
      motivo: senal === "enojo" ? "enojo" : "no_contacto",
      actor: "ia",
      nota: `${motivo} ${senal === "enojo" ? "Se enojó por el contacto" : senal === "baja" ? "Pidió que no le escriban" : "Preguntó por sus datos o pidió la baja"}: no se le contesta y se detiene.`,
      motivoAtencion:
        senal === "enojo" ? "enojo_por_contacto" : senal === "baja" ? (cierreClaroDe(t.texto)?.motivoAtencion ?? "solicitud_eliminacion") : pideOrigenOBajaDeDatos(t.texto) === "origen" ? "pregunta_procedencia" : "solicitud_eliminacion",
    });
    return;
  }
  // Un presupuesto programado no sale después de un «no me interesa».
  if (senal === "descarte" || senal === "quiza_baja") await retenerPresupuestoPorRechazo(t.contactId, descarteDe(t.texto)?.etiqueta ?? "Puede haber pedido que no le escriban");
  const reclamo = senal === "reclamo" ? reclamoDe(t) : null;
  if (reclamo) {
    const opp = await ensureOpportunity({ contactId: t.contactId, conversationId: t.conversationId });
    await solicitarAtencion({ opportunityId: opp.id, contactId: t.contactId, conversationId: t.conversationId, motivo: reclamo.tipo, actor: "sistema", nota: reclamo.senal.que });
    return;
  }
  await pasarAPersona(t, senal === "quiza_baja" ? `${motivo} Puede haber pedido que no le escriban.` : motivo);
}
