import { NextResponse } from "next/server";
import { AssignmentError, createAssignment } from "@/lib/plantillas";
import { requireSession } from "@/lib/acceso/autorizacion";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";
import { rechazoDeOtroPerfil } from "@/lib/separacion-perfiles";
import { createAdminClient } from "@/lib/supabase/admin";
import { respuestaErrorInterno } from "@/lib/error-publico";

export const dynamic = "force-dynamic";

/**
 * Asigna una plantilla del catálogo a una línea para un propósito, con la
 * fuente de cada variable. Solo plantillas aprobadas según Meta, de la
 * cuenta de esa línea y compatibles con el envío.
 */
export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const freno = respuestaDiferidoFrenado("cambiar la plantilla que sale");
  if (freno) return freno;
  const body = await request.json().catch(() => ({}));
  // 25/12: cada rubro separado.
  const { data: linea, error: errorLinea } = await createAdminClient().from("profile_lines").select("rubro_id, area").eq("id", String(body?.line_id ?? "")).maybeSingle();
  if (errorLinea) return respuestaErrorInterno(errorLinea, "plantillas/asignaciones leer la línea");
  const rechazo = rechazoDeOtroPerfil(request, { rubroId: linea?.rubro_id, area: linea?.area }, body);
  if (rechazo) return rechazo;
  try {
    const result = await createAssignment({
      lineId: String(body?.line_id ?? ""),
      templateId: String(body?.template_id ?? ""),
      purpose: String(body?.purpose ?? ""),
      sources: body?.variable_sources,
      note: typeof body?.note === "string" ? body.note.slice(0, 300) : null,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    if (err instanceof AssignmentError) return NextResponse.json({ error: err.message }, { status: err.status });
    return NextResponse.json({ error: String((err as any)?.message ?? err) }, { status: 500 });
  }
}
