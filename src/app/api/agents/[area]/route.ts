import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireSession } from "@/lib/acceso/autorizacion";
import { respuestaErrorInterno } from "@/lib/error-publico";
import { AREA_TO_RUBRO_ID } from "@/lib/rubros";
import type { Area } from "@/lib/supabase/database.types";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";
import { rechazoDeOtroPerfil } from "@/lib/separacion-perfiles";

export async function POST(request: Request, props: { params: Promise<{ area: string }> }) {
  const params = await props.params;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const freno = respuestaDiferidoFrenado("cambiar el agente del bot");
  if (freno) return freno;
  // 10/12 (orden 18): Penal no se archiva; su agente se sigue viendo y editando (hoy no tiene línea de Meta).
  // 25/12: las cinco áreas; antes Coberturas, Autos 0 km y Marketing se rechazaban y no se podía guardar nada.
  if (!Object.hasOwn(AREA_TO_RUBRO_ID, params.area)) {
    return NextResponse.json({ error: "Área inválida" }, { status: 400 });
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "El pedido no trae un JSON válido." }, { status: 400 });
  const rechazo = rechazoDeOtroPerfil(request, { area: params.area }, body);
  if (rechazo) return rechazo;
  const supabase = createAdminClient();

  const { data, error } = await supabase
    .from("ai_agents")
    .update({
      system_prompt: body.system_prompt,
      qualification_criteria: body.qualification_criteria,
      required_fields: body.required_fields,
      active: body.active,
      updated_at: new Date().toISOString(),
    })
    .eq("area", params.area as Area)
    .select("id");

  if (error) return respuestaErrorInterno(error, "agents/[area]");
  if (!data?.length) return NextResponse.json({ error: "Este perfil no tiene un agente para configurar. No se guardó nada." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
