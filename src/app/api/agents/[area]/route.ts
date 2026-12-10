import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireSession } from "@/lib/acceso/autorizacion";
import { respuestaErrorInterno } from "@/lib/error-publico";
import { esAreaArchivada } from "@/lib/juridico/linea-unica";

export async function POST(request: Request, props: { params: Promise<{ area: string }> }) {
  const params = await props.params;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  if (esAreaArchivada(params.area)) {
    // 06/12: Jurídico tiene un solo bot (Civil). El agente de Penal quedó archivado con su prompt guardado (0666).
    return NextResponse.json({ error: "El agente de Penal está archivado: Jurídico tiene un solo agente (Civil). Editá el de Civil." }, { status: 400 });
  }
  if (params.area !== "civil") {
    return NextResponse.json({ error: "Área inválida" }, { status: 400 });
  }

  const body = await request.json();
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
