import { redDeLlegada } from "@/lib/fuente";
/**
 * Formularios de las cuatro landings → CRM (16/10).
 *
 * Funciones puras: normalizan los dos formatos que llegan al endpoint
 * público `/api/landing` y deciden el área del perfil. La fuente es siempre
 * «landing» porque la consulta se cargó en el formulario del sitio.
 */
import type { Area } from "@/lib/supabase/database.types";
import { AREA_JURIDICO, esLineaMetaEnDesuso } from "@/lib/juridico/linea-unica";

export const PERFILES_LANDING = ["juridico", "coberturas_medicas", "agencia_0km", "marketing"] as const;
export type PerfilLanding = (typeof PERFILES_LANDING)[number];

/** Dominios propios desde los que se aceptan formularios (CORS). */
export const ORIGENES_LANDING = [
  "estudiojuridicovita.com",
  "comparatuobrasocial.com",
  "autoskocos.com",
  "kocosmkt.com",
];

export function origenPermitido(origin: string | null, extra: string[] = []): boolean {
  if (!origin) return false;
  let host: string;
  try {
    const u = new URL(origin);
    if (u.protocol !== "https:" && !(u.protocol === "http:" && u.hostname === "localhost")) return false;
    host = u.hostname.toLowerCase();
  } catch {
    return false;
  }
  if (host === "localhost") return true;
  const permitidos = [...ORIGENES_LANDING, ...extra.map((d) => d.trim().toLowerCase()).filter(Boolean)];
  return permitidos.some((d) => host === d || host === `www.${d}`);
}

export interface LeadNormalizado {
  area: Area;
  nombre: string;
  telefono: string;
  email: string | null;
  consulta: string;
  pagina: string | null;
  /** Red desde la que llegó la visita (Instagram, Facebook, Google, TikTok). */
  llegada?: string | null;
}

function txt(v: unknown, max: number): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

/**
 * Acepta el formato histórico del CRM ({ full_name, phone, area, consulta })
 * y el de las landings ({ nombre, apellido, telefono, tipo, descripcion, origen }).
 * Devuelve null si faltan datos mínimos o el perfil no es válido.
 */
export function normalizarLead(body: Record<string, unknown> | null, perfilParam: string | null): LeadNormalizado | { error: string } {
  if (!body || typeof body !== "object") return { error: "Faltan campos requeridos" };

  // Formato histórico (Jurídico Civil/Penal). 05/12: Jurídico tiene una sola línea (Civil); si llega
  // «penal», entra en Civil y el tema queda escrito en la consulta.
  if (typeof body.area === "string") {
    const pedida = body.area;
    if (pedida !== "civil" && pedida !== "penal") return { error: "Área inválida" };
    const nombre = txt(body.full_name, 200);
    const telefono = txt(body.phone, 40);
    const texto = txt(body.consulta, 5000);
    if (!nombre || !telefono || !texto) return { error: "Faltan campos requeridos" };
    const consulta = esLineaMetaEnDesuso(pedida) ? `Tipo: Consulta penal\n${texto}` : texto;
    return { area: AREA_JURIDICO, nombre, telefono, email: txt(body.email, 200) || null, consulta, pagina: null };
  }

  const perfil = (perfilParam ?? txt(body.perfil, 40)) as PerfilLanding;
  if (!(PERFILES_LANDING as readonly string[]).includes(perfil)) return { error: "Perfil inválido" };
  // Landing de Marketing: { full_name, whatsapp, business, industry, instagram, need, budget, message }.
  const extrasMarketing = [
    ["Negocio", body.business],
    ["Rubro", body.industry],
    ["Instagram", body.instagram],
    ["Necesidad", body.need],
    ["Inversión estimada", body.budget],
  ]
    .map(([k, v]) => [k, txt(v, 300)] as const)
    .filter(([, v]) => v)
    .map(([k, v]) => `${k}: ${v}`);
  const nombre = [txt(body.nombre, 100), txt(body.apellido, 100)].filter(Boolean).join(" ") || txt(body.full_name, 200);
  const telefono = txt(body.telefono, 40) || txt(body.whatsapp, 40);
  const tipo = txt(body.tipo, 200);
  const descripcion = [...extrasMarketing, txt(body.descripcion ?? body.mensaje ?? body.message, 5000)].filter(Boolean).join("\n");
  if (!nombre || !telefono || (!tipo && !descripcion)) return { error: "Faltan campos requeridos" };
  const pagina = txt(body.origen, 300) || null;
  // 05/12: Jurídico entra siempre por Civil; si la consulta es penal, el tema queda en «Tipo».
  const area: Area = perfil === "juridico" ? AREA_JURIDICO : (perfil as Area);
  const consulta = [tipo ? `Tipo: ${tipo}` : null, descripcion || null].filter(Boolean).join("\n");
  return { area, nombre, telefono, email: txt(body.email, 200) || null, consulta, pagina, llegada: redDeLlegada(body.llegada) };
}

