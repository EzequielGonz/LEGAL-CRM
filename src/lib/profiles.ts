import { createAdminClient } from "@/lib/supabase/admin";
import { AREA_TO_RUBRO_ID } from "@/lib/rubros";
import type { Area } from "@/lib/supabase/database.types";
import { consultarEstadoLinea } from "@/lib/whatsapp/estado-linea";
import { campaignTemplateCheck, type ResolvedCampaignTemplate } from "@/lib/plantillas";
import { DETALLE_SIN_LEER, FallaDeBase } from "@/lib/base/resultado";
import { errorDeBase } from "@/lib/webhooks/recepcion";

/**
 * Perfiles y líneas (bloque 1.4). Los nombres (perfil o marca, nombre de
 * presentación del agente) y las líneas se cargan a mano en cada perfil:
 * nada de eso viene del código. Si falta algo necesario para contactar,
 * la acción que lo necesita no se ejecuta y el panel muestra qué falta.
 *
 * Las credenciales de WhatsApp siguen en la configuración privada del
 * servidor; una línea guarda solo el prefijo de sus variables.
 */
export interface ProfileRow {
  id: string;
  slug: string;
  name: string;
  emoji: string | null;
  description: string | null;
  brand_name: string | null;
  agent_presentation_name: string | null;
  whatsapp_phone: string | null;
}

export interface ProfileLine {
  id: string;
  rubro_id: string;
  area: Area;
  label: string;
  phone_display: string | null;
  credential_key: string;
  answers_with_agent: boolean;
  use_for_campaigns: boolean;
  daily_limit: number | null;
  active: boolean;
  /** Fecha de archivo de la línea (la agregaba la 0666, que no se aplica: orden 18 del 10/12). Si existe, se lee y no se reactiva. */
  archived_at?: string | null;
  archived_reason?: string | null;
}

/** Áreas internas de cada perfil (Civil y Penal son áreas internas de Jurídico). */
export function areasForProfile(rubroId: string): Area[] {
  return (Object.entries(AREA_TO_RUBRO_ID) as [Area, string][])
    .filter(([, id]) => id === rubroId)
    .map(([area]) => area);
}

export function profileIdForArea(area: Area): string | null {
  return AREA_TO_RUBRO_ID[area] ?? null;
}

/** ¿Están cargadas las variables privadas de esta línea? (solo sí/no, nunca el valor) */
export function credentialStatus(key: string): { phoneNumberId: boolean; accessToken: boolean; ok: boolean } {
  const phoneNumberId = !!process.env[`${key}_PHONE_NUMBER_ID`];
  const accessToken = !!process.env[`${key}_ACCESS_TOKEN`];
  return { phoneNumberId, accessToken, ok: phoneNumberId && accessToken };
}

/** Conexiones de WhatsApp existentes en la configuración privada (por nombre de variable). */
export function detectedCredentialKeys(): string[] {
  return Object.keys(process.env)
    .map((k) => /^(WHATSAPP_[A-Z0-9_]+)_PHONE_NUMBER_ID$/.exec(k)?.[1])
    .filter((k): k is string => !!k)
    .sort();
}

export function lineCredentials(key: string): { phoneNumberId: string; accessToken: string } | null {
  const phoneNumberId = process.env[`${key}_PHONE_NUMBER_ID`];
  const accessToken = process.env[`${key}_ACCESS_TOKEN`];
  return phoneNumberId && accessToken ? { phoneNumberId, accessToken } : null;
}

/** `estricto`: si la base falla, lanza; si no, se lee como «sin perfil». */
export async function getProfile(rubroId: string, estricto = false): Promise<ProfileRow | null> {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("rubros")
    .select("id, slug, name, emoji, description, brand_name, agent_presentation_name, whatsapp_phone")
    .eq("id", rubroId)
    .maybeSingle();
  if (error && estricto) throw new FallaDeBase("leer el perfil", error);
  return (data as ProfileRow) ?? null;
}

export async function getProfileLines(rubroId: string, onlyActive = true): Promise<ProfileLine[]> {
  const supabase = createAdminClient();
  let q = supabase.from("profile_lines").select("*").eq("rubro_id", rubroId).order("created_at");
  if (onlyActive) q = q.eq("active", true);
  const { data } = await q;
  return (data ?? []) as ProfileLine[];
}

export async function getLine(lineId: string): Promise<ProfileLine | null> {
  const supabase = createAdminClient();
  const { data } = await supabase.from("profile_lines").select("*").eq("id", lineId).maybeSingle();
  return (data as ProfileLine) ?? null;
}

/** Línea registrada cuyo phone_number_id (en la configuración privada) coincide. */
export async function findLineByPhoneNumberId(phoneNumberId: string): Promise<ProfileLine | null> {
  if (!phoneNumberId) return null;
  const supabase = createAdminClient();
  // Si no se pudo leer, no se adivina la línea. Con `FallaDeBase` el webhook contesta 503 y el mensaje vuelve a entrar.
  const { data, error } = await supabase.from("profile_lines").select("*").eq("active", true);
  if (error) throw errorDeBase("leer las líneas de los perfiles", error);
  for (const line of (data ?? []) as ProfileLine[]) {
    if (process.env[`${line.credential_key}_PHONE_NUMBER_ID`]?.trim() === phoneNumberId) return line;
  }
  return null;
}

