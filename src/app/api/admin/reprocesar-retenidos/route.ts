import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { processMetaPayload, processWhatsAppPayload, rubroDeLaCuenta } from "@/lib/webhooks/process";
import { decidirPorPersona, type TurnoPendiente } from "@/lib/webhooks/lote-retenidos";
import { requireSession } from "@/lib/acceso/autorizacion";
import { confirmPin } from "@/lib/acceso/confirmar-pin";
import { retenidoEsDelPerfil } from "@/lib/definiciones/retenidos";
import { RUBRO_IDS } from "@/lib/rubros";
import { perfilActivoApi } from "@/lib/perfil-activo";
import { CONFIRMAR_SIN_FIRMA, decidirReprocesar, notaReprocesoSinFirma } from "@/lib/webhooks/reprocesar";
import { mensajeVisible, respuestaErrorInterno } from "@/lib/error-publico";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Hasta acá se guardan mensajes; lo que falta se pide de nuevo. */
const TOPE_GUARDAR_MS = 100_000;
/** Hasta acá se empieza una respuesta nueva; las demás personas quedan para alguien del equipo. */
const TOPE_CONTESTAR_MS = 170_000;

/**
 * Reprocesamiento masivo de eventos en webhook_quarantine con firma inválida.
 * Este endpoint fue creado después de un cambio en META_APP_SECRET. Lee los eventos sin procesar
 * (reviewed_at is null) con reason='firma_invalida' de un perfil, los reprocesa y marca cada uno.
 *
 * 25/12: pide lo mismo que hacerlo de a uno en Revisión, más el PIN por ser en lote. Los que se guardaron
 * recortados se saltean y quedan sin revisar. De cada uno queda constancia antes de procesarlo.
 *
 * Primero se guardan todos en su chat y después se decide una vez por persona (`lote-retenidos.ts`). Cada perfil
 * reprocesa solo lo suyo: a los que se guardaron sin rubro se les busca por la línea que los recibió.
 *
 * POST { perfil, confirmacion: "SIN FIRMA", pin } → { ok, procesados, salteados, errores, … }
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
  const inicio = Date.now();

  try {
    // Los eventos sin procesar con firma inválida, solo de este perfil
    const { data: leidos, error: errorLectura } = await supabase
      .from("webhook_quarantine")
      .select("id, source, payload, reason, received_at, account_id, rubro_id")
      .eq("reason", "firma_invalida")
      .is("reviewed_at", null)
      .or(`rubro_id.eq.${RUBRO_IDS[perfil]},rubro_id.is.null`)
      .order("received_at", { ascending: true });

    if (errorLectura) throw new Error(`No se pudieron leer retenidos: ${errorLectura.message}`);
    const rubroDeCuenta = new Map<string, string | null>();
    const retenidos: NonNullable<typeof leidos> = [];
    for (const item of leidos ?? []) {
      let rubro = item.rubro_id;
      if (!rubro && item.account_id) {
        if (!rubroDeCuenta.has(item.account_id)) rubroDeCuenta.set(item.account_id, await rubroDeLaCuenta(item.account_id));
        rubro = rubroDeCuenta.get(item.account_id) ?? null;
      }
      if (retenidoEsDelPerfil(rubro, perfil)) retenidos.push(item);
    }

    if (retenidos.length === 0) {
      return NextResponse.json({ ok: true, procesados: 0, salteados: 0, errores: 0, mensaje: "No hay eventos para reprocesar" });
    }

    const procesados: string[] = [];
    const salteados: string[] = [];
    const errores: { id: string; error: string }[] = [];
    let otraVezRetenidos = 0;
    let faltan = 0;
    const turnos: TurnoPendiente[] = [];

    // Guardar cada uno
    for (const [i, item] of retenidos.entries()) {
      if (Date.now() - inicio > TOPE_GUARDAR_MS) {
        faltan = retenidos.length - i;
        break;
      }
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
        const lote = { recibidoAt: item.received_at, decidirDespues: (t: TurnoPendiente) => void turnos.push(t) };
        const resumen = await (item.source === "whatsapp" ? processWhatsAppPayload(item.payload, { lote }) : processMetaPayload(item.payload, { lote }));

        // Marcar como reprocesado
        const { error: errorUpdate } = await supabase
          .from("webhook_quarantine")
          .update({
            reviewed_at: new Date().toISOString(),
            reviewed_action: "reprocesado",
            note: notaReprocesoSinFirma(`Reprocesamiento en lote después de cambiar el secreto de Meta.${resumen.retenidos ? " Volvió a quedar retenido, con otro motivo." : ""}`),
          })
          .eq("id", item.id);

        if (errorUpdate) {
          errores.push({ id: item.id, error: errorUpdate.message });
        } else if (resumen.retenidos) {
          otraVezRetenidos++;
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

    const personas = await decidirPorPersona(turnos, {
      hastaMs: inicio + TOPE_CONTESTAR_MS,
      // Entre lo que no se guardó puede haber una baja: hasta tenerlo todo, no se contesta solo.
      sinContestar: faltan || errores.length || otraVezRetenidos ? "El mensaje estaba retenido y todavía falta reprocesar otros." : null,
    });

    return NextResponse.json({
      ok: true,
      personas,
      otra_vez_retenidos: otraVezRetenidos,
      faltan,
      procesados: procesados.length,
      salteados: salteados.length,
      errores: errores.length,
      error_detalle: errores.length > 0 ? errores.slice(0, 5) : undefined,
      mensaje: `${procesados.length}/${retenidos.length} eventos reprocesados.${salteados.length ? ` ${salteados.length} se guardaron recortados y no se pueden reprocesar: siguen en Revisión.` : ""}${otraVezRetenidos ? ` ${otraVezRetenidos} volvieron a quedar retenidos.` : ""}${personas.aUnaPersona ? ` ${personas.aUnaPersona} quedaron para que les conteste una persona.` : ""}${faltan ? ` Faltan ${faltan}: volvé a pedirlo.` : ""}`,
    });
  } catch (err: any) {
    return respuestaErrorInterno(err, "admin/reprocesar-retenidos");
  }
}
