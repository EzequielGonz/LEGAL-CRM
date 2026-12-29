import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { estadoEmpresa, guardarConfigEmpresa } from "@/lib/oficina/empresa/servidor";
import { respuestaErrorInterno } from "@/lib/error-publico";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";

export const dynamic = "force-dynamic";

/**
 * La empresa de agentes de la Oficina (11/12).
 * GET: el estado para el tablero y la escena del edificio (pisos, agentes, cola, gasto, entregas y
 * Bitácora del Director). PATCH: el interruptor «Empresa encendida/apagada» y los topes
 * ({ encendida?: boolean, topes?: { geminiMensualUsd, claudeMensualUsd, topeTareaUsd, tareasPorTurno } }).
 */
export async function GET(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  return NextResponse.json(await estadoEmpresa(), { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const freno = respuestaDiferidoFrenado("cambiar la empresa autónoma");
  if (freno) return freno;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "No entendí el pedido." }, { status: 400 });
  try {
    const r = await guardarConfigEmpresa(body, `panel · sesión ${auth.session.sid.slice(0, 8)}`);
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
    return NextResponse.json(await estadoEmpresa(), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return respuestaErrorInterno(e, "oficina/empresa");
  }
}
