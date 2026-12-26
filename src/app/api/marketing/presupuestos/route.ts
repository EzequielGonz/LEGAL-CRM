import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { confirmPin } from "@/lib/acceso/confirmar-pin";
import { createAdminClient } from "@/lib/supabase/admin";
import { TEXTO_FORMATO_META, admitidoPorMeta, urlSubidaSaliente } from "@/lib/adjuntos/salientes";
import { aprobarPresupuesto, cargarYEnviarPresupuesto, crearPresupuestoManual, PresupuestoError, reprogramarPresupuesto, urlSubidaPresupuesto } from "@/lib/marketing/presupuestos";
import { mensajeVisible } from "@/lib/error-publico";
import { exigir } from "@/lib/base/resultado";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";
import { rechazoDeOtroPerfil } from "@/lib/separacion-perfiles";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Pide presupuesto (Marketing).
 * POST { accion: "subida", budgetId, nombre } → enlace firmado para subir el archivo.
 * POST { accion: "enviar", budgetId, path, nombre, mime, monto?, moneda?, alcance?, plazo?, notas?, pin }
 *   → guarda y envía (ventana abierta) o avisa con la plantilla. Con PIN: sale un mensaje.
 * POST { accion: "resultado", budgetId, estado: aprobado|rechazado|sin_respuesta|anulado, detalle? } → registro manual.
 * POST { accion: "nuevo", conversationId, detalle } → presupuesto cargado por el equipo (sin pedido del agente).
 * POST { accion: "programacion", budgetId, cuando: "AAAA-MM-DDTHH:mm" | "ahora", pin } → reprograma o envía ya.
 * `programadoPara` («AAAA-MM-DDTHH:mm», hora de Buenos Aires) en «enviar» deja el envío programado.
 */
export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const rechazo = rechazoDeOtroPerfil(request, { perfil: "marketing" });
  if (rechazo) return rechazo;
  const body = (await request.json().catch(() => ({}))) as Record<string, any>;
  if (body?.accion === "nuevo") {
    const conversationId = typeof body?.conversationId === "string" ? body.conversationId : "";
    if (!/^[0-9a-f-]{36}$/i.test(conversationId)) return NextResponse.json({ error: "Elegí una conversación." }, { status: 400 });
    try {
      const r = await crearPresupuestoManual({ conversationId, detalle: String(body?.detalle ?? "").slice(0, 2000) });
      return NextResponse.json({ ...r, detalle: r.nuevo ? "Presupuesto creado: cargá el archivo y elegí cuándo enviarlo." : "Ese contacto ya tiene un presupuesto abierto: está en la lista." });
    } catch (err: any) {
      return NextResponse.json({ error: mensajeVisible(err, "marketing/presupuestos") }, { status: err instanceof PresupuestoError ? err.status : 500 });
    }
  }
  const budgetId = typeof body?.budgetId === "string" ? body.budgetId : "";
  if (!/^[0-9a-f-]{36}$/i.test(budgetId)) return NextResponse.json({ error: "Presupuesto inválido." }, { status: 400 });
  try {
    if (body.accion === "subida") {
      return NextResponse.json(await urlSubidaPresupuesto(budgetId, String(body?.nombre ?? "presupuesto.pdf")));
    }
    if (body.accion === "subida_extra") {
      // El presupuesto sale siempre por la línea oficial.
      if (!admitidoPorMeta(String(body?.nombre ?? ""))) return NextResponse.json({ error: TEXTO_FORMATO_META }, { status: 400 });
      return NextResponse.json(await urlSubidaSaliente(`presupuesto-${budgetId}`, String(body?.nombre ?? "")));
    }
    if (body.accion === "enviar" || body.accion === "programacion") {
      const freno = respuestaDiferidoFrenado("enviar o programar el presupuesto");
      if (freno) return freno;
    }
    if (body.accion === "enviar") {
      const pin = await confirmPin(request, body?.pin, "presupuesto" as any, { budgetId });
      if (!pin.ok) return NextResponse.json({ error: pin.error }, { status: pin.status });
      const monto = typeof body?.monto === "number" && body.monto >= 0 ? body.monto : null;
      const moneda = body?.moneda === "ARS" || body?.moneda === "USD" ? body.moneda : null;
      const r = await cargarYEnviarPresupuesto({
        budgetId,
        archivoPath: String(body?.path ?? ""),
        archivoNombre: String(body?.nombre ?? "presupuesto.pdf"),
        archivoMime: typeof body?.mime === "string" ? body.mime : null,
        monto,
        moneda,
        alcance: typeof body?.alcance === "string" ? body.alcance : null,
        plazo: typeof body?.plazo === "string" ? body.plazo : null,
        notas: typeof body?.notas === "string" ? body.notas : null,
        programadoPara: typeof body?.programadoPara === "string" && body.programadoPara ? body.programadoPara : null,
        adjuntos: Array.isArray(body?.adjuntos) ? body.adjuntos : [],
      });
      return NextResponse.json(r);
    }
    if (body.accion === "programacion") {
      const pin = await confirmPin(request, body?.pin, "presupuesto" as any, { budgetId });
      if (!pin.ok) return NextResponse.json({ error: pin.error }, { status: pin.status });
      return NextResponse.json(await reprogramarPresupuesto(budgetId, String(body?.cuando ?? "")));
    }
    if (body.accion === "resultado") {
      const estado = String(body?.estado ?? "");
      if (!["aprobado", "rechazado", "sin_respuesta", "anulado"].includes(estado)) return NextResponse.json({ error: "Estado inválido." }, { status: 400 });
      const s = createAdminClient();
      // 19/12 (tanda T5): si la base falla, lanza y responde 500 en lugar de un «ok» sin guardar.
      const b = exigir(
        await s.from("marketing_budgets").update({ estado, respuesta_at: new Date().toISOString(), resultado_detalle: typeof body?.detalle === "string" ? body.detalle.slice(0, 1000) : null, updated_at: new Date().toISOString() }).eq("id", budgetId).select("contact_id").maybeSingle(),
        "registrar el resultado del presupuesto"
      );
      if (b && estado === "aprobado") await aprobarPresupuesto({ contactId: (b as any).contact_id, budgetId, evidencia: "Aprobado (registrado a mano en el panel)" });
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: "Acción desconocida." }, { status: 400 });
  } catch (err: any) {
    const status = err instanceof PresupuestoError ? err.status : 500;
    return NextResponse.json({ error: mensajeVisible(err, "marketing/presupuestos") }, { status });
  }
}
