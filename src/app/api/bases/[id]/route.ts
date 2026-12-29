import { NextResponse } from "next/server";
import { setBaseArchived } from "@/lib/archive";
import { requireSession } from "@/lib/acceso/autorizacion";
import { mensajeVisible, respuestaErrorInterno } from "@/lib/error-publico";
import { rechazoDeOtroPerfil } from "@/lib/separacion-perfiles";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Las bases ya no se eliminan (pregunta 20): un DELETE la archiva. Se
 * conservan el archivo original, las filas, los contactos y sus vínculos;
 * desde Bases → "Ver archivadas" se consulta y se recupera.
 */
export async function DELETE(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const { data: base, error: errorBase } = await createAdminClient().from("imported_bases").select("area").eq("id", params.id).maybeSingle();
  if (errorBase) return respuestaErrorInterno(errorBase, "bases/[id] leer");
  const rechazo = rechazoDeOtroPerfil(request, { area: base?.area });
  if (rechazo) return rechazo;
  try {
    await setBaseArchived(params.id, true, "Archivada desde el panel");
    return NextResponse.json({ ok: true, archivada: true });
  } catch (err: any) {
    return NextResponse.json({ error: mensajeVisible(err, "bases/[id]") }, { status: 400 });
  }
}
