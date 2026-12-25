import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { processMetaPayload, processWhatsAppPayload } from "@/lib/webhooks/process";
import { requireSession } from "@/lib/acceso/autorizacion";
import { mensajeVisible, respuestaErrorInterno } from "@/lib/error-publico";
import { decidirReprocesar, frenoPorChatGuardado, notaReprocesoSinFirma } from "@/lib/webhooks/reprocesar";
import { comprobarChatGuardado } from "@/lib/webhooks/chats-retenidos";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";
import { rechazoDeOtroPerfil } from "@/lib/separacion-perfiles";
import { RUBRO_IDS } from "@/lib/rubros";

export const dynamic = "force-dynamic";

/**
 * Mensajes retenidos: una persona decide. "Reprocesar" lo pasa por el
 * circuito normal (se guarda el mensaje; la pausa general y las
 * detenciones siguen aplicando). "Descartar" lo deja marcado, sin borrarlo.
 *
 * 11/12 (auditoría B, C6): uno que llegó sin firma válida de Meta solo se
 * reprocesa con { confirmacion: "SIN FIRMA" } y queda constancia en el
 * registro de cambios; uno guardado recortado no se reprocesa.
 */
export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => ({}));
  const accion = body?.accion;
  const nota = typeof body?.nota === "string" ? body.nota.trim() : null;
  if (accion !== "reprocesar" && accion !== "descartar") {
    return NextResponse.json({ error: "Acción inválida" }, { status: 400 });
  }
  const supabase = createAdminClient();
  const { data: item, error: errorLectura } = await supabase
    .from("webhook_quarantine")
    .select("id, source, reason, payload, reviewed_at, rubro_id, account_id")
    .eq("id", params.id)
    .maybeSingle();
  if (errorLectura) return respuestaErrorInterno(errorLectura, "revision/retenidos/[id] leer");
  if (!item) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  // Un retenido sin rubro se ve solo en Jurídico (definiciones/retenidos.ts).
  const rechazo = rechazoDeOtroPerfil(request, { rubroId: item.rubro_id ?? RUBRO_IDS.juridico }, body);
  if (rechazo) return rechazo;
  if (item.reviewed_at) return NextResponse.json({ error: "Ya fue revisado" }, { status: 409 });

  let resumen: unknown = null;
  let sinFirma = false;
  if (accion === "reprocesar") {
    const frenoEntorno = respuestaDiferidoFrenado("reprocesar un mensaje real");
    if (frenoEntorno) return frenoEntorno;
    const decision = decidirReprocesar({ reason: (item as any).reason, payload: item.payload, confirmacion: body?.confirmacion });
    if (!decision.ok) return NextResponse.json({ error: decision.error }, { status: decision.status });
    // La misma guardia que la pantalla: si el mensaje ya está en un chat, se abre el chat. No se reprocesa.
    const freno = frenoPorChatGuardado(await comprobarChatGuardado(supabase, item as any));
    if (freno) return NextResponse.json({ error: freno.error }, { status: freno.status });
    sinFirma = decision.sinFirma;
    if (sinFirma) {
      // Constancia antes de procesar: aunque después falle, queda quién lo confirmó y cuándo.
      const { error: errorConstancia } = await supabase.from("ops_change_log").insert({
        actor: "panel",
        action: "retenido_reprocesado_sin_firma",
        target: `webhook_quarantine:${item.id}`,
        before: { reason: (item as any).reason, source: item.source },
        after: { confirmado: true },
        note: nota,
      });
      if (errorConstancia) return respuestaErrorInterno(errorConstancia, "revision/retenidos/[id] constancia");
    }
    try {
      resumen =
        item.source === "whatsapp" ? await processWhatsAppPayload(item.payload) : await processMetaPayload(item.payload);
    } catch (err: any) {
      return NextResponse.json({ error: `No se pudo reprocesar: ${mensajeVisible(err, "revision/retenidos/[id] reprocesar")}` }, { status: 500 });
    }
  }

  const { error } = await supabase
    .from("webhook_quarantine")
    .update({
      reviewed_at: new Date().toISOString(),
      reviewed_action: accion === "reprocesar" ? "reprocesado" : "descartado",
      note: sinFirma ? notaReprocesoSinFirma(nota) : nota,
    })
    .eq("id", item.id);
  if (error) return respuestaErrorInterno(error, "revision/retenidos/[id]");
  return NextResponse.json({ ok: true, resumen });
}
