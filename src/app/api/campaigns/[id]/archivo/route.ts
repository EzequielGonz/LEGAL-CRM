import { NextResponse } from "next/server";
import { setCampaignArchived } from "@/lib/archive";
import { requireSession } from "@/lib/acceso/autorizacion";

export const dynamic = "force-dynamic";

/** body: { accion: "archivar" | "recuperar", nota? }. Archivar pausa; recuperar no reanuda. */
export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => ({}));
  if (body?.accion !== "archivar" && body?.accion !== "recuperar") {
    return NextResponse.json({ error: "Acción inválida" }, { status: 400 });
  }
  try {
    const rechazo = await setCampaignArchived(request, body, params.id, body.accion === "archivar", typeof body?.nota === "string" ? body.nota.trim() || null : null);
    if (rechazo) return NextResponse.json({ error: rechazo.error }, { status: rechazo.status });
    return NextResponse.json({ ok: true });
  } catch (err: any) {
    return NextResponse.json({ error: String(err?.message ?? err) }, { status: 400 });
  }
}
