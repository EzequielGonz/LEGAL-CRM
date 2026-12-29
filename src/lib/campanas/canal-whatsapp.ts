/**
 * Por qué canal queda el hilo de lo que sale por una campaña (26/12): el de WhatsApp del área donde entra la respuesta
 * de su línea. Antes se tomaba «el primer canal del área» (en Jurídico, Instagram) y la respuesta caía en otro hilo.
 * El área de la campaña dice de quién es la base (una de Penal puede salir por la línea de Civil); el canal, dónde se
 * recibe. Sin un canal único no se elige otro: ni de otra red ni de otro rubro.
 */
import { anotar } from "@/lib/base/resultado";
import { areaDeEntradaMeta } from "@/lib/juridico/linea-unica";
import { AREA_TO_RUBRO_ID } from "@/lib/rubros";
import type { createAdminClient } from "@/lib/supabase/admin";
import type { Area } from "@/lib/supabase/database.types";

type Db = ReturnType<typeof createAdminClient>;

export const CANAL_SIN_LEER = "No se pudo comprobar el canal de WhatsApp de la línea. Probá de nuevo en un momento.";
export const SIN_CANAL_UNICO = "No hay un único canal de WhatsApp para el área de la línea: revisá los canales en Configuración.";
export const LINEA_DE_OTRO_PERFIL = "La línea de la campaña no es de este perfil.";
const SIN_CORREGIR = "La campaña tiene otro canal y no se pudo corregir al de WhatsApp. Probá de nuevo en un momento.";

export type CanalCampana = { ok: true; id: string; area: Area } | { ok: false; motivo: string };

/** Área cuyo WhatsApp recibe las respuestas; null si la línea no es del mismo perfil. Meta y Wasender difieren en Penal. Pura. */
export function areaCanalCampana(area: string, areaLinea: string, proveedor: "meta" | "wasender"): Area | null {
  const perfil = AREA_TO_RUBRO_ID[area];
  if (!perfil || perfil !== AREA_TO_RUBRO_ID[areaLinea]) return null;
  return (proveedor === "meta" ? areaDeEntradaMeta(areaLinea) : areaLinea) as Area;
}

export async function canalWhatsAppDeArea(s: Db, area: Area | null): Promise<CanalCampana> {
  if (!area) return { ok: false, motivo: LINEA_DE_OTRO_PERFIL };
  const { data, error } = await s.from("channels").select("id, area, type").eq("area", area).eq("type", "whatsapp").maybeSingle();
  // PGRST116: hay más de uno.
  if (error) return { ok: false, motivo: error.code === "PGRST116" ? SIN_CANAL_UNICO : CANAL_SIN_LEER };
  if (!data || data.type !== "whatsapp" || data.area !== area) return { ok: false, motivo: SIN_CANAL_UNICO };
  return { ok: true, id: data.id as string, area };
}

export interface RutaCampana {
  area: string;
  proveedor?: string | null;
  line_id?: string | null;
  wasender_line_id?: string | null;
}

type LineaDeCampana = { area?: string | null; rubro_id: string } | null;

/** El canal que le corresponde a la campaña según su línea. Solo lee; `cargada` evita volver a leer la línea. */
export async function canalDeCampana(s: Db, c: RutaCampana, cargada: LineaDeCampana = null): Promise<CanalCampana> {
  const proveedor = c.proveedor === "wasender" ? "wasender" : "meta";
  const idLinea = proveedor === "wasender" ? c.wasender_line_id : c.line_id;
  if (!idLinea) return { ok: false, motivo: "Falta la línea de WhatsApp de la campaña." };
  const tabla = (proveedor === "wasender" ? "wasender_lineas" : "profile_lines") as "profile_lines";
  const { data: linea, error } = cargada?.area ? { data: cargada, error: null } : await s.from(tabla).select("area, rubro_id").eq("id", idLinea).maybeSingle();
  if (error) return { ok: false, motivo: CANAL_SIN_LEER };
  if (!linea || linea.rubro_id !== AREA_TO_RUBRO_ID[c.area]) return { ok: false, motivo: LINEA_DE_OTRO_PERFIL };
  return canalWhatsAppDeArea(s, areaCanalCampana(c.area, linea.area!, proveedor));
}

/**
 * Antes de enviar o lanzar: si la campaña quedó guardada con otro canal y hay uno correcto, se corrige y queda anotado.
 * Sirve para las ya creadas. Devuelve el canal del hilo o el motivo para no enviar.
 */
export async function asegurarCanalCampana(s: Db, c: RutaCampana & { id: string; channel_id: string | null }, cargada: LineaDeCampana = null): Promise<CanalCampana> {
  const canal = await canalDeCampana(s, c, cargada);
  if (!canal.ok || canal.id === c.channel_id) return canal;
  // Solo anota quien la cambió: si otra ejecución ya la corrigió, no hay fila y sigue igual.
  const { data, error } = await s.from("campaigns").update({ channel_id: canal.id }).eq("id", c.id).neq("channel_id", canal.id).select("id");
  if (error) return { ok: false, motivo: SIN_CORREGIR };
  if (data?.length) {
    await anotar(
      s.from("ops_change_log").insert({
        actor: "sistema",
        action: "corregir_canal_campana",
        target: `campaigns:${c.id}`,
        before: { channel_id: c.channel_id },
        after: { channel_id: canal.id },
        note: "El canal guardado no era el de WhatsApp de la línea.",
      }),
      `anotar el canal corregido de la campaña ${c.id}`
    );
  }
  return canal;
}
