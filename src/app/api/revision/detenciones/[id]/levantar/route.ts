import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { liftDetention } from "@/lib/detention";
import { requireSession } from "@/lib/acceso/autorizacion";
import { mensajeVisible } from "@/lib/error-publico";
import { anotar } from "@/lib/base/resultado";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";
import { rechazoDeOtroPerfil } from "@/lib/separacion-perfiles";

export const dynamic = "force-dynamic";

/**
 * Levantar una detención: siempre con motivo escrito. Para un pedido de no
 * contacto o el número de una menor además hay que confirmarlo de forma
 * explícita (confirmacion: "LEVANTAR").
 */
export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  const freno = respuestaDiferidoFrenado("levantar una detención");
  if (freno) return freno;
  const body = await request.json().catch(() => ({}));
  const motivo = typeof body?.motivo === "string" ? body.motivo.trim() : "";
  if (!motivo) return NextResponse.json({ error: "Escribí el motivo." }, { status: 400 });

  const supabase = createAdminClient();
  const { data: det } = await supabase
    .from("contact_detentions")
    .select("id, motive, minor_reported, contact_id, status, rubro_id")
    .eq("id", params.id)
    .maybeSingle();
  if (!det) return NextResponse.json({ error: "Detención no encontrada" }, { status: 404 });
  const rechazo = rechazoDeOtroPerfil(request, { rubroId: det.rubro_id }, body);
  if (rechazo) return rechazo;
  if (det.status !== "vigente") return NextResponse.json({ error: "Ya estaba levantada" }, { status: 409 });
  if ((det.motive === "no_contacto" || det.minor_reported) && body?.confirmacion !== "LEVANTAR") {
    return NextResponse.json(
      { error: "Es un pedido de no contacto o el número de una menor: confirmá escribiendo LEVANTAR.", requiere_confirmacion: true },
      { status: 409 }
    );
  }

  try {
    await liftDetention(det.id, motivo, "operador");
  } catch (err: any) {
    return NextResponse.json({ error: mensajeVisible(err, "revision/detenciones/[id]/levantar") }, { status: 400 });
  }

  const { data: opp, error: errorOpp } = await supabase
    .from("opportunities")
    .select("id")
    .eq("contact_id", det.contact_id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  // 19/12: la detención ya se levantó; si no se pudo leer la oportunidad solo falta la constancia, y queda en el registro.
  if (errorOpp) console.error(`[base] revision/detenciones/levantar: leer la oportunidad: ${errorOpp.message}`);
  if (opp) {
    await anotar(
      supabase.from("opportunity_events").insert({
        opportunity_id: opp.id,
        actor: "operador",
        dimension: "detencion",
        from_value: det.motive,
        to_value: "levantada",
        reason: motivo,
        detail: { detencion: det.id },
      }),
      "revision/detenciones/levantar bitácora"
    );
  }
  return NextResponse.json({ ok: true });
}
