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

/**
 * Mandada a Metricool y con la fecha cumplida. El panel no consulta a Metricool, así que no sabe si salió: ni se da
 * por publicada ni se deja cancelar como si faltara. Pura.
 */
export function pasoSuFecha(p: { estado: string; proveedor_id: string | null; programada_para: string | null }, ahora = Date.now()): boolean {
  return p.estado === "programada" && !!p.proveedor_id && !!p.programada_para && new Date(p.programada_para).getTime() <= ahora;
}

/** Próximas, las que esperan algo, las que ya pasaron su fecha y las publicadas confirmadas, cada una con su tope. */
export async function leerPublicaciones(rubroId: string, ahora = new Date()) {
  const s = createAdminClient();
  const iso = ahora.toISOString();
  const dias = (n: number) => new Date(ahora.getTime() - n * 86_400_000).toISOString();
  const base = () => s.from("content_pieces").select(CAMPOS).eq("rubro_id", rubroId).in("canal", REDES);
  const [programadas, esperan, sinMandar, pasaron, publicadas, siguenAlla] = await Promise.all([
    base().eq("estado", "programada").gt("programada_para", iso).order("programada_para", { ascending: true }).limit(400),
    base().in("estado", ["lista", "retenida", "error", "incierta", "publicando"]).order("updated_at", { ascending: false }).limit(100),
    // Con la fecha vencida y sin haber llegado a Metricool: no salieron.
    base().eq("estado", "programada").is("proveedor_id", null).lte("programada_para", iso).order("programada_para", { ascending: false }).limit(50),
    base().eq("estado", "programada").not("proveedor_id", "is", null).lte("programada_para", iso).gte("programada_para", dias(14)).order("programada_para", { ascending: false }).limit(60),
    base().eq("estado", "publicada").gte("publicada_at", dias(3)).order("publicada_at", { ascending: false }).limit(30),
    canceladasQueSiguenAlla(rubroId, ahora),
  ]);
  const filas = (r: { data: any[] | null; error: any }, que: string): any[] => exigir(r, `leer las publicaciones ${que}`) ?? [];
  return {
    programadas: filas(programadas, "programadas"),
    esperan: [...filas(esperan, "que esperan algo"), ...filas(sinMandar, "sin mandar")],
    pasaron: filas(pasaron, "con la fecha cumplida"),
    publicadas: filas(publicadas, "confirmadas"),
    siguenAlla,
  };
}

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
