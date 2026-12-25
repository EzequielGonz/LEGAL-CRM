/**
 * Soporte de `control-rubros-envios` (25/12): qué rutas de envíos (campañas, bases, plantillas, Wasender,
 * Marketing, revisión, seguimiento, líneas, recontacto y limpieza) tienen control de separación de rubros, y los
 * datos inventados de los cuatro perfiles. No es una prueba (el glob `*.test.ts` no la toma).
 *
 * Cada dato lleva una marca con el perfil dueño (`MARCA-<perfil>-<cosa>`): si aparece en la respuesta a otro
 * perfil, se mezclaron los rubros.
 */
import { RUBRO_IDS } from "@/lib/rubros";
import type { Fila } from "./base-memoria";
import type { Perfil } from "./separacion";

/** Rutas (bajo `src/app/api/`) con una comprobación en `control-rubros-envios`. */
export const CUBIERTAS: string[] = [
  "campaigns/[id]",
  "campaigns/[id]/archivo",
  "campaigns/[id]/launch",
  "campaigns/[id]/pause",
  "campaigns/[id]/previa",
  "campaigns/[id]/reintentar-limitados",
  "plantillas/opciones",
  "plantillas/por-uso",
  "plantillas/propuestas",
  "wasender/lineas",
  "wasender/lineas/[id]",
  "wasender/lineas/[id]/conectar",
  "wasender/lineas/[id]/estado",
  "wasender/plantillas",
  "wasender/plantillas/[id]",
];


export const PERFILES: Perfil[] = ["juridico", "coberturas_medicas", "agencia_0km", "marketing"];
export const otrosPerfiles = (dueno: Perfil) => PERFILES.filter((p) => p !== dueno);

export const marca = (perfil: Perfil, cosa: string) => `MARCA-${perfil}-${cosa}`;
/** Todas las marcas de un perfil empiezan así. */
export const marcaDe = (perfil: Perfil) => `MARCA-${perfil}-`;

/** Identificador inventado y estable: un dígito por tipo de cosa y otro por perfil. */
const uuid = (tipo: number, n: number) => `${tipo}0000000-0000-4000-8000-00000000000${n}`;

export interface DelPerfil {
  perfil: Perfil;
  rubroId: string;
  area: string;
  campana: string;
  destinatario: string;
  lineaMeta: string;
  lineaWa: string;
  plantillaWa: string;
  plantillaMeta: string;
  asignacion: string;
}

/** Jurídico usa Penal para que se vea que el control cubre sus dos áreas (la otra va aparte, en `CIVIL`). */
export const DE: Record<Perfil, DelPerfil> = Object.fromEntries(
  PERFILES.map((perfil, i) => {
    const n = i + 1;
    const datos: DelPerfil = {
      perfil,
      rubroId: RUBRO_IDS[perfil],
      area: perfil === "juridico" ? "penal" : perfil,
      campana: uuid(1, n),
      destinatario: uuid(2, n),
      lineaMeta: uuid(3, n),
      lineaWa: uuid(4, n),
      plantillaWa: uuid(5, n),
      plantillaMeta: uuid(6, n),
      asignacion: uuid(7, n),
    };
    return [perfil, datos];
  })
) as Record<Perfil, DelPerfil>;

/** Segunda campaña de Jurídico, en el área Civil. */
export const CIVIL = uuid(1, 9);

const AYER = "2026-10-05T12:00:00.000Z";

export function tablasDeRubros(): Record<string, Fila[]> {
  const todos = PERFILES.map((p) => DE[p]);
  const campana = (id: string, d: DelPerfil, area: string, nombre: string): Fila => ({
    id,
    area,
    name: nombre,
    status: "pausada",
    archived_at: null,
    pause_reason: null,
    channel_id: null,
    line_id: d.lineaMeta,
    template_id: null,
    message_template_name: null,
    run_days: null,
    daily_send_limit: 30,
    entrenamiento_desde: null,
    started_at: null,
    proveedor: "meta",
    wasender_line_id: null,
    wasender_plantilla_id: null,
    wasender_rotar_inicio: false,
    created_at: AYER,
  });
  return {
    // Sin pausa general, para que lanzar desde el perfil dueño llegue a la revisión de lo que falta.
    system_settings: [{ key: "automation_pause", value: { ai_replies_paused: false, outbound_automations_paused: false } }],
    campaigns: [...todos.map((d) => campana(d.campana, d, d.area, marca(d.perfil, "campana"))), campana(CIVIL, DE.juridico, "civil", marca("juridico", "campana-civil"))],
    campaign_contacts: todos.map((d) => ({
      id: d.destinatario,
      campaign_id: d.campana,
      contact_id: null,
      status: "fallo",
      error: "131049: tope de marketing por persona",
    })),
    profile_lines: todos.map((d, i) => ({
      id: d.lineaMeta,
      rubro_id: d.rubroId,
      area: d.area,
      label: marca(d.perfil, "linea-meta"),
      phone_display: `+54 9 11 0000-010${i}`,
      credential_key: `PRUEBA_${i}`,
      active: true,
      use_for_campaigns: true,
      created_at: AYER,
    })),
    wasender_lineas: todos.map((d, i) => ({
      id: d.lineaWa,
      rubro_id: d.rubroId,
      area: d.area,
      nombre: marca(d.perfil, "linea-wa"),
      telefono: `549110000020${i}`,
      sesion_id: `sesion-${d.perfil}`,
      estado: "connected",
      habilitada: false,
      responde_con_bot: false,
      modo_prueba: true,
      api_key_cifrada: null,
      webhook_secret_cifrado: null,
      archivada_at: null,
      para_avisos: true,
      reemplaza_linea_meta_id: null,
      limite_diario: null,
      created_at: AYER,
    })),
    wasender_plantillas: todos.map((d) => ({
      id: d.plantillaWa,
      rubro_id: d.rubroId,
      nombre: marca(d.perfil, "plantilla-wa"),
      uso: "manual",
      cuerpo: `Hola, ${marca(d.perfil, "texto-wa")}`,
      variantes: [],
      activa: true,
      origen: "panel",
      meta_nombre: null,
      archivada_at: null,
      motivo_archivo: null,
      grupo: null,
      updated_at: AYER,
    })),
    whatsapp_templates: todos.map((d) => ({
      id: d.plantillaMeta,
      name: marca(d.perfil, "plantilla_meta"),
      language: "es_AR",
      category: "MARKETING",
      status: "APPROVED",
      body_text: `Hola, ${marca(d.perfil, "texto-meta")}`,
      variables: { bodyVariables: [], buttons: [] },
      waba_id: "waba-inventada",
      campaign_compatible: true,
      missing_since: null,
    })),
    template_assignments: todos.map((d) => ({
      id: d.asignacion,
      line_id: d.lineaMeta,
      rubro_id: d.rubroId,
      template_id: d.plantillaMeta,
      // La base falsa une `template:whatsapp_templates(...)` por esta columna.
      whatsapp_template_id: d.plantillaMeta,
      purpose: "campana",
      active: true,
      preferida: false,
      variable_sources: [],
      created_at: AYER,
    })),
  };
}
