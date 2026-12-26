import { NextResponse } from "next/server";
import { AssignmentError, marcarPreferida } from "@/lib/plantillas";
import { requireSession } from "@/lib/acceso/autorizacion";
import { perfilActivoApi } from "@/lib/perfil-activo";
import { rubroIdDe } from "@/lib/indicadores";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";

export const dynamic = "force-dynamic";

/**
 * «Plantillas por uso» (05/12): elige a mano la plantilla que sale para un uso en una línea
 * (o quita la elección con template_id null). El servidor comprueba que la línea sea del perfil
 * pedido: nada de un rubro se toca desde otro.
 */
export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const freno = respuestaDiferidoFrenado("cambiar la plantilla que sale");
  if (freno) return freno;
  const body = await request.json().catch(() => ({}));
  const perfil = await perfilActivoApi(body?.perfil);
  const rubroId = perfil ? rubroIdDe(perfil) : null;
  if (!rubroId) return NextResponse.json({ error: "Falta indicar el perfil." }, { status: 400 });
  const templateId = body?.template_id === null ? null : String(body?.template_id ?? "");
  if (templateId === "") return NextResponse.json({ error: "Falta la plantilla." }, { status: 400 });
  try {
    const r = await marcarPreferida({
      rubroId,
      lineId: String(body?.line_id ?? ""),
      purpose: String(body?.purpose ?? ""),
      templateId,
      sources: Array.isArray(body?.variable_sources) ? body.variable_sources : undefined,
    });
    return NextResponse.json({ ok: true, ...r });
  } catch (err) {
    if (err instanceof AssignmentError) return NextResponse.json({ error: err.message }, { status: err.status });
    return NextResponse.json({ error: "No se pudo guardar la elección." }, { status: 500 });
  }
}
