/**
 * Lo que muestra Publicaciones (25/12): qué está por salir, qué quedó en Metricool a pesar de cancelarla y qué ya
 * pasó su fecha. Cada lectura falla con su error: «no hay publicaciones» solo se dice cuando la base contestó eso.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { exigir } from "@/lib/base/resultado";

const CAMPOS = "id, canal, formato, titulo, texto, estado, motivo, programada_para, publicada_at, proveedor_id, url_publicada, media";
const REDES = ["instagram", "facebook"];

/** Se canceló en el panel, pero Metricool no confirmó el borrado: sale igual si nadie la borra allá. */
export const MOTIVO_SIGUE_EN_METRICOOL = "Cancelada en el panel. No se pudo borrar en Metricool: borrala también allá.";

/** Canceladas que siguen en Metricool y todavía no llegaron a su fecha. */
export async function canceladasQueSiguenAlla(rubroId: string, ahora = new Date()): Promise<any[]> {
  return (
    exigir(
      await createAdminClient()
        .from("content_pieces")
        .select(CAMPOS)
        .eq("rubro_id", rubroId)
        .in("canal", REDES)
        .eq("estado", "cancelada")
        .eq("motivo", MOTIVO_SIGUE_EN_METRICOOL)
        .gte("programada_para", ahora.toISOString())
        .order("programada_para", { ascending: true })
        .limit(50),
      "leer las publicaciones canceladas que siguen en Metricool"
    ) ?? []
  );
}
