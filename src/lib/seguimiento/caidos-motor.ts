/**
 * Motor de caídos (13/11): cada diez minutos, desde el latido, pasa a Caídos
 * a quienes dejaron de contestar y terminaron el circuito. La regla está en
 * ./caidos (pura). No manda ningún mensaje.
 *
 * Dos latidos a la vez no hacen el trabajo dos veces: el cambio solo se
 * aplica si la oportunidad sigue en el estado que se leyó.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { logOpportunityEvent } from "@/lib/opportunities";
import { exigir } from "@/lib/base/resultado";
import { deudaEnTuChat, DIAS_NIVEL_3, type MensajeDeChatTuyo } from "@/lib/chats/prioritarios";
import { enTandas, leerTodasLasPaginas } from "@/lib/cifras/paginar";
import { MARCA_PRESUPUESTO_AL_ESCRIBIR } from "@/lib/marketing/presupuestos";
import { decidirCaida, type DatosCaida, type DecisionCaida } from "./caidos";

type Db = ReturnType<typeof createAdminClient>;

export interface FilaCandidata {
  opportunity_id: string;
  rubro_id: string;
  conversation_id: string | null;
  contact_id: string | null;
  capture_state: string;
  attention_state: string;
  followup_state: string;
  last_inbound_at: string | null;
  last_outbound_at: string | null;
  ultima_palabra: "persona" | "nosotros" | null;
  detenido: boolean;
  tarea_id: string | null;
  tarea_estado: string | null;
  tarea_base_at: string | null;
  seguimiento_enviado_at: string | null;
}

export function datosDeFila(f: FilaCandidata, ahora: Date): DatosCaida {
  return {
    ahora,
    contacto: "respondio",
    captacion: f.capture_state,
    atencion: f.attention_state,
    seguimiento: f.followup_state,
    ultimaPalabra: f.ultima_palabra,
    ultimoEntranteAt: f.last_inbound_at ? new Date(f.last_inbound_at) : null,
    ultimoSalienteAt: f.last_outbound_at ? new Date(f.last_outbound_at) : null,
    detenido: f.detenido,
    tareaAbierta: f.tarea_id && f.tarea_estado && f.tarea_base_at ? { estado: f.tarea_estado, baseAt: new Date(f.tarea_base_at) } : null,
    seguimientoEnviadoAt: f.seguimiento_enviado_at ? new Date(f.seguimiento_enviado_at) : null,
  };
}

export async function leerCandidatas(supabase: Db, ahora: Date, limite = 300): Promise<FilaCandidata[]> {
  const { data, error } = await (supabase.rpc as any)("caidos_candidatos", { p_now: ahora.toISOString(), p_limit: limite });
  if (error) throw new Error(`No se pudieron leer las candidatas a caer: ${error.message}`);
  return (data ?? []) as FilaCandidata[];
}

/**
 * Pasa una oportunidad a Caídos. Devuelve false si ya no estaba como se leyó
 * (otra ejecución la tomó o la persona escribió mientras tanto).
 */
export async function aplicarCaida(supabase: Db, f: FilaCandidata, decision: Extract<DecisionCaida, { caer: true }>, ahora: Date, actor: "sistema" | "operador" = "sistema", motivo?: string): Promise<boolean> {
  const texto = motivo ?? decision.motivo;
  const { data: cambiada, error } = await (supabase.from("opportunities") as any)
    .update({ followup_state: "caido", followup_reason: texto, followup_next_at: null, updated_at: ahora.toISOString() })
    .eq("id", f.opportunity_id)
    .eq("followup_state", f.followup_state)
    .eq("ultima_palabra", "nosotros")
    .in("capture_state", ["en_conversacion", "en_seguimiento"])
    .select("id")
    .maybeSingle();
  if (error) throw new Error(`No se pudo pasar a Caídos: ${error.message}`);
  if (!cambiada) return false;
  if (f.tarea_id) {
    // 19/12 (plan de errores, T4): la caída no puede quedar hecha con el seguimiento todavía programado.
    // Se reintenta la cancelación una vez; si sigue fallando, se devuelve la oportunidad a su estado (así vuelve a
    // ser candidata en el próximo latido) y se lanza. Si ni eso se puede, queda el evento con la tarea sin cancelar.
    const cancelar = () =>
      (supabase.from("followup_tasks") as any)
        .update({ status: "cancelada", status_reason: texto, resolved_at: ahora.toISOString(), resolved_by: actor, updated_at: ahora.toISOString() })
        .eq("id", f.tarea_id)
        .in("status", ["programada", "conflicto", "pendiente"]);
    let cancelada = await cancelar();
    if (cancelada.error) cancelada = await cancelar();
    if (cancelada.error) {
      console.error(`[caidos] oportunidad ${f.opportunity_id}: no se pudo cancelar la tarea ${f.tarea_id}: ${cancelada.error.message ?? "error de la base"}`);
      const { error: errRevertir } = await (supabase.from("opportunities") as any)
        .update({ followup_state: f.followup_state, updated_at: ahora.toISOString() })
        .eq("id", f.opportunity_id)
        .eq("followup_state", "caido");
      if (errRevertir) {
        console.error(`[caidos] oportunidad ${f.opportunity_id}: tampoco se pudo devolver al estado anterior: ${errRevertir.message ?? "error de la base"}`);
        await logOpportunityEvent({ opportunityId: f.opportunity_id, actor, dimension: "seguimiento", from: f.followup_state, to: "caido", reason: texto, detail: { regla: decision.regla, tarea_sin_cancelar: f.tarea_id } });
      }
      exigir({ data: null, error: cancelada.error }, `cancelar la tarea de seguimiento de la oportunidad ${f.opportunity_id}`);
    }
  }
  await logOpportunityEvent({ opportunityId: f.opportunity_id, actor, dimension: "seguimiento", from: f.followup_state, to: "caido", reason: texto, detail: { regla: decision.regla } });
  return true;
}

