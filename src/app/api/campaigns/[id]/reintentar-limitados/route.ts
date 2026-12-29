import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireSession } from "@/lib/acceso/autorizacion";
import { respuestaErrorInterno } from "@/lib/error-publico";
import { esUuid } from "@/lib/rutas/comprobar";
import { controlPerfilCampana, perfilDelPedido } from "@/lib/campanas/perfil-campana";
import { errorAlReintentar131049, esReintentable131049, puedeReintentarLimitados } from "@/lib/envios/freno-131049";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";

export const dynamic = "force-dynamic";

/** Cuántos destinatarios se vuelven a la cola por pedido (el resto, con otro clic). */
const TANDA = 300;

/**
 * «Volver a la cola los limitados por Meta» (10/12, urgentes). Los destinatarios que Meta frenó con 131049
 * (tope de marketing por persona) no se dan por perdidos: una persona los vuelve a «pendiente» con la campaña
 * pausada. No se borra nada: el error anterior queda escrito en el destinatario y el cambio en ops_change_log.
 * Nada se envía desde acá; salen cuando la persona reanuda la campaña.
 */
export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const freno = respuestaDiferidoFrenado("reintentar envíos");
  if (freno) return freno;
  if (!esUuid(id)) return NextResponse.json({ error: "Campaña inválida" }, { status: 400 });
  // 11/12 (Dirección): solo una campaña del perfil desde el que se pide.
  const cuerpo = await request.json().catch(() => ({}));
  const perfil = perfilDelPedido({ cuerpo, url: request.url, referer: request.headers.get("referer") });

  const supabase = createAdminClient();
  const { data: campana, error: errCampana } = await supabase
    .from("campaigns")
    .select("id, status, archived_at, area")
    .eq("id", id)
    .maybeSingle();
  if (errCampana) return respuestaErrorInterno(errCampana, "campaigns/[id]/reintentar-limitados");
  if (!campana) return NextResponse.json({ error: "Campaña no encontrada" }, { status: 404 });
  const fueraDePerfil = controlPerfilCampana((campana as { area?: string | null }).area, perfil);
  if (fueraDePerfil) return NextResponse.json({ error: fueraDePerfil.error }, { status: fueraDePerfil.status });
  const permiso = puedeReintentarLimitados(campana as { status: string | null; archived_at: string | null });
  if (!permiso.ok) return NextResponse.json({ error: permiso.motivo }, { status: 409 });

  const { data: filas, error: errFilas } = await supabase
    .from("campaign_contacts")
    .select("id, status, error")
    .eq("campaign_id", id)
    .eq("status", "fallo")
    .ilike("error", "%131049%")
    .limit(TANDA + 1);
  if (errFilas) return respuestaErrorInterno(errFilas, "campaigns/[id]/reintentar-limitados");

  const candidatas = (filas ?? []).filter((f) => esReintentable131049(f as { status: string; error: unknown })).slice(0, TANDA);
  let vueltos = 0;
  for (const f of candidatas) {
    const { data: hecho, error } = await (supabase.from("campaign_contacts") as any)
      .update({
        status: "pendiente",
        claim_token: null,
        claimed_at: null,
        send_started_at: null,
        send_uncertain: false,
        error: errorAlReintentar131049((f as { error: unknown }).error),
      })
      .eq("id", (f as { id: string }).id)
      .eq("status", "fallo")
      .select("id");
    if (error) {
      console.warn("[reintentar-limitados] no se pudo volver a la cola un destinatario", error.message);
      continue;
    }
    vueltos += Array.isArray(hecho) ? hecho.length : 0;
  }

  if (vueltos > 0) {
    const { error: errLog } = await (supabase.from("ops_change_log" as any) as any).insert({
      actor: "panel",
      action: "campana_reintentar_131049",
      target: id,
      before: { limitados: candidatas.length },
      after: { vueltos_a_la_cola: vueltos, perfil },
      note: "Una persona volvió a la cola los destinatarios que Meta había limitado (131049).",
    });
    if (errLog) console.warn("[reintentar-limitados] no se pudo anotar en ops_change_log", errLog.message);
  }

  const quedan = (filas?.length ?? 0) > TANDA;
  return NextResponse.json({ ok: true, vueltos, quedan }, { headers: { "Cache-Control": "no-store" } });
}
