import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireSession } from "@/lib/acceso/autorizacion";
import { respuestaErrorInterno } from "@/lib/error-publico";

export async function POST(request: Request, props: { params: Promise<{ area: string }> }) {
  const params = await props.params;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  // 10/12 (orden 18): Penal no se archiva; su agente se sigue viendo y editando (hoy no tiene línea de Meta).
  if (params.area !== "civil" && params.area !== "penal") {
    return NextResponse.json({ error: "Área inválida" }, { status: 400 });
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "El pedido no trae un JSON válido." }, { status: 400 });
  const supabase = createAdminClient();

  const { error } = await supabase
    .from("ai_agents")
    .update({
      system_prompt: body.system_prompt,
      qualification_criteria: body.qualification_criteria,
      required_fields: body.required_fields,
      active: body.active,
      updated_at: new Date().toISOString(),
    })
    .eq("area", params.area);

  if (error) return respuestaErrorInterno(error, "agents/[area]");
  return NextResponse.json({ ok: true });
}