/** Un presupuesto sale con la ventana de 24 h abierta: con un día y pico más entra lo que escribió la persona. */
const DIAS_DE_MENSAJES = DIAS_NIVEL_3 + 1.5;

/**
 * Chats que no pueden caer (26/12): los que atendés vos y todavía le deben algo a la persona (`deudaEnTuChat`), aunque
 * lo último sea nuestro: tu mensaje no salió, o salió solo el presupuesto y nadie contestó lo que preguntó. Son los
 * que muestra Prioritarios y con su mismo plazo: después de 30 días vuelven a la regla de siempre. Si una tanda no se
 * puede leer, sus chats tampoco caen en esta vuelta.
 */
async function chatsQueNoCaen(supabase: Db, chats: string[], ahora: Date): Promise<Set<string>> {
  const desde = new Date(ahora.getTime() - DIAS_DE_MENSAJES * 24 * 3_600_000).toISOString();
  const partes = await Promise.all(
    enTandas(chats, 100).map(async (tanda) => {
      try {
        const { filas, completa } = await leerTodasLasPaginas<MensajeDeChatTuyo>(
          (inicio, fin) =>
            (supabase.from("messages") as any)
              .select(`conversation_id, direction, sender_type, origin, delivery_status, created_at, body, al_escribir:metadata->>${MARCA_PRESUPUESTO_AL_ESCRIBIR}, campana:metadata->>campaign_id, conversations!inner(ai_enabled)`)
              .in("conversation_id", tanda)
              .eq("conversations.ai_enabled", false)
              .is("duplicate_of", null)
              .gte("created_at", desde)
              .order("id", { ascending: true })
              .range(inicio, fin),
          { tope: 20_000 }
        );
        if (!completa) throw new Error("demasiados mensajes para leerlos enteros");
        return tanda.filter((id) => deudaEnTuChat(filas.filter((m) => m.conversation_id === id)));
      } catch (err: any) {
        console.error(`[caidos] no se pudo leer si se les debe una respuesta; ${tanda.length} chats no caen en esta vuelta:`, err?.message ?? err);
        return tanda;
      }
    })
  );
  return new Set(partes.flat());
}

/** Clave de `system_settings`: desde cuándo corre el motor. La escribe la limpieza al terminar. */
export const CLAVE_CAIDOS = "caidos_automaticos";

/**
 * El motor arranca recién cuando la limpieza del 13/11 terminó: así lo viejo
 * queda en «Movidos en la limpieza», con su deshacer, y no cae sin registro.
 */
export async function caidosEncendidos(supabase: Db): Promise<boolean> {
  const { data } = await (supabase.from("system_settings") as any).select("value").eq("key", CLAVE_CAIDOS).maybeSingle();
  return Boolean((data as any)?.value?.desde);
}

export async function cerrarCaidos(opts: { ahora?: Date; maximo?: number } = {}): Promise<{ revisadas: number; caidas: number; sinEnviar: number; apagado?: true }> {
  const ahora = opts.ahora ?? new Date();
  const supabase = createAdminClient();
  if (!(await caidosEncendidos(supabase))) return { revisadas: 0, caidas: 0, sinEnviar: 0, apagado: true };
  const filas = await leerCandidatas(supabase, ahora, opts.maximo ?? 300);
  let caidas = 0;
  let sinEnviar = 0;
  const porCaer = filas.flatMap((f) => {
    const d = decidirCaida(datosDeFila(f, ahora));
    return d.caer ? [{ f, d }] : [];
  });
  const noCaen = await chatsQueNoCaen(supabase, [...new Set(porCaer.flatMap(({ f }) => f.conversation_id ?? []))], ahora);
  for (const { f, d } of porCaer) {
    if (f.conversation_id && noCaen.has(f.conversation_id)) continue;
    try {
      if (await aplicarCaida(supabase, f, d, ahora)) {
        caidas++;
        if (d.regla === "no_se_pudo_enviar") sinEnviar++;
      }
    } catch (err: any) {
      console.error(`[caidos] ${f.opportunity_id}:`, err?.message ?? err);
    }
  }
  return { revisadas: filas.length, caidas, sinEnviar };
}
