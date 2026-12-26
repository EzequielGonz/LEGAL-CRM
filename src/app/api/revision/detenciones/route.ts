import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { DETENTION_MOTIVES, createDetention, type DetentionMotive } from "@/lib/detention";
import { requireSession } from "@/lib/acceso/autorizacion";
import { mensajeVisible, respuestaErrorInterno } from "@/lib/error-publico";
import { anotar } from "@/lib/base/resultado";
import { rechazoDeOtroPerfil } from "@/lib/separacion-perfiles";

export const dynamic = "force-dynamic";

/** Registrar una detención a mano (desde la ficha). */
export async function POST(request: Request) {
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => ({}));
  const contactId = typeof body?.contact_id === "string" ? body.contact_id : "";
  const motive = body?.motive as DetentionMotive;
  const nota = typeof body?.nota === "string" ? body.nota.trim() : "";
  if (!contactId || !DETENTION_MOTIVES.includes(motive)) {
    return NextResponse.json({ error: "Falta el contacto o el motivo es inválido." }, { status: 400 });
  }
  // 25/12: cada rubro separado.
  const { data: persona, error: errorPersona } = await createAdminClient().from("contacts").select("rubro_id, area").eq("id", contactId).maybeSingle();
  if (errorPersona) return respuestaErrorInterno(errorPersona, "revision/detenciones leer el contacto");
  const rechazo = rechazoDeOtroPerfil(request, { rubroId: persona?.rubro_id, area: persona?.area }, body);
  if (rechazo) return rechazo;
  try {
    const id = await createDetention({
      contactId,
      motive,
      source: "operador",
      minorReported: body?.menor === true,
      evidence: nota ? { nota } : {},
    });
    const supabase = createAdminClient();
    const { data: opp, error: errorOpp } = await supabase
      .from("opportunities")
      .select("id")
      .eq("contact_id", contactId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    // 19/12: la detención ya quedó; si no se pudo leer la oportunidad solo falta la constancia, y queda en el registro.
    if (errorOpp) console.error(`[base] revision/detenciones: leer la oportunidad: ${errorOpp.message}`);
    if (opp) {
      await anotar(
        supabase.from("opportunity_events").insert({
          opportunity_id: opp.id,
          actor: "operador",
          dimension: "detencion",
          to_value: motive,
          reason: nota || "Detención registrada desde el panel",
          detail: { detencion: id },
        }),
        "revision/detenciones bitácora"
      );
    }
    return NextResponse.json({ ok: true, id });
  } catch (err: any) {
    return NextResponse.json({ error: mensajeVisible(err, "revision/detenciones") }, { status: 400 });
  }
}
