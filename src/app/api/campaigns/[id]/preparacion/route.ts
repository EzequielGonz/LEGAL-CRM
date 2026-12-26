import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { campaignReadiness } from "@/lib/profiles";
import { getAutomationPause } from "@/lib/automation-pause";
import { requireSession } from "@/lib/acceso/autorizacion";
import { preparacionWasender, proveedorDe } from "@/lib/wasender/campanas";
import { avisoAlReanudarPorSpam } from "@/lib/envios/freno-spam";
import { frenosSpamVigentes } from "@/lib/whatsapp/freno-spam-servidor";
import { rechazoPorCosas } from "@/app/api/campaigns/control-de-perfil";

export const dynamic = "force-dynamic";

/** Qué falta para poder lanzar la campaña (se muestra junto al botón). */
export async function GET(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const ajeno = await rechazoPorCosas(request, [["campaigns", params.id]]);
  if (ajeno) return ajeno;
  const supabase = createAdminClient();
  const { data: campaign } = await supabase
    .from("campaigns")
    .select("area, line_id, message_template_name, template_id, archived_at, status, pause_reason, proveedor, wasender_line_id, wasender_plantilla_id, wasender_rotar_inicio" as any)
    .eq("id", params.id)
    .maybeSingle() as { data: any };
  if (!campaign) return NextResponse.json({ error: "Campaña no encontrada" }, { status: 404 });
  // 10/11: por Wasender se comprueban la línea y la plantilla propias.
  const readiness = proveedorDe(campaign) === "wasender" ? await preparacionWasender(campaign, supabase) : await campaignReadiness(campaign as any);
  const pause = await getAutomationPause();
  const missing = [...readiness.missing];
  if (campaign.archived_at) missing.unshift("La campaña está archivada (recuperala primero)");
  // 26/12: freno por spam de la línea en las últimas 24 h. Avisa, no impide. Si no se puede leer, sin aviso.
  const porMeta = proveedorDe(campaign) !== "wasender" && !!campaign.line_id;
  const freno = porMeta ? (await frenosSpamVigentes(new Date(), supabase).catch(() => null))?.[campaign.line_id] : null;
  return NextResponse.json({
    aviso_spam: avisoAlReanudarPorSpam(freno, new Date()),
    ready: missing.length === 0 && !pause.outboundPaused,
    missing,
    pausa_general: pause.outboundPaused,
    pause_reason:
      campaign.status === "pausada"
        ? campaign.pause_reason ?? "Pausada antes de la Etapa 1 (sin motivo registrado)"
        : null,
  });
}
