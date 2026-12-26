import { NextResponse } from "next/server";
import { areaCanalCampana, canalWhatsAppDeArea } from "@/lib/campanas/canal-whatsapp";
import { createAdminClient } from "@/lib/supabase/admin";
import { attachRecipients, baseContacts, comprobarBaseDeSeleccion, contactPriorities, SeleccionInvalida, planRecipients, planSummary } from "@/lib/campaign-recipients";
import { AREA_TO_RUBRO_ID } from "@/lib/rubros";
import { requireSession } from "@/lib/acceso/autorizacion";
import { validarEleccionWasender } from "@/lib/wasender/campanas";
import { respuestaErrorInterno } from "@/lib/error-publico";
import { ENTRENAMIENTO } from "@/lib/campanas/entrenamiento";
import { rechazoPorCosas } from "@/app/api/campaigns/control-de-perfil";

/**
 * Crea una campaña (siempre en borrador). Si viene `base_id` (toda una
 * base) o `contact_ids` (una selección), además los agrega como
 * destinatarios pendientes con el criterio único de
 * src/lib/campaign-recipients.ts. Nada se envía hasta lanzarla a mano.
 */
export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "El pedido no trae un JSON válido." }, { status: 400 });
  const contact_ids: string[] | undefined = body?.contact_ids;
  const base_id: string | undefined = typeof body?.base_id === "string" ? body.base_id : undefined;
  const include_previously_contacted = body?.include_previously_contacted;
  const {
    name,
    channel_id,
    message_template_name,
    min_send_delay_seconds,
    max_send_delay_seconds,
    daily_send_limit,
    batch_size,
    batch_pause_seconds,
    line_id,
    run_days,
    template_id,
    agent_role_id,
  } = body;
  // 10/11: método de envío. Todo lo demás (destinatarios, ritmo, días) es igual.
  const porWasender = body?.proveedor === "wasender";
  // 15/11: modo entrenamiento: 20 por día durante 7 días. El ritmo (esperas y lotes) lo trae el formulario,
  // que arranca con el de entrenamiento y se puede ajustar a mano.
  // Si se eligió a mano un límite menor, se respeta.
  const limitePedido = typeof daily_send_limit === "number" && daily_send_limit > 0 ? daily_send_limit : ENTRENAMIENTO.porDia;
  const entrenamiento = body?.entrenamiento === true ? { daily_send_limit: Math.min(limitePedido, ENTRENAMIENTO.porDia), entrenamiento_desde: new Date().toISOString() } : null;

  // La plantilla se elige del catálogo (pregunta 22) y puede quedar para
  // después: sin plantilla aprobada la campaña queda en borrador y no se lanza.
  if (!name || !channel_id) {
    return NextResponse.json({ error: "Faltan campos requeridos" }, { status: 400 });
  }

  // 25/12: todo lo que se nombra (canal, base, línea, rol y plantilla) tiene que ser del perfil que pide.
  const ajeno = await rechazoPorCosas(
    request,
    [
      ["channels", channel_id],
      ["imported_bases", base_id || (Array.isArray(contact_ids) && contact_ids.length > 0 ? body.origen_base_id : null)],
      porWasender ? ["wasender_lineas", body.wasender_line_id] : ["profile_lines", line_id],
      ["wasender_plantillas", porWasender && body.wasender_rotar_inicio !== true ? body.wasender_plantilla_id : null],
      ["agent_roles", agent_role_id],
    ],
    body
  );
  if (ajeno) return ajeno;

  const supabase = createAdminClient();

  // El área de la campaña tiene que ser la del canal que se eligió, no un
  // valor fijo. Antes acá se guardaba siempre "civil" sin importar qué
  // canal se hubiera seleccionado en el formulario — así que cualquier
  // campaña creada desde el panel de otro rubro (por ejemplo Agencia 0KM)
  // quedaba mal etiquetada como Jurídico/Civil y terminaba mezclada en las
  // estadísticas, el envío y el filtrado por área de esa otra línea.
  const { data: channel, error: channelError } = await supabase
    .from("channels")
    .select("area, type")
    .eq("id", channel_id)
    .single();

  if (channelError || !channel) {
    return NextResponse.json({ error: "El canal seleccionado no existe." }, { status: 400 });
  }

  if (channel.type !== "whatsapp") {
    return NextResponse.json({ error: "Elegí un canal de WhatsApp para la campaña." }, { status: 400 });
  }

  // Línea asignada (opcional al crear: sin línea la campaña queda en borrador
  // y no se puede lanzar hasta asignarla). Tiene que ser del mismo perfil.
  let lineId: string | null = null;
  let areaLinea: string | null = null;
  let waLineaId: string | null = null;
  let waPlantillaId: string | null = null;
  // 13/11: en vez de una plantilla, rotar entre las plantillas de inicio del perfil.
  const waRotar = porWasender && body?.wasender_rotar_inicio === true;
  if (porWasender) {
    waLineaId = typeof body?.wasender_line_id === "string" && body.wasender_line_id ? body.wasender_line_id : null;
    waPlantillaId = !waRotar && typeof body?.wasender_plantilla_id === "string" && body.wasender_plantilla_id ? body.wasender_plantilla_id : null;
    const problema = await validarEleccionWasender(AREA_TO_RUBRO_ID[channel.area as string], { lineaId: waLineaId, plantillaId: waPlantillaId }, supabase);
    if (problema) return NextResponse.json({ error: problema }, { status: 400 });
    if (waLineaId) {
      const { data: linea, error } = await (supabase.from("wasender_lineas" as any) as any).select("area").eq("id", waLineaId).maybeSingle();
      if (error || !linea) return NextResponse.json({ error: "No se pudo comprobar la línea de WhatsApp." }, { status: 503 });
      areaLinea = linea.area;
    }
  } else if (line_id) {
    const { data: line } = await supabase.from("profile_lines").select("id, rubro_id, area").eq("id", line_id).maybeSingle();
    if (!line || line.rubro_id !== AREA_TO_RUBRO_ID[channel.area as string]) {
      return NextResponse.json({ error: "La línea elegida no pertenece a este perfil." }, { status: 400 });
    }
    lineId = line.id;
    areaLinea = line.area;
  }
  // 26/12: si la línea recibe las respuestas en otra área del perfil, se guarda el canal de esa área.
  let canalDeSalida = channel_id;
  const areaSalida = areaLinea ? areaCanalCampana(channel.area, areaLinea, porWasender ? "wasender" : "meta") : null;
  if (areaSalida && areaSalida !== channel.area) {
    const canal = await canalWhatsAppDeArea(supabase, areaSalida);
    if (!canal.ok) return NextResponse.json({ error: canal.motivo }, { status: 503 });
    canalDeSalida = canal.id;
  }
  // 24/10: rol del bot para esta campaña (opcional). Tiene que ser del mismo perfil.
  let rolId: string | null = null;
  if (typeof agent_role_id === "string" && agent_role_id) {
    const { data: rol } = await supabase.from("agent_roles" as any).select("id, rubro_id, archived_at").eq("id", agent_role_id).maybeSingle();
    if (!rol || (rol as any).rubro_id !== AREA_TO_RUBRO_ID[channel.area as string] || (rol as any).archived_at) {
      return NextResponse.json({ error: "El rol elegido no es de este perfil o está archivado." }, { status: 400 });
    }
    rolId = (rol as any).id;
  }
  // Días de ejecución: los domingos no se envía (pregunta 39), así que no se guardan.
  const runDays = Array.isArray(run_days)
    ? Array.from(new Set(run_days.map(Number).filter((d: number) => Number.isInteger(d) && d >= 1 && d <= 6))).sort()
    : null;

  // Plantilla del catálogo asignada a esa línea para campañas. Un nombre
  // escrito a mano se guarda solo como referencia: no cuenta como aprobada.
  let templateId: string | null = null;
  let templateName: string | null =
    typeof message_template_name === "string" && message_template_name.trim() ? message_template_name.trim() : null;
  if (template_id && !porWasender) {
    if (!lineId) {
      return NextResponse.json({ error: "Para elegir la plantilla, primero asigná la línea que envía." }, { status: 400 });
    }
    const { data: assignment } = await supabase
      .from("template_assignments")
      .select("id, template:whatsapp_templates(id, name)")
      .eq("line_id", lineId)
      .eq("purpose", "campana")
      .eq("template_id", template_id)
      .eq("active", true)
      .maybeSingle();
    const tpl = (assignment as any)?.template;
    if (!tpl) {
      return NextResponse.json({ error: "Esa plantilla no está asignada a la línea para campañas." }, { status: 400 });
    }
    templateId = tpl.id;
    templateName = tpl.name;
  }

  if (!base_id && contact_ids !== undefined && !Array.isArray(contact_ids)) {
    return NextResponse.json({ error: "Selección inválida" }, { status: 400 });
  }
  // Destinatarios: de una base completa (base_id) o de una selección
  // (contact_ids). Un solo criterio para los dos casos (ver
  // src/lib/campaign-recipients.ts): los detenidos nunca entran y los ya
  // contactados quedan afuera salvo decisión explícita. La campaña queda en
  // borrador: crearla no envía nada. La prioridad de envío sale de la lesión
  // ("diagnostico"/"tipo_de_consulta"): fractura, muerte o amputación van
  // primero — ver computeCampaignPriority.
  let plan: Awaited<ReturnType<typeof planRecipients>> | null = null;
  try {
    if (base_id || (Array.isArray(contact_ids) && contact_ids.length > 0)) {
      let ids: string[] = [];
      let priority = new Map<string, number>();
      let filasSinContacto = 0;
      if (base_id) {
        const { data: base, error } = await supabase.from("imported_bases").select("id, area").eq("id", base_id).maybeSingle();
        if (error) throw error;
        if (!base || base.area !== channel.area) {
          return NextResponse.json(
            { error: "La base no es de este perfil o no existe." },
            { status: 400 }
          );
        }
        const bc = await baseContacts(base_id);
        ids = bc.ids;
        priority = bc.priority;
        filasSinContacto = bc.filasSinContacto;
      } else {
        await comprobarBaseDeSeleccion(body?.origen_base_id);
        ids = contact_ids as string[];
        priority = await contactPriorities(ids, channel.area);
      }
      plan = await planRecipients(ids, {
        includePreviouslyContacted: include_previously_contacted === true,
        priority,
        filasSinContacto,
      });
    }
  } catch (err) {
    if (err instanceof SeleccionInvalida) return NextResponse.json({ error: err.message }, { status: 400 });
    return NextResponse.json({ error: "No se pudieron verificar los destinatarios. Volvé a intentar." }, { status: 503 });
  }

  const { data: campaign, error } = await supabase
    .from("campaigns")
    .insert({
      name,
      area: channel.area,
      channel_id: canalDeSalida,
      message_template_name: templateName,
      template_id: templateId,
      status: "borrador",
      line_id: lineId,
      ...(porWasender ? { proveedor: "wasender", wasender_line_id: waLineaId, wasender_plantilla_id: waPlantillaId, wasender_rotar_inicio: waRotar } : {}),
      agent_role_id: rolId,
      run_days: runDays && runDays.length > 0 && runDays.length < 6 ? runDays : null,
      // Ritmo "seguro" para no generar bloqueos de WhatsApp: por defecto un
      // tiempo al azar entre 50s y 200s antes de cada mensaje nuevo (no un
      // número fijo, para que parezca una persona mandando a mano), en
      // lotes de 10, con 5min de pausa entre lote y lote. Configurable,
      // pero estos son los valores que pidió el estudio.
      min_send_delay_seconds:
        typeof min_send_delay_seconds === "number" && min_send_delay_seconds > 0
          ? min_send_delay_seconds
          : 50,
      max_send_delay_seconds:
        typeof max_send_delay_seconds === "number" && max_send_delay_seconds > 0
          ? max_send_delay_seconds
          : 200,
      daily_send_limit:
        typeof daily_send_limit === "number" && daily_send_limit > 0 ? daily_send_limit : null,
      batch_size: typeof batch_size === "number" && batch_size > 0 ? batch_size : 10,
      batch_pause_seconds:
        typeof batch_pause_seconds === "number" && batch_pause_seconds > 0
          ? batch_pause_seconds
          : 300,
      ...(entrenamiento ?? {}),
    } as any)
    .select()
    .single();

  if (error) return respuestaErrorInterno(error, "campaigns");

  let destinatarios: ReturnType<typeof planSummary> | null = null;
  try {
    if (plan) {
      await attachRecipients(campaign.id, plan);
      destinatarios = planSummary(plan);
    }
  } catch (err: any) {
    return NextResponse.json(
      { campaign, warning: `Campaña creada, pero falló agregar contactos: ${String(err?.message ?? err)}` },
      { status: 207 }
    );
  }

  return NextResponse.json({
    campaign,
    destinatarios,
    excluidos_por_detencion: destinatarios?.detenidos ?? 0,
  });
}
