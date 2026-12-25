import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { processMetaPayload, processWhatsAppPayload } from "@/lib/webhooks/process";
import { requireSession } from "@/lib/acceso/autorizacion";
import { confirmPin } from "@/lib/acceso/confirmar-pin";
import { filtroRetenidosDelPerfil } from "@/lib/definiciones/retenidos";
import { perfilActivoApi } from "@/lib/perfil-activo";
import { CONFIRMAR_SIN_FIRMA, decidirReprocesar, notaReprocesoSinFirma } from "@/lib/webhooks/reprocesar";
import { mensajeVisible, respuestaErrorInterno } from "@/lib/error-publico";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";

export const dynamic = "force-dynamic";

/**
 * Reprocesamiento masivo de eventos en webhook_quarantine con firma inválida.
 * Este endpoint fue creado después de un cambio en META_APP_SECRET. Lee los eventos sin procesar
 * (reviewed_at is null) con reason='firma_invalida' de un perfil, los reprocesa y marca cada uno.
 *
 * 25/12: pide lo mismo que hacerlo de a uno en Revisión, más el PIN por ser en lote. Los que se guardaron
 * recortados se saltean y quedan sin revisar. De cada uno queda constancia antes de procesarlo.
 *
 * POST { perfil, confirmacion: "SIN FIRMA", pin } → { ok, procesados, salteados, errores }
 */
export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const freno = respuestaDiferidoFrenado("reprocesar mensajes reales");
  if (freno) return freno;
  const body = await request.json().catch(() => ({}));
  const perfil = await perfilActivoApi(body?.perfil);
  if (!perfil) return NextResponse.json({ error: "Falta indicar el perfil." }, { status: 400 });
  const confirmado = decidirReprocesar({ reason: "firma_invalida", payload: null, confirmacion: body?.confirmacion });
  if (!confirmado.ok) return NextResponse.json({ error: confirmado.error }, { status: confirmado.status });
  const pin = await confirmPin(request, body?.pin, "reprocesar_retenidos" as any, { perfil });
  if (!pin.ok) return NextResponse.json({ error: pin.error }, { status: pin.status });

  const supabase = createAdminClient();

  try {
    // Los eventos sin procesar con firma inválida, solo de este perfil
    const f = filtroRetenidosDelPerfil(perfil);
    const pendientes = supabase
      .from("webhook_quarantine")
      .select("id, source, payload, reason")
      .eq("reason", "firma_invalida")
      .is("reviewed_at", null);
    const { data: retenidos, error: errorLectura } = await (f.tipo === "eq" ? (pendientes as any).eq("rubro_id", f.valor) : pendientes.or(f.valor)).order("received_at", { ascending: true });

    if (errorLectura) throw new Error(`No se pudieron leer retenidos: ${errorLectura.message}`);

    if (!retenidos || retenidos.length === 0) {
      return NextResponse.json({ ok: true, procesados: 0, salteados: 0, errores: 0, mensaje: "No hay eventos para reprocesar" });
    }

    const procesados: string[] = [];
    const salteados: string[] = [];
    const errores: { id: string; error: string }[] = [];

    // Reprocesar cada uno
    for (const item of retenidos) {
      if (!decidirReprocesar({ reason: item.reason, payload: item.payload, confirmacion: CONFIRMAR_SIN_FIRMA }).ok) {
        salteados.push(item.id);
        continue;
      }
      try {
        const { error: errorConstancia } = await supabase.from("ops_change_log").insert({
          actor: "panel",
          action: "retenido_reprocesado_sin_firma",
          target: `webhook_quarantine:${item.id}`,
          before: { reason: item.reason, source: item.source },
          after: { confirmado: true, en_lote: true },
          note: null,
        });
        if (errorConstancia) throw errorConstancia;
        await (item.source === "whatsapp" ? processWhatsAppPayload(item.payload) : processMetaPayload(item.payload));

        // Marcar como reprocesado
        const { error: errorUpdate } = await supabase
          .from("webhook_quarantine")
          .update({
            reviewed_at: new Date().toISOString(),
            reviewed_action: "reprocesado",
            note: notaReprocesoSinFirma("Reprocesamiento en lote después de cambiar el secreto de Meta."),
          })
          .eq("id", item.id);

        if (errorUpdate) {
          errores.push({ id: item.id, error: errorUpdate.message });
        } else {
          procesados.push(item.id);
        }
      } catch (err: any) {
        errores.push({
          id: item.id,
          error: mensajeVisible(err, "admin/reprocesar-retenidos")
        });
      }
    }

    return NextResponse.json({
      ok: true,
      procesados: procesados.length,
      salteados: salteados.length,
      errores: errores.length,
      error_detalle: errores.length > 0 ? errores.slice(0, 5) : undefined,
      mensaje: `${procesados.length}/${retenidos.length} eventos reprocesados.${salteados.length ? ` ${salteados.length} se guardaron recortados y no se pueden reprocesar: siguen en Revisión.` : ""}`,
    });
  } catch (err: any) {
    return respuestaErrorInterno(err, "admin/reprocesar-retenidos");
  }
}
