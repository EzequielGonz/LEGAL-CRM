import { NextResponse } from "next/server";
import { CampaignNotReadyError, launchCampaign } from "@/lib/campaigns";
import { AutomationPausedError } from "@/lib/automation-pause";
import { requireSession } from "@/lib/acceso/autorizacion";
import { respuestaErrorInterno } from "@/lib/error-publico";
import { conOlvido } from "@/lib/cifras/servidor";
import { createAdminClient } from "@/lib/supabase/admin";
import { esUuid } from "@/lib/rutas/comprobar";
import { controlPerfilCampana, perfilDelPedido } from "@/lib/campanas/perfil-campana";
import { controlarHuella } from "@/lib/campanas/previa-servidor";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";

// 22/11: al lanzar o reanudar una campaña de Jurídico se reordena la cola por gravedad (con presupuesto de 20 s).
export const maxDuration = 60;

async function postSinOlvido(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const freno = respuestaDiferidoFrenado("lanzar la campaña");
  if (freno) return freno;
  if (!esUuid(params.id)) return NextResponse.json({ error: "Campaña no válida." }, { status: 400 });
  // 11/12 (Dirección): solo se lanza una campaña del perfil desde el que se pide.
  const cuerpo = await request.json().catch(() => ({}));
  const perfil = perfilDelPedido({ cuerpo, url: request.url, referer: request.headers.get("referer") });
  const { data: campana, error: errCampana } = await createAdminClient().from("campaigns").select("id, area").eq("id", params.id).maybeSingle();
  if (errCampana) return respuestaErrorInterno(errCampana, "campaigns/[id]/launch", 500);
  if (!campana) return NextResponse.json({ error: "Esa campaña no existe." }, { status: 404 });
  const fueraDePerfil = controlPerfilCampana((campana as { area?: string | null }).area, perfil);
  if (fueraDePerfil) return NextResponse.json({ error: fueraDePerfil.error }, { status: fueraDePerfil.status });
  // 25/12 (CAMP-10): si la lista cambió desde que se miró, no se lanza.
  const control = await controlarHuella(params.id, (cuerpo as { huella?: unknown } | null)?.huella);
  if (!control.ok) return NextResponse.json({ error: control.error, lista_cambio: control.lista_cambio }, { status: control.status });
  try {
    const result = await launchCampaign(params.id);
    return NextResponse.json({ ok: true, ...result });
  } catch (err: any) {
    if (err instanceof CampaignNotReadyError) {
      return NextResponse.json({ error: err.message, faltantes: err.missing }, { status: 409 });
    }
    if (err instanceof AutomationPausedError) {
      return NextResponse.json({ error: err.message, pausa_general: true }, { status: 409 });
    }
    return respuestaErrorInterno(err, "campaigns/[id]/launch", 500);
  }
}

/** 10/12: lanzar o reanudar vacía la memoria de Perfiles, así la tarjeta muestra el estado nuevo. */
export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  return conOlvido(postSinOlvido)(request, props);
}
