import { unstable_cache } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { AREA_TO_RUBRO_ID } from "@/lib/rubros";
import { FallaDeBase, esFallaDeBase } from "@/lib/base/resultado";
import { turnoDeCifras } from "@/lib/cifras/turnos";
import { seguirHastaGuardar } from "@/lib/cifras/medicion";
import { crearEnCamino } from "@/lib/cifras/memoria";
import { alDiaSiSePuede } from "@/lib/cifras/edad";

/**
 * Cifras de una campaña (doc. 1, 3.3): un solo cálculo en la base
 * (`campaign_metrics`) que leen PC y teléfono, sin el tope de 1.000 filas.
 * Unidad: destinatarios de la campaña, salvo "mensajes_enviados" y
 * "respuestas", que cuentan mensajes.
 */
export interface CampaignMetrics {
  prospectos: number;
  pendientes: number;
  /** reservados por una ejecución en curso (puede faltar en cifras calculadas antes de 0116) */
  en_envio?: number;
  /** no se sabe si Meta los aceptó, o Meta los rechazó por un motivo no clasificado */
  a_revisar?: number;
  enviados: number;
  entregados: number;
  leidos: number;
  fallidos: number;
  mensajes_enviados: number;
  respuestas: number;
  personas_responden: number;
  sin_respuesta: number;
  en_seguimiento: number;
  caidos: number;
  cierres: number;
  detenidos: number;
  actualizado: string | null;
  calculado_en: string;
}

async function leerCampaignMetrics(campaignId: string): Promise<CampaignMetrics | null> {
  const supabase = createAdminClient();
  const { data, error } = await turnoDeCifras(() => supabase.rpc("campaign_metrics", { p_campaign: campaignId }));
  // Un error no se guarda en memoria: se vuelve a intentar en el próximo pedido.
  if (error) throw new FallaDeBase("calcular las cifras de la campaña", error);
  return (data as CampaignMetrics | null) ?? null;
}

/**
 * 13/11 (auditoría): la lista de campañas pedía este cálculo una vez por
 * campaña en cada carga y en producción llegó a quedarse sin tiempo. Se guarda
 * 20 segundos por campaña; además la base tiene un índice nuevo (migración 0609).
 * 11/12 noche (auditoría C7): `campaign_metrics` es la segunda consulta más cara de la base (177 ms de media,
 * 40 mil llamadas). Se guarda 60 s, con etiqueta general y etiqueta por campaña para poder invalidarla. La
 * clave es el id de la campaña, que pertenece a un solo rubro: la caché no mezcla rubros.
 */
export const SEGUNDOS_CACHE_CAMPANA = 60;
export function etiquetasCampana(campaignId: string): string[] {
  return ["campaign-metrics", `campaign-metrics:${campaignId}`];
}
/** 26/12: una campaña terminada o archivada ya no envía; solo se mueve si alguien contesta. Se guarda 5 minutos. */
export const SEGUNDOS_CACHE_TERMINADA = 300;
/** 26/12: si ya hay una lectura igual en camino (otra pantalla, otra persona, la renovación de la caché), se comparte. */
const enCamino = crearEnCamino<CampaignMetrics | null>();
const leerCompartida = (campaignId: string) => seguirHastaGuardar(enCamino(campaignId, () => leerCampaignMetrics(campaignId)));

const campanaEnMemoria = (campaignId: string, terminada: boolean) =>
  unstable_cache(() => leerCompartida(campaignId), [terminada ? "campaign-metrics-300" : "campaign-metrics-60", campaignId], {
    revalidate: terminada ? SEGUNDOS_CACHE_TERMINADA : SEGUNDOS_CACHE_CAMPANA,
    tags: etiquetasCampana(campaignId),
  })();

/** ¿La campaña ya no envía? Sirve para guardar sus cifras más tiempo. */
export function campanaTerminada(c: { status?: string | null; archived_at?: string | null }): boolean {
  return c.status === "finalizada" || !!c.archived_at;
}

export async function getCampaignMetrics(campaignId: string, { terminada = false }: { terminada?: boolean } = {}): Promise<CampaignMetrics | null> {
  try {
    return await alDiaSiSePuede(await campanaEnMemoria(campaignId, terminada), () => leerCompartida(campaignId));
  } catch (primero: any) {
    try {
      // Si falló la base, no se repite. Fuera de una petición de Next (pruebas, tareas) no hay memoria: lectura directa.
      if (esFallaDeBase(primero)) throw primero;
      return await leerCompartida(campaignId);
    } catch (err: any) {
      console.error("[campaña] No se pudieron calcular las cifras:", err?.message ?? primero?.message ?? err);
      return null;
    }
  }
}

/** Información de una campaña para confirmar antes de actuar (perfil, canal, línea, estado). */
export interface CampaignInfo {
  id: string;
  name: string;
  status: string;
  area: string;
  archived: boolean;
  template: string | null;
  profile_name: string | null;
  channel_label: string | null;
  line_label: string | null;
  pause_reason: string | null;
}

export async function getCampaignInfo(campaignId: string): Promise<CampaignInfo | null> {
  const supabase = createAdminClient();
  const { data: c } = await supabase
    .from("campaigns")
    .select("id, name, status, area, archived_at, message_template_name, pause_reason, channel_id, line_id, channels(label)")
    .eq("id", campaignId)
    .maybeSingle();
  if (!c) return null;
  const [{ data: rubro }, { data: line }] = await Promise.all([
    supabase.from("rubros").select("name").eq("id", AREA_TO_RUBRO_ID[c.area as string]).maybeSingle(),
    c.line_id
      ? supabase.from("profile_lines").select("label, phone_display").eq("id", c.line_id).maybeSingle()
      : Promise.resolve({ data: null as any }),
  ]);
  return {
    id: c.id,
    name: c.name,
    status: c.status,
    area: c.area,
    archived: !!c.archived_at,
    template: c.message_template_name ?? null,
    profile_name: rubro?.name ?? null,
    channel_label: (c as any).channels?.label ?? null,
    line_label: line ? `${line.label}${line.phone_display ? ` (${line.phone_display})` : ""}` : null,
    pause_reason: c.pause_reason ?? null,
  };
}

export { CAMPAIGN_STATUS_LABEL } from "@/lib/campaign-status";
