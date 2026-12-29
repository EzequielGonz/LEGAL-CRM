/**
 * Campañas armadas por el asistente (19/10). Misma regla que la pantalla de
 * Campañas: la campaña siempre nace en borrador, la línea tiene que ser del
 * perfil, la plantilla sale del catálogo asignada a esa línea, los detenidos
 * nunca entran y los ya contactados quedan afuera. Crear no envía nada.
 */
import { areaCanalCampana, canalWhatsAppDeArea } from "@/lib/campanas/canal-whatsapp";
import { createAdminClient } from "@/lib/supabase/admin";
import { attachRecipients, baseContacts, planRecipients, planSummary } from "@/lib/campaign-recipients";
import { AREA_TO_RUBRO_ID } from "@/lib/rubros";
import { NO_SE_LEYO_LA_BASE } from "@/lib/bases/no-se-leyo";

export interface PedidoCampana {
  nombre: string;
  channel_id: string;
  area: string;
  base_id: string;
  line_id: string;
  template_id: string;
  run_days: number[] | null;
  daily_send_limit: number | null;
}

export function diasDeEjecucion(v: unknown): number[] | null {
  if (!Array.isArray(v)) return null;
  const dias = Array.from(new Set(v.map(Number).filter((d) => Number.isInteger(d) && d >= 1 && d <= 6))).sort();
  return dias.length > 0 && dias.length < 6 ? dias : null;
}

/** Valida el pedido contra la base real y devuelve la vista previa de destinatarios. Solo lectura. */
export async function validarPedidoCampana(p: PedidoCampana) {
  const s = createAdminClient();
  const rubroId = AREA_TO_RUBRO_ID[p.area];
  const { data: canal } = await s.from("channels").select("id, area").eq("id", p.channel_id).maybeSingle();
  if (!canal || !rubroId || AREA_TO_RUBRO_ID[canal.area] !== rubroId) throw new Error("El canal no es de este perfil.");
  const { data: base, error: errBase } = await s.from("imported_bases").select("id, area, name, archived_at").eq("id", p.base_id).maybeSingle();
  if (errBase) throw new Error(NO_SE_LEYO_LA_BASE);
  if (!base || base.area !== p.area || base.archived_at) throw new Error("La base no existe, está archivada o es de otro perfil.");
  const { data: linea } = await s.from("profile_lines").select("id, area, rubro_id, label, active, use_for_campaigns").eq("id", p.line_id).maybeSingle();
  if (!linea || linea.rubro_id !== rubroId || !linea.active || !linea.use_for_campaigns) throw new Error("La línea no es de este perfil o no está habilitada para campañas.");
  // 26/12: el canal sale de la línea. Una propuesta guardada antes con otro canal del perfil se crea con el correcto.
  const deLaLinea = await canalWhatsAppDeArea(s, areaCanalCampana(p.area, linea.area, "meta"));
  if (!deLaLinea.ok) throw new Error(deLaLinea.motivo);
  const { data: asig } = await s
    .from("template_assignments")
    .select("template:whatsapp_templates(id, name)")
    .eq("line_id", p.line_id)
    .eq("purpose", "campana")
    .eq("template_id", p.template_id)
    .eq("active", true)
    .maybeSingle();
  const plantilla = (asig as any)?.template;
  if (!plantilla) throw new Error("Esa plantilla no está asignada a la línea para campañas.");
  const bc = await baseContacts(p.base_id);
  const plan = await planRecipients(bc.ids, { campaignId: null, includePreviouslyContacted: false, priority: bc.priority, filasSinContacto: bc.filasSinContacto });
  return { base, linea, canalId: deLaLinea.id, plantilla: { id: plantilla.id as string, name: plantilla.name as string }, destinatarios: planSummary(plan), plan };
}

/** Datos de una campaña nueva en borrador (los usan el asistente y el orquestador del Cerebro). */
export interface DatosCampanaBorrador {
  nombre: string;
  area: string;
  channel_id: string;
  line_id: string;
  plantilla: { id: string; name: string };
  run_days: number[] | null;
  daily_send_limit: number | null;
}

/**
 * Inserta la campaña en borrador con el ritmo de siempre (50 a 200 segundos entre mensajes, lotes de 10
 * con 5 minutos de pausa). No valida ni agrega destinatarios: eso lo hace quien la llama. No envía nada.
 */
export async function insertarCampanaBorrador(d: DatosCampanaBorrador): Promise<{ id: string; name: string }> {
  const s = createAdminClient();
  const { data: campana, error } = await s
    .from("campaigns")
    .insert({
      name: d.nombre.slice(0, 120),
      area: d.area,
      channel_id: d.channel_id,
      message_template_name: d.plantilla.name,
      template_id: d.plantilla.id,
      status: "borrador",
      line_id: d.line_id,
      run_days: d.run_days,
      min_send_delay_seconds: 50,
      max_send_delay_seconds: 200,
      daily_send_limit: d.daily_send_limit,
      batch_size: 10,
      batch_pause_seconds: 300,
    })
    .select("id, name")
    .single();
  if (error || !campana) throw new Error(`No se pudo crear la campaña: ${error?.message ?? "sin respuesta"}`);
  return { id: campana.id as string, name: campana.name as string };
}

/** Crea la campaña en borrador con sus destinatarios pendientes. No envía nada. */
export async function crearCampanaBorrador(p: PedidoCampana) {
  const v = await validarPedidoCampana(p);
  const campana = await insertarCampanaBorrador({
    nombre: p.nombre,
    area: p.area,
    channel_id: v.canalId,
    line_id: p.line_id,
    plantilla: v.plantilla,
    run_days: p.run_days,
    daily_send_limit: p.daily_send_limit,
  });
  const plan = await planRecipients(v.plan.elegibles, { campaignId: campana.id, includePreviouslyContacted: false, priority: v.plan.priority });
  const agregados = await attachRecipients(campana.id, plan);
  return { campana_id: campana.id, nombre: campana.name, destinatarios_agregados: agregados, estado: "borrador" };
}
