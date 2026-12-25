import { NextResponse } from "next/server";
import { AssignmentError, deactivateAssignment } from "@/lib/plantillas";
import { requireSession } from "@/lib/acceso/autorizacion";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";
import { rechazoDeOtroPerfil } from "@/lib/separacion-perfiles";
import { createAdminClient } from "@/lib/supabase/admin";
import { respuestaErrorInterno } from "@/lib/error-publico";

export const dynamic = "force-dynamic";

/** Desactiva una asignación (no se borra). Las campañas que la usaban quedan sin plantilla válida hasta elegir otra. */
export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const freno = respuestaDiferidoFrenado("cambiar la plantilla que sale");
  if (freno) return freno;
  const body = await request.json().catch(() => ({}));
  if (body?.accion !== "desactivar") return NextResponse.json({ error: "Acción desconocida" }, { status: 400 });
  const { data: asignacion, error: errorAsignacion } = await createAdminClient().from("template_assignments").select("rubro_id").eq("id", params.id).maybeSingle();
  if (errorAsignacion) return respuestaErrorInterno(errorAsignacion, "plantillas/asignaciones/[id] leer");
  const rechazo = rechazoDeOtroPerfil(request, { rubroId: asignacion?.rubro_id }, body);
  if (rechazo) return rechazo;
  try {
    await deactivateAssignment(params.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof AssignmentError) return NextResponse.json({ error: err.message }, { status: err.status });
    return NextResponse.json({ error: String((err as any)?.message ?? err) }, { status: 500 });
  }
}
