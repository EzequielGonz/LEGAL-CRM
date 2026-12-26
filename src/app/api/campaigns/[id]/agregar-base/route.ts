import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  attachRecipients,
  baseContacts,
  SeleccionInvalida,
  CAMPAIGN_STATES_ACCEPTING_RECIPIENTS,
  planRecipients,
  planSummary,
} from "@/lib/campaign-recipients";
import { getCampaignInfo } from "@/lib/campaign-metrics";
import { requireSession } from "@/lib/acceso/autorizacion";
import { respuestaErrorInterno } from "@/lib/error-publico";
import { esFallaDeBase } from "@/lib/base/resultado";
import { noSeLeyoLaBase } from "@/lib/bases/no-se-leyo";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";
import { rechazoPorCosas } from "@/app/api/campaigns/control-de-perfil";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Agrega a una campaña los contactos de una base ya importada (con el
 * mismo criterio que la vista previa de /api/campaigns/plan). Es una acción
 * explícita y separada de la carga: subir un archivo nunca agrega a nadie
 * por sí solo. No lanza la campaña ni envía: si la campaña está en curso
 * hay que pausarla antes, para que nadie reciba mensajes sin una
 * confirmación de lanzamiento.
 *
 * Body: { base_id, include_previously_contacted? }
 */
export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const freno = respuestaDiferidoFrenado("sumar contactos a la campaña");
  if (freno) return freno;
  const body = await request.json().catch(() => null);
  const baseId = body?.base_id;
  if (typeof baseId !== "string" || !baseId) {
    return NextResponse.json({ error: "Falta la base" }, { status: 400 });
  }

  // 25/12: la campaña y la base tienen que ser del perfil que pide.
  const ajeno = await rechazoPorCosas(request, [["campaigns", params.id], ["imported_bases", baseId]], body);
  if (ajeno) return ajeno;

  const campaign = await getCampaignInfo(params.id);
  if (!campaign) return NextResponse.json({ error: "Campaña no encontrada" }, { status: 404 });
  if (campaign.archived) {
    return NextResponse.json({ error: "La campaña está archivada: recuperala antes de agregar contactos." }, { status: 409 });
  }
  if (!CAMPAIGN_STATES_ACCEPTING_RECIPIENTS.includes(campaign.status)) {
    return NextResponse.json(
      { error: "La campaña está en curso: pausala antes de agregar contactos, así nadie recibe mensajes sin confirmar." },
      { status: 409 }
    );
  }

  const supabase = createAdminClient();
  const { data: base, error: errBase } = await supabase.from("imported_bases").select("id, area").eq("id", baseId).maybeSingle();
  if (errBase) return noSeLeyoLaBase("campaigns/[id]/agregar-base", errBase);
  if (!base) return NextResponse.json({ error: "Base no encontrada" }, { status: 404 });
  if (base.area !== campaign.area) {
    return NextResponse.json({ error: "La base y la campaña son de áreas o perfiles distintos." }, { status: 400 });
  }

  try {
    const bc = await baseContacts(baseId);
    const plan = await planRecipients(bc.ids, {
      campaignId: campaign.id,
      includePreviouslyContacted: body?.include_previously_contacted === true,
      priority: bc.priority,
      filasSinContacto: bc.filasSinContacto,
    });
    const agregados = await attachRecipients(campaign.id, plan);
    return NextResponse.json({ ok: true, agregados, plan: planSummary(plan), campaign });
  } catch (err: any) {
    if (err instanceof SeleccionInvalida) return NextResponse.json({ error: err.message }, { status: 400 });
    if (esFallaDeBase(err) && err.contexto.includes("base")) return noSeLeyoLaBase("campaigns/[id]/agregar-base", err);
    return respuestaErrorInterno(err, "campaigns/[id]/agregar-base", 500);
  }
}
