import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { decidirAnotacion, NoEsDeEsteNegocio } from "@/lib/jarvis/historial-servidor";
import { esSlugPerfil } from "@/lib/marca";

export const dynamic = "force-dynamic";

/**
 * «Anotar» o «Descartar» lo que propuso Jarvis (plano 02 §3.10). Nada se anota sin este botón.
 * body: { perfil?, turnoId, accionId, decision: "confirmar" | "descartar" }. El texto sale de lo guardado.
 */
export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => ({}));
  const perfil = body?.perfil || null;
  if (perfil !== null && !esSlugPerfil(perfil)) return NextResponse.json({ error: "Perfil no válido." }, { status: 400 });
  if (typeof body?.accionId !== "string" || !/^[a-z0-9-]{4,60}$/i.test(body.accionId)) return NextResponse.json({ error: "Acción no válida." }, { status: 400 });
  const decision = body?.decision === "descartar" ? "descartada" : body?.decision === "confirmar" ? "hecha" : null;
  if (!decision) return NextResponse.json({ error: "Falta confirmar o descartar." }, { status: 400 });
  try {
    const r = await decidirAnotacion({ alcance: perfil ? { tipo: "perfil", perfil } : { tipo: "todos" }, turnoId: body.turnoId, accionId: body.accionId, decision });
    if (!r) return NextResponse.json({ error: "Falta activar el historial de Jarvis.", code: "sin_base" }, { status: 409 });
    return NextResponse.json(r.cuerpo, { status: r.status });
  } catch (err) {
    if (err instanceof NoEsDeEsteNegocio) return NextResponse.json({ error: err.message }, { status: 404 });
    console.error("[jarvis/anotacion]", err);
    return NextResponse.json({ error: "No se pudo guardar la decisión." }, { status: 500 });
  }
}