export interface Readiness {
  ready: boolean;
  missing: string[];
}

/**
 * Qué falta para que el agente del perfil pueda presentarse y responder.
 * (Faltar esto nunca impide guardar mensajes ni registrar una captación.)
 */
export async function agentReadiness(area: Area, estricto = false): Promise<Readiness> {
  const rubroId = profileIdForArea(area);
  const profile = rubroId ? await getProfile(rubroId, estricto) : null;
  const missing: string[] = [];
  if (!profile) missing.push("Perfil del área");
  else {
    if (!profile.brand_name?.trim()) missing.push("Nombre del perfil o marca");
    if (!profile.agent_presentation_name?.trim()) missing.push("Nombre de presentación del agente");
  }
  return { ready: missing.length === 0, missing };
}

/**
 * Qué falta para que una campaña pueda enviar: nombres del perfil, línea
 * asignada, activa, habilitada para campañas y con sus credenciales
 * cargadas, y una plantilla del catálogo aprobada según Meta, asignada a esa
 * línea para campañas y con cada variable resuelta (pregunta 22). Un nombre
 * de plantilla escrito a mano no alcanza.
 */
export async function campaignReadiness(campaign: {
  area: Area;
  line_id: string | null;
  message_template_name: string | null;
  template_id?: string | null;
}, opciones: { comprobarMeta?: boolean } = {}): Promise<Readiness & { calidadMeta: string | null; line: ProfileLine | null; template: ResolvedCampaignTemplate | null }> {
  const missing: string[] = [];
  const rubroId = profileIdForArea(campaign.area);
  const profile = rubroId ? await getProfile(rubroId) : null;
  const usesNames = campaign.area !== "marketing"; // la plantilla de Marketing no lleva variables
  if (!profile) missing.push("Perfil del área");
  else if (usesNames) {
    if (!profile.brand_name?.trim()) missing.push("Nombre del perfil o marca (perfil)");
    if (!profile.agent_presentation_name?.trim()) missing.push("Nombre de presentación del agente (perfil)");
  }

  let line: ProfileLine | null = null;
  let calidadMeta: string | null = null;
  if (!campaign.line_id) missing.push("Línea de WhatsApp asignada a la campaña");
  else {
    line = await getLine(campaign.line_id);
    if (!line) missing.push("La línea asignada no existe");
    else {
      if (!line.active) missing.push(`La línea «${line.label}» está desactivada`);
      if (!line.use_for_campaigns) missing.push(`La línea «${line.label}» no está habilitada para campañas`);
      if (rubroId && line.rubro_id !== rubroId) missing.push(`La línea «${line.label}» es de otro perfil`);
      // 10/11 (Wasender, bloque 2): si el número de esta línea se pasó a Wasender, por Meta ya no sale.
      const { data: reemplazo, error: errReemplazo } = await (createAdminClient().from("wasender_lineas" as any) as any)
        .select("nombre")
        .eq("reemplaza_linea_meta_id", line.id)
        .is("archivada_at", null)
        .maybeSingle();
      // 19/12: si no se puede comprobar, se frena por las dudas (antes una falla se leía como «no se pasó»).
      if (errReemplazo) missing.push(`No se pudo comprobar si la línea «${line.label}» se pasó a Wasender: ${DETALLE_SIN_LEER}`);
      else if (reemplazo) missing.push(`La línea «${line.label}» se pasó a Wasender («${reemplazo.nombre}»): cambiá el método de envío de la campaña a Wasender`);
      const cred = credentialStatus(line.credential_key);
      if (!cred.ok) missing.push(`Credenciales de la línea «${line.label}» (${line.credential_key}_*) en la configuración privada`);
      // Estado real en Meta (18/10): variables cargadas no alcanzan si el número está «Pendiente» o el token no sirve.
      // Un fallo de red al consultar (no_comprobado) no bloquea: solo los estados que Meta confirma como no aptos.
      // Se reutiliza 2 minutos para no consultar a Meta en cada vuelta del envío automático.
      else if (opciones.comprobarMeta !== false) {
        const real = await consultarEstadoLinea(line.credential_key, { memoria: true });
        calidadMeta = real.calidad;
        if (!real.ok && real.estado !== "no_comprobado") missing.push(`La línea «${line.label}» no está lista en Meta: ${real.etiqueta}. ${real.detalle}`);
        // 24/10: con calidad baja en Meta no se envían campañas por esa línea (se pausan y se avisa).
        else if (real.calidad === "baja") missing.push(`La línea «${line.label}» tiene calidad baja en Meta: no se envían campañas hasta que mejore.`);
      }
    }
  }
  const tpl = await campaignTemplateCheck(campaign, line);
  missing.push(...tpl.missing);
  return { ready: missing.length === 0, missing, line, calidadMeta, template: missing.length === 0 ? tpl.resolved : null };
}
