import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireSession } from "@/lib/acceso/autorizacion";
import { respuestaErrorInterno } from "@/lib/error-publico";
import { anotar } from "@/lib/base/resultado";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";
import { rechazoDeOtroPerfil } from "@/lib/separacion-perfiles";

export const dynamic = "force-dynamic";

function clean(v: unknown, max = 120): string | null | undefined {
  if (v === undefined) return undefined;
  if (v === null) return null;
  if (typeof v !== "string") return undefined;
  const t = v.trim().slice(0, max);
  return t ? t : null;
}

/**
 * Datos del perfil que se cargan a mano (bloque 1.4). El identificador del
 * perfil no cambia: renombrar conserva todos los vínculos. Los perfiles no
 * se eliminan.
 */
export async function PATCH(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const freno = respuestaDiferidoFrenado("cambiar los datos del perfil");
  if (freno) return freno;
  const body = await request.json().catch(() => ({}));
  const ajeno = rechazoDeOtroPerfil(request, { rubroId: params.id }, body);
  if (ajeno) return ajeno;
  const update: Record<string, unknown> = {};
  const name = clean(body?.name, 80);
  if (name !== undefined) {
    if (!name) return NextResponse.json({ error: "El perfil necesita un nombre." }, { status: 400 });
    update.name = name;
  }
  const brand = clean(body?.brand_name);
  if (brand !== undefined) update.brand_name = brand;
  const presentation = clean(body?.agent_presentation_name, 80);
  if (presentation !== undefined) update.agent_presentation_name = presentation;
  if (Object.keys(update).length === 0) return NextResponse.json({ error: "Nada para guardar" }, { status: 400 });
  update.settings_updated_at = new Date().toISOString();

  const supabase = createAdminClient();
  const { data: before, error: errorLectura } = await supabase
    .from("rubros")
    .select("id, name, brand_name, agent_presentation_name")
    .eq("id", params.id)
    .maybeSingle();
  if (errorLectura) return respuestaErrorInterno(errorLectura, "perfiles/[id]: leer el perfil");
  if (!before) return NextResponse.json({ error: "Perfil no encontrado" }, { status: 404 });

  const { error } = await supabase.from("rubros").update(update).eq("id", params.id);
  if (error) return respuestaErrorInterno(error, "perfiles/[id]");
  await anotar(
    supabase.from("ops_change_log").insert({
      actor: "panel",
      action: "editar_perfil",
      target: `rubros:${params.id}`,
      before,
      after: update,
    }),
    "perfiles/[id] bitácora"
  );
  revalidateTag("marca-perfil");
  return NextResponse.json({ ok: true });
}
