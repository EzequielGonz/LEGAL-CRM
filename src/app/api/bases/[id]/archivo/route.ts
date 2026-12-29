import { NextResponse } from "next/server";
import { setBaseArchived } from "@/lib/archive";
import { requireSession } from "@/lib/acceso/autorizacion";
import { mensajeVisible, respuestaErrorInterno } from "@/lib/error-publico";
import { rechazoDeOtroPerfil } from "@/lib/separacion-perfiles";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/** body: { accion: "archivar" | "recuperar", nota? } */
export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => ({}));
  if (body?.accion !== "archivar" && body?.accion !== "recuperar") {
    return NextResponse.json({ error: "Acción inválida" }, { status: 400 });
  }
  const { data: base, error: errorBase } = await createAdminClient().from("imported_bases").select("area").eq("id", params.id).maybeSingle();
  if (errorBase) return respuestaErrorInterno(errorBase, "bases/[id]/archivo leer");
  const rechazo = rechazoDeOtroPerfil(request, { area: base?.area }, body);
  if (rechazo) return rechazo;
  try {
    await setBaseArchived(params.id, body.accion === "archivar", typeof body?.nota === "string" ? body.nota.trim() || null : null);
    return NextResponse.json({ ok: true });
  } catch (err: any) {
    return NextResponse.json({ error: mensajeVisible(err, "bases/[id]/archivo") }, { status: 400 });
  }
}
