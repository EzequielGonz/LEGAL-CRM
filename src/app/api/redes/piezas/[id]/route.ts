import { NextResponse } from "next/server";
import { requireSession } from "@/lib/acceso/autorizacion";
import { createAdminClient } from "@/lib/supabase/admin";
import { politica } from "@/lib/contenido/cola";
import { borrarEnMetricool } from "@/lib/redes/metricool";
import { MOTIVO_SIGUE_EN_METRICOOL, pasoSuFecha } from "@/lib/redes/publicaciones";
import { respuestaErrorInterno, TEXTO_ERROR_GENERICO } from "@/lib/error-publico";
import { respuestaDiferidoFrenado } from "@/lib/entorno/diferidos";
import { rechazoDeOtroPerfil } from "@/lib/separacion-perfiles";

export const dynamic = "force-dynamic";

/**
 * Cancelar una publicación que todavía no salió (18/10). No se borra: queda
 * «cancelada» con su historial. Si ya estaba programada en Metricool, se
 * borra también allá.
 * 25/12: una «incierta» se cancela con { revisada: true }: la persona ya miró en Metricool si estaba.
 */
export async function DELETE(request: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const auth = await requireSession(request);
  if (!auth.ok) return auth.response;
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) return NextResponse.json({ error: "Pieza no válida." }, { status: 400 });
  const s = createAdminClient();
  const leida = await s.from("content_pieces").select("id, rubro_id, canal, estado, motivo, proveedor, proveedor_id, programada_para").eq("id", params.id).maybeSingle();
  // 19/12: una falla de la base no se informa como «no existe».
  if (leida.error) return respuestaErrorInterno(leida.error, "redes/piezas leer");
  const p = leida.data;
  if (!p) return NextResponse.json({ error: "No existe." }, { status: 404 });
  // Cada rubro separado: la publicación de otro perfil no se toca desde acá.
  const ajeno = rechazoDeOtroPerfil(request, { rubroId: p.rubro_id });
  if (ajeno) return ajeno;
  if (["publicada", "publicando", "cancelada"].includes(p.estado)) return NextResponse.json({ error: "Esta pieza ya no se puede cancelar." }, { status: 409 });
  // «incierta»: Metricool ya pudo haberla programado y su id solo quedó en el motivo (sin proveedor_id no se
  // puede borrar allá). Se cancela solo si la persona confirma que ya la buscó, y el motivo anterior se conserva.
  const revisada = p.estado === "incierta" && (await request.json().catch(() => null))?.revisada === true;
  if (p.estado === "incierta" && !revisada) return NextResponse.json({ error: "No se sabe si Metricool la programó: buscala allá, borrala si está y después cancelala.", code: "revisar_en_metricool" }, { status: 409 });
  if (pasoSuFecha(p)) return NextResponse.json({ error: "Ya pasó su fecha y puede haber salido: revisala en la red o en Metricool." }, { status: 409 });
  let enMetricool: boolean | null = null;
  if (p.proveedor === "metricool" && p.proveedor_id) {
    const freno = respuestaDiferidoFrenado("cancelar la publicación");
    if (freno) return freno;
    const pol = await politica(p.rubro_id, p.canal);
    enMetricool = pol.destino_ref ? await borrarEnMetricool(pol.destino_ref, p.proveedor_id) : false;
  }
  const motivo = enMetricool === false ? MOTIVO_SIGUE_EN_METRICOOL : revisada ? `Cancelada después de revisarla en Metricool. ${p.motivo ?? ""}`.trim().slice(0, 300) : "Cancelada desde el panel";
  const cancelada = await s.from("content_pieces").update({ estado: "cancelada", motivo, updated_at: new Date().toISOString() }).eq("id", p.id);
  // 19/12: si no se guardó, no se responde ok (la pieza seguiría programada en el panel).
  if (cancelada.error) {
    console.error("[api] redes/piezas cancelar:", cancelada.error.message);
    return NextResponse.json({ error: TEXTO_ERROR_GENERICO, metricool: enMetricool }, { status: 500 });
  }
  return NextResponse.json({ ok: true, metricool: enMetricool });
}
