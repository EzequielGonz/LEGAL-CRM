/**
 * Formulario web de alguien que ya estaba en la base (25/12). La protección del 11/12 sigue igual: el teléfono no
 * está verificado, así que no se escribe en su chat ni en sus notas. La consulta queda en el historial de la ficha
 * y acá se deja el trabajo a la vista: un recordatorio en «Hoy» del perfil y un aviso al equipo, los dos sin datos
 * personales ni el texto de la consulta.
 * 26/12: lo mismo para quien dejó un teléfono que no se entiende, sea nuevo o no.
 */
import { after } from "next/server";
import { SIN_PRESUPUESTO_SOLO } from "@/lib/ai-agent/espera";
import { siguenEsperando, type RespuestaHumana } from "@/lib/cifras/esperan";
import { ultimosMensajesDe } from "@/lib/hoy/colas";
import { MOTIVO_FORMULARIO_EXISTENTE, TEXTO_RECORDATORIO_FORMULARIO, TEXTO_RECORDATORIO_TELEFONO, avisoFormularioExistente } from "@/lib/landing-lead";
import { esperaAUnaPersona } from "@/lib/definiciones/cifras";
import { inicioDePerfil, perfilDeArea } from "@/lib/navegacion";
import { setOpportunityState } from "@/lib/opportunities";
import { sendToDevices } from "@/lib/push";
import { crearRecordatorio, recordatoriosDelContacto } from "@/lib/recordatorios/servidor";
import { finDelDiaAR } from "@/lib/recordatorios/reglas";
import { RUBRO_IDS } from "@/lib/rubros";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Area } from "@/lib/supabase/database.types";

type OportunidadLeida = { id: string; attention_state?: string | null; capture_state?: string | null; attention_category?: string | null; conversation_id?: string | null; last_inbound_at?: string | null; updated_at?: string | null };

/** Corre la tarea después de responder. Fuera de un pedido de Next (pruebas) `after` no existe: corre sin esperarla. */
function despuesDeResponder(tarea: () => Promise<void>) {
  try {
    after(tarea);
  } catch {
    void tarea();
  }
}

/**
 * ¿Quedaría fuera de «Esperan respuesta» aunque se marque que espera a una persona? Pasa si alguien del equipo
 * escribió después del último mensaje de la persona. Misma regla que la cifra (`siguenEsperando`). Si no se puede
 * leer el chat, lanza.
 */
async function yaLeContestoElEquipo(o: OportunidadLeida, ahora: Date): Promise<boolean> {
  if (!o.conversation_id) return false;
  // Sin mensaje de la persona, la cifra mira `updated_at`, que al marcarla pasa a ser ahora.
  const desde = o.last_inbound_at ?? (o.attention_state === "requiere_humano" ? o.updated_at ?? null : ahora.toISOString());
  const [ultimos, humanas] = await Promise.all([
    ultimosMensajesDe([o.conversation_id]),
    (createAdminClient().from("messages") as any).select("conversation_id, created_at, delivery_status").eq("conversation_id", o.conversation_id).eq("sender_type", "admin").is("duplicate_of", null).is(SIN_PRESUPUESTO_SOLO, null).order("created_at", { ascending: false }).limit(50),
  ]);
  if (humanas.error) throw new Error(humanas.error.message);
  return siguenEsperando([{ conversationId: o.conversation_id, desde }], ultimos, (humanas.data ?? []) as RespuestaHumana[]).length === 0;
}

/** Devuelve si quedó trabajo a la vista del equipo. El aviso al teléfono es un extra: sale después y no cambia el resultado. */
export async function dejarFormularioALaVista(e: { contactId: string; oportunidad: OportunidadLeida; area: Area; telefonoDudoso?: boolean; ahora?: Date }): Promise<boolean> {
  const ahora = e.ahora ?? new Date();
  const texto = e.telefonoDudoso ? TEXTO_RECORDATORIO_TELEFONO : TEXTO_RECORDATORIO_FORMULARIO;
  const perfil = perfilDeArea(e.area);
  try {
    // Si ya hay uno a la vista en «Hoy», alcanza con ese: la consulta nueva se lee en la misma ficha. Uno pospuesto no cuenta.
    const finDeHoy = finDelDiaAR(ahora).getTime();
    const pendientes = await recordatoriosDelContacto(perfil, e.contactId);
    if (!pendientes.some((r) => r.texto === texto && Date.parse(r.vence_at) < finDeHoy)) {
      await crearRecordatorio({ perfil, contactId: e.contactId, texto, vence: ahora, origen: "ficha" });
    }
  } catch (err) {
    console.error("[landing] No se pudo dejar el recordatorio; se marca que espera a una persona:", (err as Error)?.message ?? err);
    // Sin recordatorio no hay aviso: diría que está en «Hoy» y gastaría la clave del día.
    try {
      // Un perdido o un detenido no aparece entre quienes esperan, a quien ya lo atiende alguien no se le cambia y
      // a quien el equipo le escribió último tampoco se lo ve: ahí no alcanza.
      if (e.oportunidad.attention_state === "humano_en_curso" || !esperaAUnaPersona({ ...e.oportunidad, attention_state: "requiere_humano" })) return false;
      if (await yaLeContestoElEquipo(e.oportunidad, ahora)) return false;
      await setOpportunityState({ opportunityId: e.oportunidad.id, dimension: "atencion", field: "attention_state", value: "requiere_humano", actor: "sistema", reason: e.telefonoDudoso ? "Consultó por la web con un teléfono que no se entiende" : "Volvió a consultar por la web", detail: { motivo: MOTIVO_FORMULARIO_EXISTENTE } });
      return true;
    } catch (err2) {
      console.error("[landing] Tampoco se pudo marcar la atención:", (err2 as Error)?.message ?? err2);
      return false;
    }
  }
  despuesDeResponder(async () => {
    try {
      await sendToDevices({ ...avisoFormularioExistente(e.contactId, ahora, e.telefonoDudoso), url: inicioDePerfil(perfil), tag: "formulario-web", kind: "aviso", rubroId: RUBRO_IDS[perfil] });
    } catch (err) {
      console.error("[landing] No se pudo avisar a los dispositivos:", (err as Error)?.message ?? err);
    }
  });
  return true;
}
