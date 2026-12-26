import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { rubroIdDe } from "@/lib/indicadores";
import { createAdminClient } from "@/lib/supabase/admin";
import { errorDeRevision } from "@/lib/captacion/lista-reglas";
import { respuestaErrorInterno } from "@/lib/error-publico";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * A6 (plan del 27/11) · «Revisar captados viejos». El dueño decide fila por
 * fila; nada se reclasifica solo y nada se borra (queda el historial).
 *
 * body:
 *  - { perfil, opportunityId, decision: "interesado" | "confirmado", nota? }
 *  - { perfil, revisionId, deshacer: true }
 *
 * La base comprueba que la persona y la revisión sean del perfil (rubros
 * separados) y hace cada cambio de una sola vez.
 */
export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const freno = respuestaDiferidoFrenado("revisar captados");
  if (freno) return freno;
  const body = await request.json().catch(() => ({}));
  const rubroId = rubroIdDe(typeof body?.perfil === "string" ? body.perfil : null);
  if (!rubroId) return NextResponse.json({ error: "Perfil no válido." }, { status: 400 });
  const s = createAdminClient() as any;
  try {
    if (body?.deshacer === true) {
      const revisionId = String(body?.revisionId ?? "");
      if (!UUID.test(revisionId)) return NextResponse.json({ error: "Falta la revisión." }, { status: 400 });
      const { error } = await s.rpc("captados_deshacer", { p_revision: revisionId, p_rubro: rubroId, p_actor: "operador" });
      if (error) {
        const e = errorDeRevision(error.message);
        return NextResponse.json({ error: e.texto }, { status: e.estado });
      }
      return NextResponse.json({ ok: true, deshecho: true });
    }
    const opportunityId = String(body?.opportunityId ?? "");
    const decision = body?.decision;
    if (!UUID.test(opportunityId)) return NextResponse.json({ error: "Falta la persona." }, { status: 400 });
    if (decision !== "interesado" && decision !== "confirmado") return NextResponse.json({ error: "Elegí «Pasar a Interesado» o «Confirmar captado»." }, { status: 400 });
    const nota = typeof body?.nota === "string" ? body.nota.trim().slice(0, 500) : null;
    const { data, error } = await s.rpc("captados_revisar", { p_opportunity: opportunityId, p_rubro: rubroId, p_decision: decision, p_nota: nota || null });
    if (error) {
      const e = errorDeRevision(error.message);
      return NextResponse.json({ error: e.texto }, { status: e.estado });
    }
    return NextResponse.json({ ok: true, revisionId: data ?? null, decision });
  } catch (err) {
    return respuestaErrorInterno(err, "captados/revision", 500);
  }
}
