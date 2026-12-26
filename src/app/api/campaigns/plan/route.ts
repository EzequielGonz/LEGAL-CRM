import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { baseContacts, comprobarBaseDeSeleccion, contactPriorities, SeleccionInvalida, planRecipients, planSummary } from "@/lib/campaign-recipients";
import { getCampaignInfo } from "@/lib/campaign-metrics";
import { leerSolapesDeContactos } from "@/lib/campanas/previa-servidor";
import { requireSession } from "@/lib/acceso/autorizacion";
import { respuestaErrorInterno } from "@/lib/error-publico";
import { esFallaDeBase } from "@/lib/base/resultado";
import { noSeLeyoLaBase } from "@/lib/bases/no-se-leyo";
import { rechazoPorCosas } from "@/app/api/campaigns/control-de-perfil";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Vista previa de destinatarios, sin guardar nada: cuántos contactos de una
 * base (o de una selección) entrarían a una campaña, cuántos quedan afuera
 * por detención, por contacto anterior o porque ya están en la campaña.
 * Se muestra antes de confirmar; no agrega ni envía.
 *
 * Body: { base_id? | (contact_ids, origen_base_id), campaign_id?, include_previously_contacted? }
 */
export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Body inválido" }, { status: 400 });
  const { base_id, contact_ids, campaign_id, include_previously_contacted } = body as {
    base_id?: string;
    contact_ids?: string[];
    campaign_id?: string;
    include_previously_contacted?: boolean;
  };
  if (!base_id && !(Array.isArray(contact_ids) && contact_ids.length > 0)) {
    return NextResponse.json({ error: "Falta la base o la selección de contactos" }, { status: 400 });
  }

  // 25/12: la campaña, la base (o la de origen de la selección) y el canal tienen que ser del perfil que pide.
  const ajeno = await rechazoPorCosas(
    request,
    [["campaigns", campaign_id], ["imported_bases", base_id || body.origen_base_id], ["channels", body.channel_id]],
    body
  );
  if (ajeno) return ajeno;

  const supabase = createAdminClient();
  const campaign = campaign_id ? await getCampaignInfo(campaign_id) : null;
  if (campaign_id && !campaign) return NextResponse.json({ error: "Campaña no encontrada" }, { status: 404 });

  try {
    let ids: string[];
    let priority: Map<string, number>;
    let filasSinContacto = 0;
    let base: { id: string; name: string; area: string; total_rows: number } | null = null;
    if (base_id) {
      const { data, error } = await supabase
        .from("imported_bases")
        .select("id, name, area, total_rows")
        .eq("id", base_id)
        .maybeSingle();
      if (error) return noSeLeyoLaBase("campaigns/plan", error);
      if (!data) return NextResponse.json({ error: "Base no encontrada" }, { status: 404 });
      base = data as any;
      if (campaign && campaign.area !== data.area) {
        return NextResponse.json(
          { error: "La base y la campaña son de áreas o perfiles distintos." },
          { status: 400 }
        );
      }
      const bc = await baseContacts(base_id);
      ids = bc.ids;
      priority = bc.priority;
      filasSinContacto = bc.filasSinContacto;
    } else {
      await comprobarBaseDeSeleccion(body.origen_base_id);
      ids = contact_ids as string[];
      let area = campaign?.area;
      if (!area && body.channel_id) {
        const { data, error } = await supabase.from("channels").select("area").eq("id", body.channel_id).maybeSingle();
        if (error) throw error;
        area = data?.area;
      }
      if (!area) return NextResponse.json({ error: "Falta un canal o campaña válida." }, { status: 400 });
      priority = await contactPriorities(ids, area);
    }
    const plan = await planRecipients(ids, {
      campaignId: campaign?.id ?? null,
      includePreviouslyContacted: include_previously_contacted === true,
      priority,
      filasSinContacto,
    });
    // 25/12 (CAMP-4): al sumar a una campaña, cuántos frenaría el tope y cuántos esperan en otra. null = no se sabe.
    const solapes = campaign
      ? await leerSolapesDeContactos(plan.elegibles, { area: campaign.area, campaignId: campaign.id }).catch((e) => {
          console.error("[campaigns/plan] sin calcular tope y otras campañas:", e?.message ?? e);
          return { frenados_por_tope: null, en_otra_campana: null };
        })
      : {};
    return NextResponse.json({ campaign, base, plan: { ...planSummary(plan), ...solapes } });
  } catch (err: any) {
    if (err instanceof SeleccionInvalida) return NextResponse.json({ error: err.message }, { status: 400 });
    if (esFallaDeBase(err) && err.contexto.includes("base")) return noSeLeyoLaBase("campaigns/plan", err);
    return respuestaErrorInterno(err, "campaigns/plan", 500);
  }
}
