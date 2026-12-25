import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { createAdminClient } from "@/lib/supabase/admin";
import { politica } from "@/lib/contenido/cola";
import { borrarEnMetricool } from "@/lib/redes/metricool";
import { respuestaErrorInterno, TEXTO_ERROR_GENERICO } from "@/lib/error-publico";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";
import { rechazoDeOtroPerfil } from "@/lib/separacion-perfiles";

export const dynamic = "force-dynamic";

/**
 * Cancelar una publicación que todavía no salió (18/10). No se borra: queda
 * «cancelada» con su historial. Si ya estaba programada en Metricool, se
 * borra también allá.
 */
export async function DELETE(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) return NextResponse.json({ error: "Pieza no válida." }, { status: 400 });
  const s = createAdminClient();
  const leida = await s.from("content_pieces").select("id, rubro_id, canal, estado, proveedor, proveedor_id").eq("id", params.id).maybeSingle();
  // 19/12: una falla de la base no se informa como «no existe».
  if (leida.error) return respuestaErrorInterno(leida.error, "redes/piezas leer");
  const p = leida.data;
  if (!p) return NextResponse.json({ error: "No existe." }, { status: 404 });
  // Cada rubro separado: la publicación de otro perfil no se toca desde acá.
  const ajeno = rechazoDeOtroPerfil(request, { rubroId: p.rubro_id });
  if (ajeno) return ajeno;
  if (["publicada", "publicando", "cancelada"].includes(p.estado)) return NextResponse.json({ error: "Esta pieza ya no se puede cancelar." }, { status: 409 });
  // «incierta»: Metricool ya pudo haberla programado y su id solo quedó en el motivo (sin proveedor_id no se
  // puede borrar allá). Cancelarla pisaría ese motivo y la publicación saldría igual, liberando cupo y horario.
  if (p.estado === "incierta") return NextResponse.json({ error: "Esta pieza quedó en estado incierto: revisala en Metricool (borrala allá si hace falta) antes de cancelar." }, { status: 409 });
  let enMetricool: boolean | null = null;
  if (p.proveedor === "metricool" && p.proveedor_id) {
    const freno = respuestaDiferidoFrenado("cancelar la publicación");
    if (freno) return freno;
    const pol = await politica(p.rubro_id, p.canal);
    enMetricool = pol.destino_ref ? await borrarEnMetricool(pol.destino_ref, p.proveedor_id) : false;
  }
  const motivo = enMetricool === false ? "Cancelada en el panel. No se pudo borrar en Metricool: borrala también allá." : "Cancelada desde el panel";
  const cancelada = await s.from("content_pieces").update({ estado: "cancelada", motivo, updated_at: new Date().toISOString() }).eq("id", p.id);
  // 19/12: si no se guardó, no se responde ok (la pieza seguiría programada en el panel).
  if (cancelada.error) {
    console.error("[api] redes/piezas cancelar:", cancelada.error.message);
    return NextResponse.json({ error: TEXTO_ERROR_GENERICO, metricool: enMetricool }, { status: 500 });
  }
  return NextResponse.json({ ok: true, metricool: enMetricool });
}