// ---------------------------------------------------------------------------
// 11/12 (auditoría B, C3): qué deja escrito el formulario según la persona sea
// nueva o ya exista. El formulario es público y el teléfono no se verifica:
// cualquiera que sepa un número podía escribir en la ficha de otro. Con una
// persona que ya existe no se tocan sus notas ni se le mete un mensaje en el
// chat; queda un evento aparte en el historial de su oportunidad.
// ---------------------------------------------------------------------------

/** Motivo del evento que deja un formulario que llega con el teléfono de alguien que ya existe. */
export const MOTIVO_FORMULARIO_EXISTENTE = "formulario_web_contacto_existente";
/** Largo máximo de la consulta que se guarda en ese evento. */
export const MAX_CONSULTA_EVENTO = 1000;

export interface PlanFormulario {
  /** Escribir la consulta en las notas del contacto (solo si lo creó este formulario). */
  notas: string | null;
  /** Mensaje en el chat (solo para un contacto nuevo), marcado como formulario web sin verificar. */
  mensaje: { body: string; metadata: Record<string, unknown> } | null;
  /** Acreditar la fuente «landing» en la oportunidad (solo si la creó este formulario). */
  acreditarFuente: boolean;
  /** Registro aparte para un contacto que ya existía. */
  evento: { reason: string; detail: Record<string, unknown> } | null;
}

/** Texto de la consulta tal como queda guardado: siempre dice que vino del formulario web. */
export function textoConsultaWeb(consulta: string, pagina: string | null): string {
  return pagina ? `Consulta desde la web (${pagina}):\n${consulta}` : `Consulta desde la web:\n${consulta}`;
}

/** `telefonoDudoso`: lo que escribió como teléfono cuando no se entiende; queda a la vista del equipo, nunca como teléfono de la ficha. */
export function planFormulario(input: { contactoNuevo: boolean; consulta: string; pagina: string | null; llegada?: string | null; telefonoDudoso?: string | null }): PlanFormulario {
  const dudoso = input.telefonoDudoso ? `\nTeléfono que escribió (incompleto o mal escrito): ${input.telefonoDudoso}` : "";
  const texto = textoConsultaWeb(input.consulta, input.pagina) + dudoso;
  const origen = { origen: "formulario_web", verificado: false, pagina: input.pagina, llegada: input.llegada ?? null };
  if (input.contactoNuevo) {
    return { notas: `[Landing] ${texto}`, mensaje: { body: texto, metadata: origen }, acreditarFuente: true, evento: null };
  }
  const consulta = (input.consulta.length > MAX_CONSULTA_EVENTO ? `${input.consulta.slice(0, MAX_CONSULTA_EVENTO)}… [recortado]` : input.consulta) + dudoso;
  return { notas: null, mensaje: null, acreditarFuente: false, evento: { reason: MOTIVO_FORMULARIO_EXISTENTE, detail: { ...origen, consulta } } };
}

/** Texto del recordatorio que queda en «Hoy» (25/12). Dice dónde leer la consulta; no la repite ni lleva datos personales. */
export const TEXTO_RECORDATORIO_FORMULARIO = "Volvió a consultar por la web: leé su consulta en la ficha, en «Qué pasó con esta persona»";

/** Lo mismo cuando dejó un teléfono que no se entiende (26/12): sin corregirlo, nadie le puede escribir. */
export const TEXTO_RECORDATORIO_TELEFONO = "Consultó por la web y su teléfono está incompleto o mal escrito: corregilo en la ficha (está en las notas). Si en un rato no le salió solo el primer mensaje, escribile";

/** Los recordatorios que deja el formulario web: en «Hoy» entran siempre, aunque haya muchos atrasados. */
export const RECORDATORIOS_DEL_FORMULARIO = [TEXTO_RECORDATORIO_FORMULARIO, TEXTO_RECORDATORIO_TELEFONO];

/** Aviso al equipo, sin datos personales (se lee con el teléfono bloqueado). Uno por persona y por día de Argentina. Pura. */
export function avisoFormularioExistente(contactId: string, ahora: Date, telefonoDudoso = false): { title: string; body: string; eventKey: string } {
  const dia = new Date(ahora.getTime() - 3 * 3_600_000).toISOString().slice(0, 10);
  if (telefonoDudoso) {
    return {
      title: "Consulta web con un teléfono incompleto",
      body: "Alguien dejó su consulta y el teléfono no se entiende. Está en los recordatorios de Hoy para corregirlo.",
      eventKey: `formulario-telefono:${contactId}:${dia}`,
    };
  }
  return {
    title: "Volvieron a consultar por la web",
    body: "Alguien que ya estaba en la base completó el formulario. Está en los recordatorios de Hoy.",
    eventKey: `formulario-existente:${contactId}:${dia}`,
  };
}

/** Cómo se lee en el historial de la ficha el formulario de alguien que ya estaba en la base. Pura. */
export function detalleFormularioExistente(detail: Record<string, unknown>): string {
  const texto = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const pagina = texto(detail.pagina);
  const consulta = texto(detail.consulta).replace(/\s*\n\s*/g, " · ");
  return `Volvió a consultar por la web${pagina ? ` (${pagina})` : ""}${consulta ? `: «${consulta}»` : ""}. El teléfono no está verificado: confirmá que sea la misma persona.`;
}
