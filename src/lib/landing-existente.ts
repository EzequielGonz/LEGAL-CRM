/**
 * Formulario web de alguien que ya estaba en la base (25/12). La protección del 11/12 sigue igual: el teléfono no
 * está verificado, así que no se escribe en su chat ni en sus notas. La consulta queda en el historial de la ficha
 * y acá se deja el trabajo a la vista: un recordatorio en «Hoy» del perfil y un aviso al equipo, los dos sin datos
 * personales ni el texto de la consulta.
 */
import { MOTIVO_FORMULARIO_EXISTENTE, TEXTO_RECORDATORIO_FORMULARIO, avisoFormularioExistente } from "@/lib/landing-lead";
import { esperaAUnaPersona } from "@/lib/definiciones/cifras";
import { inicioDePerfil, perfilDeArea } from "@/lib/navegacion";
import { setOpportunityState } from "@/lib/opportunities";
import { sendToDevices } from "@/lib/push";
import { crearRecordatorio, recordatoriosDelContacto } from "@/lib/recordatorios/servidor";
import { finDelDiaAR } from "@/lib/recordatorios/reglas";
import { RUBRO_IDS } from "@/lib/rubros";
import type { Area } from "@/lib/supabase/database.types";

type OportunidadLeida = { id: string; attention_state?: string | null; capture_state?: string | null; attention_category?: string | null };

/** Devuelve si quedó trabajo a la vista del equipo. El aviso al teléfono es un extra: si falla, no cambia el resultado. */
export async function dejarFormularioALaVista(e: { contactId: string; oportunidad: OportunidadLeida; area: Area; ahora?: Date }): Promise<boolean> {
  const ahora = e.ahora ?? new Date();
  const perfil = perfilDeArea(e.area);
  let aLaVista = false;
  try {
    // Si ya hay uno a la vista en «Hoy», alcanza con ese: la consulta nueva se lee en la misma ficha. Uno pospuesto no cuenta.
    const finDeHoy = finDelDiaAR(ahora).getTime();
    const pendientes = await recordatoriosDelContacto(perfil, e.contactId);
    if (!pendientes.some((r) => r.texto === TEXTO_RECORDATORIO_FORMULARIO && Date.parse(r.vence_at) < finDeHoy)) {
      await crearRecordatorio({ perfil, contactId: e.contactId, texto: TEXTO_RECORDATORIO_FORMULARIO, vence: ahora, origen: "ficha" });
    }
    aLaVista = true;
  } catch (err) {
    console.error("[landing] No se pudo dejar el recordatorio; se marca que espera a una persona:", (err as Error)?.message ?? err);
    try {
      // Un perdido o un detenido no aparece entre quienes esperan, y a quien ya lo atiende alguien no se le cambia: ahí no alcanza.
      if (e.oportunidad.attention_state === "humano_en_curso" || !esperaAUnaPersona({ ...e.oportunidad, attention_state: "requiere_humano" })) return false;
      await setOpportunityState({ opportunityId: e.oportunidad.id, dimension: "atencion", field: "attention_state", value: "requiere_humano", actor: "sistema", reason: "Volvió a consultar por la web", detail: { motivo: MOTIVO_FORMULARIO_EXISTENTE } });
      aLaVista = true;
    } catch (err2) {
      console.error("[landing] Tampoco se pudo marcar la atención:", (err2 as Error)?.message ?? err2);
    }
  }
  try {
    await sendToDevices({ ...avisoFormularioExistente(e.contactId, ahora), url: inicioDePerfil(perfil), tag: "formulario-web", kind: "aviso", rubroId: RUBRO_IDS[perfil] });
  } catch (err) {
    console.error("[landing] No se pudo avisar a los dispositivos:", (err as Error)?.message ?? err);
  }
  return aLaVista;
}
