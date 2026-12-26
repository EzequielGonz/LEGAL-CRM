import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { AccionNoDisponible, confirmarAccion, descartarAccion } from "@/lib/asistente/acciones";
import { confirmPin } from "@/lib/acceso/confirmar-pin";
import { createAdminClient } from "@/lib/supabase/admin";
import { faltaParaConfirmar, nivelDeAccion } from "@/lib/asistente/permisos";
import { nivelDePropuestaPanel } from "@/lib/asistente/panel-operaciones";
import { anotarAlTerminar } from "@/lib/cerebro/nucleo/bitacora-servidor";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";
import { eligioLosCuatro, noSeComprobo, rechazoDePropuesta } from "@/lib/asistente/separacion";
import { rechazoDeOtroPerfil } from "@/lib/separacion-perfiles";

export const dynamic = "force-dynamic";
// 26/12: un paso puede ser cargar una planilla entera (api/bases). Va con `VENCE_PASO_MS`.
export const maxDuration = 300;

const UUID = /^[0-9a-f-]{36}$/i;

/**
 * Confirmar una propuesta del asistente (se ejecuta una sola vez).
 * Según el nivel (ver permisos.ts): «contacto» exige { confirmar_envio: true }
 * y «pin» exige { pin }. El nivel sale de la propuesta guardada, nunca del pedido.
 */
export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const freno = respuestaDiferidoFrenado("confirmar la propuesta");
  if (freno) return freno;
  if (!UUID.test(params.id)) return NextResponse.json({ error: "Propuesta no válida." }, { status: 400 });
  const body = await request.json().catch(() => ({}));
  const { data: guardada, error } = await createAdminClient().from("asistente_acciones" as any).select("tipo, payload, estado, rubro_id").eq("id", params.id).maybeSingle();
  if (error) return noSeComprobo("confirmar", error.message);
  const g: any = guardada;
  if (!g) return NextResponse.json({ error: "Esta propuesta ya se confirmó, se descartó o no existe." }, { status: 409 });
  // Cada rubro separado: antes de pedir el PIN y de ejecutar.
  const ajeno = eligioLosCuatro(request, body) ? null : rechazoDeOtroPerfil(request, { rubroId: g.rubro_id }, body);
  if (ajeno) return ajeno;
  // Una propuesta ya en marcha (tandas de publicaciones, pasos de un plan) no vuelve a pedir PIN.
  // Reintentar un plan de campañas que falló vuelve a pedir la confirmación que corresponda.
  if (g.estado === "propuesta" || (g.tipo === "plan_campanas" && g.estado === "error")) {
    // Operación del panel: el nivel se recalcula con el catálogo del servidor.
    const nivel = g.tipo === "operacion_panel" ? nivelDePropuestaPanel(g.payload) : nivelDeAccion(g.tipo, g.payload ?? {});
    const falta = faltaParaConfirmar(nivel, body);
    if (falta) return NextResponse.json({ error: falta.mensaje, requiere: falta.codigo }, { status: 428 });
    if (nivel === "pin") {
      const pin = await confirmPin(request, body?.pin, "asignacion_agente", { origen: "asistente", tipo: g.tipo, propuesta: params.id, ...(g.tipo === "operacion_panel" ? { operacion: String(g.payload?.clave ?? "") } : {}) });
      if (!pin.ok) return NextResponse.json({ error: pin.error, requiere: "pin" }, { status: pin.status });
    }
  }
  try {
    // La operación del panel se ejecuta llamando a la ruta de la pantalla con esta misma sesión.
    const http = { origen: new URL(request.url).origin, cookie: request.headers.get("cookie"), pin: typeof body?.pin === "string" ? body.pin.trim() : undefined };
    const r = await confirmarAccion(params.id, http);
    // Orden 22: la decisión del dueño queda en la bitácora común del Cerebro (solo el tipo, sin datos).
    anotarAlTerminar({ pieza: "panel", rol: "dueño", rubro: g.rubro_id ?? null, queHizo: `El dueño confirmó una propuesta (${g.tipo}).`, referencia: `propuesta ${params.id}` });
    return NextResponse.json(r);
  } catch (err) {
    if (err instanceof AccionNoDisponible) return NextResponse.json({ error: err.message }, { status: 409 });
    console.error("[asistente/confirmar]", err);
    return NextResponse.json({ error: "No se pudo ejecutar la propuesta." }, { status: 500 });
  }
}

/** Descartar una propuesta (no se ejecuta). */
export async function DELETE(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  if (!UUID.test(params.id)) return NextResponse.json({ error: "Propuesta no válida." }, { status: 400 });
  const ajeno = eligioLosCuatro(request) ? null : await rechazoDePropuesta(request, params.id);
  if (ajeno) return ajeno;
  const ok = await descartarAccion(params.id);
  if (ok) anotarAlTerminar({ pieza: "panel", rol: "dueño", queHizo: "El dueño descartó una propuesta.", referencia: `propuesta ${params.id}` });
  return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Esta propuesta ya no se puede descartar." }, { status: 409 });
}
