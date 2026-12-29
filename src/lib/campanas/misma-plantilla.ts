/**
 * Quien está en dos campañas con la misma plantilla no la recibe dos veces (26/12). El 25/12 había 127 personas de
 * Jurídico, 159 de Coberturas y 258 de Marketing pendientes en dos campañas a la vez, casi todas con el mismo texto: así
 * alguien marca spam y Meta frena la línea. No depende de la reserva del teléfono (0720), que cuida otra cosa: que dos
 * envíos no salgan en el mismo momento.
 */
import { exigir } from "@/lib/base/resultado";
import { fechaAR } from "@/lib/fecha-ar";

/** Días en los que no se le repite la misma plantilla a la misma persona desde otra campaña. */
export const DIAS_MISMA_PLANTILLA = 14;

export const QUE_MISMA_PLANTILLA = "si ya recibió este mensaje por otra campaña";

/** Le llegó: un rechazo de Meta no cuenta. */
export const LE_LLEGO = ["enviado", "entregado", "leido", "respondio"] as const;
export const desdeMismaPlantilla = (ahora = Date.now()): string => new Date(ahora - DIAS_MISMA_PLANTILLA * 86_400_000).toISOString();

export function textoMismaPlantilla(campana: string | null, fecha: string): string {
  return `No se envió: el ${fechaAR(fecha)} ya recibió este mismo mensaje${campana ? ` por la campaña «${campana}»` : " por otra campaña"}.`;
}

/** ¿El motivo guardado es este? No es una falla: se cuidó de no escribirle dos veces. */
export const esMismaPlantilla = (error: string | null | undefined): boolean => /^No se envió: el .+ ya recibió este mismo mensaje por /.test(error ?? "");

/** El motivo para no escribirle, o null si puede salir. Si no se puede leer, lanza `FallaDeBase`. */
export async function motivoMismaPlantilla(
  supabase: any,
  d: { contactoId: string; campanaId: string; plantillaId: string | null }
): Promise<string | null> {
  if (!d.plantillaId) return null;
  const otras = exigir<{ sent_at: string; campaigns: { name: string | null; template_id: string | null } | null }[] | null>(
    await supabase
      .from("campaign_contacts")
      .select("sent_at, campaigns(name, template_id)")
      .eq("contact_id", d.contactoId)
      .neq("campaign_id", d.campanaId)
      .in("status", LE_LLEGO)
      .gte("sent_at", desdeMismaPlantilla())
      .order("sent_at", { ascending: false })
      .limit(50),
    QUE_MISMA_PLANTILLA
  );
  const previa = (otras ?? []).find((o) => o.campaigns?.template_id === d.plantillaId);
  return previa ? textoMismaPlantilla(previa.campaigns?.name ?? null, previa.sent_at) : null;
}
