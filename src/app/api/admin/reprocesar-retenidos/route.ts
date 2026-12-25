import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { processMetaPayload, processWhatsAppPayload } from "@/lib/webhooks/process";
import { requireSession } from "@/lib/acceso/autorizacion";
import { mensajeVisible, respuestaErrorInterno } from "@/lib/error-publico";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";

export const dynamic = "force-dynamic";

/**
 * Reprocesamiento masivo de eventos en webhook_quarantine con firma inválida.
 * Autorizado solo para acceso administrativo.
 *
 * Este endpoint fue creado después de un cambio en META_APP_SECRET.
 * Lee todos los eventos sin procesar (reviewed_at is null) con reason='firma_invalida',
 * los reprocesa uno a uno con el nuevo secreto, y marca cada uno como reprocesado.
 *
 * POST: sin body, inicia el reprocesamiento.
 * Retorna: { ok, procesados, errores, resumen_completo }
 */
export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const freno = respuestaDiferidoFrenado("reprocesar mensajes reales");
  if (freno) return freno;

  const supabase = createAdminClient();

  try {
    // Leer todos los eventos sin procesar con firma inválida
    const { data: retenidos, error: errorLectura } = await supabase
      .from("webhook_quarantine")
      .select("id, source, payload, reason")
      .eq("reason", "firma_invalida")
      .is("reviewed_at", null)
      .order("received_at", { ascending: true });

    if (errorLectura) throw new Error(`No se pudieron leer retenidos: ${errorLectura.message}`);

    if (!retenidos || retenidos.length === 0) {
      return NextResponse.json({ ok: true, procesados: 0, errores: 0, mensaje: "No hay eventos para reprocesar" });
    }

    const procesados: string[] = [];
    const errores: { id: string; error: string }[] = [];

    // Reprocesar cada uno
    for (const item of retenidos) {
      try {
        const resumen =
          item.source === "whatsapp"
            ? await processWhatsAppPayload(item.payload)
            : await processMetaPayload(item.payload);

        // Marcar como reprocesado
        const { error: errorUpdate } = await supabase
          .from("webhook_quarantine")
          .update({
            reviewed_at: new Date().toISOString(),
            reviewed_action: "reprocesado",
            note: "Reprocesamiento masivo post-cambio de META_APP_SECRET",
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
      errores: errores.length,
      error_detalle: errores.length > 0 ? errores.slice(0, 5) : undefined,
      mensaje: `${procesados.length}/${retenidos.length} eventos reprocesados exitosamente.`,
    });
  } catch (err: any) {
    return respuestaErrorInterno(err, "admin/reprocesar-retenidos");
  }
}
