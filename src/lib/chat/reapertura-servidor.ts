/**
 * Reabrir un chat con plantilla: lectura y envío en el servidor. Las reglas están en reapertura.ts (puro y probado).
 *
 * Qué se comprueba en el servidor antes de mandar, siempre con los datos de la base y nunca con lo que dice la pantalla:
 *  - la conversación es de WhatsApp oficial (Meta) y la ventana de 24 h está cerrada de verdad;
 *  - la línea es la de la conversación (o la única activa del perfil para esa área), del mismo rubro y activa;
 *  - la plantilla es del rubro, de la cuenta de Meta de esa línea, aprobada, vigente y con solo texto en el cuerpo;
 *  - el contacto no tiene una detención que impida escribirle a mano;
 *  - no salió otra reapertura en este chat en el último minuto (doble clic), con una reserva que se deja ANTES de
 *    llamar a Meta (06/12 · revisión de Ingeniería): dos pedidos casi simultáneos no mandan dos plantillas.
 * Orden (06/12): primero todo lo que puede frenar el envío (detención, plantilla viva en Meta, reserva) y recién
 * después se toma el chat y se pausa el bot. Así, si no sale nada, el chat no queda tomado sin que nadie escriba.
 * Sin tope diario (decisión del dueño, 27/11). Fuera de 8 a 21 avisa, pero sale: la manda una persona.
 * Quién sigue (25/12, plano 04 · 3.6): con «que siga el asistente» el chat se toma igual y se le devuelve recién con el
 * sí de Meta, si nadie lo tomó en el medio y si todavía puede seguirlo. Ante la duda, queda con la persona.
 */
import { createHash } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { agentReadiness, getLine, getProfile, getProfileLines, profileIdForArea, type ProfileLine } from "@/lib/profiles";
import { confirmTemplateLive, lineWabaId, recordTemplateSendError, templateProblems, type CatalogTemplateRow } from "@/lib/plantillas";
import { sendWhatsAppTemplate } from "@/lib/whatsapp/client";
import { classifySendFailure, failureNote } from "@/lib/envios/errores";
import { CODIGO_FRENO_SPAM } from "@/lib/envios/freno-spam";
import { frenarAlEnviar } from "@/lib/whatsapp/freno-spam-servidor";
import { esCrisis } from "@/lib/agentes/crisis-y-enojo";
import { reclamoEnMensaje } from "@/lib/atencion/reclamos";
import { taparDatosPersonales } from "@/lib/bandeja-claude";
import { insertMessageRow } from "@/lib/messaging";
import { contactBlockReason, detencionSinVerificar, manualContactCheck } from "@/lib/detention";
import { decidirSalida, salidaDeConversacion } from "@/lib/wasender/proveedor";
import { reemplazoDeConversacion } from "@/lib/wasender/equivalencias";
import { isContactAllowed } from "@/lib/contacto/reglas";
import { loadContactCalendar } from "@/lib/contacto/calendario";
import type { Area } from "@/lib/supabase/database.types";
import { decidirLineaArchivada } from "@/lib/juridico/linea-unica";
import { AVISO_SALIO_SIN_COMPROBAR } from "@/lib/inbox/ventana-24h";
import type { SourceValues } from "@/lib/plantillas/catalogo";
import {
  ACCION_ENVIADA,
  ACCION_LIBERADA,
  ACCION_RESERVA,
  armarVariables,
  avisoSinConfirmar,
  cuerpoGuardado,
  decidirComposicion,
  enviosSinConfirmar,
  esPlantillaDelRubro,
  fuentesPropuestas,
  ganaLaReserva,
  marcaReapertura,
  nombrePropuesto,
  ordenarAsignacionesParaReabrir,
  ordenarParaReabrir,
  perfilDeArea,
  reaperturaReciente,
  soloFrenanPosteriores,
  HORAS_SIN_CONFIRMAR,
  TEXTO_FRENO_SPAM,
  TEXTO_NO_SALIO,
  type DecisionComposicion,
  type EnvioSinConfirmar,
  type FilaDelRegistro,
  type PedidoReapertura,
} from "@/lib/chat/reapertura";
import { frenarSalida, SalidaFrenadaError } from "@/lib/entorno/salidas";
import { anotar, exigir } from "@/lib/base/resultado";
import { rescatarConversacion } from "@/lib/ai-agent/rescate";
import { DEVUELTO_AL_ASISTENTE } from "@/lib/atencion/chat";
import { getAutomationPause } from "@/lib/automation-pause";
import { puedeSeguirElAsistente, type DecisionAsistente, type QuienSigue } from "@/lib/chat/quien-sigue";
import { setOpportunityState } from "@/lib/opportunities";

export class ReaperturaError extends Error {
  status: number;
  /** La plantilla salió o puede haber salido: la pantalla no ofrece mandarla de nuevo y lee el estado real del chat. */
  incierto: boolean;
  /** No salió, pero el chat se llegó a tomar: puede no haber quedado como estaba y hay que releer quién atiende. */
  releer: boolean;
  constructor(message: string, status = 409, { incierto = false, releer = false } = {}) {
    super(message);
    this.name = "ReaperturaError";
    this.status = status;
    this.incierto = incierto;
    this.releer = releer;
  }
}

export interface OpcionPlantilla {
  id: string;
  nombre: string;
  idioma: string;
  categoria: string | null;
  texto: string;
  asignada: boolean;
  /** Asignada a la línea para «Reapertura» (Plantillas por uso). */
  paraReabrir: boolean;
  /** La elegida a mano para «Reapertura»: viene primera y ya marcada en el diálogo. */
  elegida: boolean;
  variables: { token: string; etiqueta: string; propuesto: string }[];
  vistaPrevia: string;
  /** Lo demás que le llega y no se puede cambiar. */
  encabezado: string | null;
  pie: string | null;
  botones: string[];
  /** Cómo es hoy la plantilla. Vuelve en el pedido: si Meta la cambió desde que se mostró, no sale. */
  huella: string;
}

export interface ContextoReapertura {
  decision: DecisionComposicion;
  linea: { id: string; nombre: string } | null;
  /** Por qué no se puede reabrir (si no se puede). */
  bloqueo: string | null;
  fueraDeHorario: boolean;
  plantillas: OpcionPlantilla[];
  /** ¿Se puede elegir que siga el asistente? `null` si no hay plantilla para mandar. */
  asistente: DecisionAsistente | null;
  /** El último envío que no se sabe si salió. */
  sinConfirmar: EnvioSinConfirmar | null;
  /** Hay uno de menos de un minuto, que todavía puede estar saliendo. */
  enCurso: boolean;
}

interface Conversacion {
  id: string;
  area: Area;
  contact_id: string;
  line_id: string | null;
  canal: string | null;
  nombre: string | null;
  telefono: string | null;
}

async function cargarConversacion(conversationId: string): Promise<Conversacion | null> {
  const s = createAdminClient();
  const { data } = await s
    .from("conversations")
    .select("id, area, contact_id, line_id, channels(type), contacts(full_name, phone)")
    .eq("id", conversationId)
    .maybeSingle();
  if (!data) return null;
  const d: any = data;
  return {
    id: d.id,
    area: d.area,
    contact_id: d.contact_id,
    line_id: d.line_id ?? null,
    canal: d.channels?.type ?? null,
    nombre: d.contacts?.full_name ?? null,
    telefono: d.contacts?.phone ?? null,
  };
}

interface UltimoEntrante {
  fecha: Date | null;
  porLineaArchivada: boolean;
  /** La persona escribió por una línea de Wasender (QR). */
  porQr: boolean;
  /** false = la lectura falló o la hora no se entiende: `fecha` en null no quiere decir que nunca escribió. */
  leido: boolean;
}

async function ultimoEntrante(conversationId: string): Promise<UltimoEntrante> {
  const { data, error } = await createAdminClient()
    .from("messages")
    .select("created_at, metadata")
    .eq("conversation_id", conversationId)
    .eq("direction", "entrante")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const metadata = (data as any)?.metadata ?? null;
  const t = data ? new Date((data as any).created_at) : null;
  const fecha = t && Number.isFinite(t.getTime()) ? t : null;
  return {
    fecha,
    // 06/12: si llegó al línea de Penal (sin uso en Meta), desde Civil solo sale una plantilla.
    porLineaArchivada: !!decidirLineaArchivada(metadata),
    porQr: decidirSalida(data ? { direction: "entrante", metadata } : null, null).proveedor === "wasender",
    leido: !error && (!data || fecha !== null),
  };
}

export interface RevisionTextoLibre {
  /** Por qué no puede salir; null = sale. */
  bloqueo: { code: "ventana_cerrada" | "linea_archivada"; motivo: string } | null;
  /** No se pudo comprobar la ventana: sale igual, y después de enviar se muestra este aviso. */
  aviso: string | null;
}

/**
 * ¿Un chat que no entró por QR sale igual por una línea por QR? Las mismas reglas que `salidaDeConversacion`, sin
 * volver a leer el último mensaje de la persona, que acá ya se tiene. Una lectura fallida lanza.
 */
async function saleIgualPorQr(conversationId: string, nuncaEscribio: boolean): Promise<boolean> {
  if (nuncaEscribio) {
    const { data, error } = await createAdminClient()
      .from("messages")
      .select("direction, metadata")
      .eq("conversation_id", conversationId)
      .eq("direction", "saliente")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    if (decidirSalida(null, data as Parameters<typeof decidirSalida>[1]).proveedor === "wasender") return true;
  }
  return !!(await reemplazoDeConversacion(conversationId));
}

/**
 * ¿Puede salir el texto o el archivo que manda una persona del panel? Lo usan la ruta del envío manual y la respuesta
 * que propone Jarvis y confirma el dueño (los bots, las campañas y los avisos van directo a `sendOutboundMessage`).
 *  - 06/12: si la persona le escribió al línea de Penal (sin uso en Meta), no.
 *  - 25/12: en la línea oficial de Meta con la ventana de 24 h cerrada, tampoco: solo una plantilla.
 *  - Por QR, Instagram y Facebook, sin cambios. Si falló alguna lectura (el chat, la hora de su último mensaje o la línea
 *    por la que sale), no se frena con un dato que no se tiene: sale y se avisa. El freno de Penal sí queda: ese dato se tiene.
 */
export async function revisarTextoLibre(conversationId: string, ahora = new Date()): Promise<RevisionTextoLibre> {
  const libre: RevisionTextoLibre = { bloqueo: null, aviso: null };
  const sinComprobar: RevisionTextoLibre = { bloqueo: null, aviso: AVISO_SALIO_SIN_COMPROBAR };
  const c = await cargarConversacion(conversationId);
  if (!c) return sinComprobar;
  if (c.canal !== "whatsapp") return libre;
  const entrante = await ultimoEntrante(conversationId);
  if (entrante.porQr) return libre;
  const decision = decidirComposicion({ ultimoEntrante: entrante.fecha, ahora, canal: c.canal, proveedor: "meta", llegoPorLineaArchivada: entrante.porLineaArchivada });
  if (decision.modo === "texto_libre") return libre;
  try {
    if (await saleIgualPorQr(conversationId, entrante.leido && !entrante.fecha)) return libre;
  } catch (err) {
    // Que escribió al número de Penal ya se sabe: no poder leer si la línea pasó a una por QR no suelta ese freno.
    if (entrante.porLineaArchivada && entrante.leido) {
      console.error("[chat] No se pudo comprobar por qué línea sale; sigue el freno de la línea de Penal:", err);
      return { bloqueo: { code: "linea_archivada", motivo: decision.motivo }, aviso: null };
    }
    console.error("[chat] No se pudo comprobar por qué línea sale; el texto no se frena:", err);
    return sinComprobar;
  }
  if (!entrante.leido) return sinComprobar;
  return { bloqueo: { code: entrante.porLineaArchivada ? "linea_archivada" : "ventana_cerrada", motivo: decision.motivo }, aviso: null };
}

/** La línea por la que sale, con las mismas reglas que el seguimiento: nunca se cambia de número ni de rubro. */
async function lineaDeLaConversacion(c: Conversacion): Promise<{ ok: true; line: ProfileLine } | { ok: false; motivo: string }> {
  const rubroId = profileIdForArea(c.area);
  if (!rubroId) return { ok: false, motivo: "La conversación no tiene un perfil reconocido." };
  if (c.line_id) {
    const line = await getLine(c.line_id);
    if (!line) return { ok: false, motivo: "La línea de esta conversación ya no existe." };
    if (line.rubro_id !== rubroId || line.area !== c.area) return { ok: false, motivo: `La conversación está asociada a una línea de otro perfil («${line.label}»): no se envía.` };
    if (!line.active) return { ok: false, motivo: `La línea de esta conversación («${line.label}») está desactivada: no se cambia de número.` };
    return { ok: true, line };
  }
  const opciones = (await getProfileLines(rubroId, true)).filter((l) => l.area === c.area && l.answers_with_agent);
  if (opciones.length === 1) return { ok: true, line: opciones[0] };
  return {
    ok: false,
    motivo: opciones.length === 0 ? "No hay una línea activa del perfil para esta conversación." : "Hay más de una línea posible: asignale su línea a la conversación antes.",
  };
}

async function valoresDelPerfil(c: Conversacion): Promise<SourceValues> {
  const perfil = await getProfile(profileIdForArea(c.area)!);
  return {
    "contacto.nombre": nombrePropuesto(c.nombre),
    "perfil.presentacion": (perfil as any)?.agent_presentation_name?.trim() ?? "",
    "perfil.marca": (perfil as any)?.brand_name?.trim() ?? "",
  };
}

/** Atención que se le devuelve al asistente; «ia» ya es suya. */
const ESPERA_PERSONA = ["requiere_humano", "humano_en_curso"];

/** Reclamos y crisis: con una abierta, el asistente no sigue. */
export const INCIDENCIAS_QUE_FRENAN = ["amenaza_legal", "queja_cliente_captado", "crisis"];
const incidenciasQueFrenan = (contactId: string) =>
  (createAdminClient().from("incidences") as any).select("id").eq("contact_id", contactId).eq("status", "abierta").in("kind", INCIDENCIAS_QUE_FRENAN).limit(1);
/** La oportunidad que mira la recepción (`ensureOpportunity`): la más nueva del contacto. */
const oportunidadDe = (contactId: string) =>
  createAdminClient().from("opportunities").select("id, capture_state, attention_state").eq("contact_id", contactId).order("created_at", { ascending: false }).limit(1).maybeSingle();
type OportunidadDelChat = { id: string; capture_state: string | null; attention_state: string | null };

interface SituacionLeida {
  asistente: DecisionAsistente;
  oportunidadId: string | null;
  atencion: string | null;
  captado: boolean;
}

/** Los datos de `puedeSeguirElAsistente`, leídos de la base. Lo que no se pudo leer va en `null`, y así no se ofrece. */
async function situacionDelAsistente(c: Conversacion, line: ProfileLine): Promise<SituacionLeida> {
  const s = createAdminClient();
  const leer = async <T>(que: string, pedir: PromiseLike<{ data: unknown; error: any }>): Promise<{ dato: T | null } | null> => {
    try {
      return { dato: exigir(await pedir, que) as T | null };
    } catch (err) {
      console.error("[chat] No se pudo comprobar si puede seguir el asistente:", err);
      return null;
    }
  };
  const [opp, venta, incidencias, agente, rubro, preparado, pausa, freno] = await Promise.all([
    leer<OportunidadDelChat>("la oportunidad", oportunidadDe(c.contact_id)),
    c.area === "marketing" ? leer<{ sale_stage: string | null }>("la etapa de venta", s.from("marketing_leads").select("sale_stage").eq("contact_id", c.contact_id).maybeSingle()) : null,
    leer<unknown[]>("los reclamos abiertos", incidenciasQueFrenan(c.contact_id)),
    leer<{ active: boolean }>("el asistente del negocio", s.from("ai_agents").select("active").eq("area", c.area).maybeSingle()),
    leer<{ inbound_24h_enabled?: boolean | null }>("el negocio", s.from("rubros").select("*").eq("id", profileIdForArea(c.area)!).maybeSingle()),
    agentReadiness(c.area).catch(() => null),
    getAutomationPause(),
    contactBlockReason(c.contact_id).catch(() => undefined),
  ]);
  const asistente = puedeSeguirElAsistente({
    area: c.area,
    captado: opp && opp.dato?.capture_state === "captado",
    etapaVenta: venta?.dato?.sale_stage ?? null,
    detenido: freno === undefined || detencionSinVerificar(freno) ? null : !!freno,
    incidenciaAbierta: incidencias && (incidencias.dato ?? []).length > 0,
    // `agentReadiness` no distingue «falta configurar» de «no se pudo leer»: si el negocio no se leyó, no se afirma nada.
    asistenteListo: agente && rubro?.dato && preparado ? agente.dato?.active === true && preparado.ready : null,
    respuestasEnPausa: pausa.readError ? null : pausa.aiRepliesPaused,
    lineaConAsistente: line.answers_with_agent === true,
    atiende24h: rubro?.dato ? rubro.dato.inbound_24h_enabled === true : null,
  });
  return { asistente, oportunidadId: opp?.dato?.id ?? null, atencion: opp?.dato?.attention_state ?? null, captado: opp?.dato?.capture_state === "captado" };
}

type Candidata = { nombre: string; tpl: CatalogTemplateRow; fuentes: string[] | null; asignada: boolean; paraReabrir: boolean; elegida: boolean };

/**
 * Plantillas que se pueden usar en esta línea: las asignadas a la línea y las aprobadas del rubro en su cuenta de Meta.
 * 06/12: la fila «Reapertura» de «Plantillas por uso» manda el orden: primero la elegida para reabrir, después las
 * otras asignadas a «Reapertura», las asignadas para otro uso y al final las demás del rubro.
 */
async function plantillasDeLaLinea(line: ProfileLine, area: Area): Promise<Candidata[]> {
  const s = createAdminClient();
  const waba = lineWabaId(line.credential_key);
  const perfil = perfilDeArea(area);
  const [{ data: asignaciones }, { data: delWaba }] = await Promise.all([
    // «*» para traer `purpose` y `preferida` (0665) sin romper si la migración todavía no se aplicó.
    s.from("template_assignments").select("*, template:whatsapp_templates(*)").eq("line_id", line.id).eq("active", true),
    waba
      ? s.from("whatsapp_templates").select("*").eq("waba_id", waba).eq("status", "APPROVED").is("missing_since", null).order("name").limit(200)
      : Promise.resolve({ data: [] as any[] }),
  ]);
  const ordenadas = ordenarAsignacionesParaReabrir(((asignaciones ?? []) as any[]).map((a) => ({ ...a, purpose: String(a.purpose ?? "") })));
  const porTemplate = new Map<string, any[]>();
  for (const a of ordenadas) {
    const tpl = a.template as CatalogTemplateRow | null;
    if (!tpl) continue;
    porTemplate.set(tpl.id, [...(porTemplate.get(tpl.id) ?? []), a]);
  }
  const porId = new Map<string, Candidata>();
  for (const lista of porTemplate.values()) {
    const tpl = lista[0].template as CatalogTemplateRow;
    // Las fuentes de la asignación que más importa (la de «Reapertura» si la hay).
    const fuentes = Array.isArray(lista[0].variable_sources) ? (lista[0].variable_sources as string[]) : null;
    porId.set(tpl.id, { nombre: tpl.name, tpl, fuentes, ...marcaReapertura(lista) });
  }
  for (const tpl of (delWaba ?? []) as CatalogTemplateRow[]) {
    if (!porId.has(tpl.id)) porId.set(tpl.id, { nombre: tpl.name, tpl, fuentes: null, asignada: false, paraReabrir: false, elegida: false });
  }
  return ordenarParaReabrir(
    [...porId.values()].filter(
      (x) =>
        esPlantillaDelRubro(x.tpl.name, perfil, x.asignada) &&
        templateProblems(x.tpl, waba).length === 0 &&
        x.tpl.variables?.bodyText &&
        // Con un documento en el encabezado Meta la rechaza: desde acá no se adjunta nada.
        (!x.tpl.variables.header || x.tpl.variables.header.format === "TEXT")
    )
  );
}

/** Todo lo que recibe la persona. Los ejemplos no: son para la revisión de Meta y traen enlaces que cambian solos. */
function huellaDe(components: unknown): string {
  if (!Array.isArray(components) || !components.length) return ""; // fila vieja del catálogo: no hay contra qué comparar
  const enOrden = (v: unknown): unknown =>
    Array.isArray(v)
      ? v.map(enOrden)
      : v && typeof v === "object"
      ? Object.fromEntries(Object.entries(v).filter(([k]) => k !== "example").sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, enOrden(x)]))
      : v;
  return createHash("sha256").update(JSON.stringify(enOrden(components))).digest("hex").slice(0, 32);
}

function opcion(x: Candidata, datos: SourceValues): OpcionPlantilla {
  const fuentes = fuentesPropuestas(x.tpl.variables.bodyVariables.length, x.fuentes, x.nombre);
  const armado = armarVariables(x.tpl.variables, fuentes, datos);
  return {
    id: x.tpl.id,
    nombre: x.tpl.name,
    idioma: x.tpl.language,
    categoria: x.tpl.category,
    texto: x.tpl.variables.bodyText ?? "",
    asignada: x.asignada,
    paraReabrir: x.paraReabrir,
    elegida: x.elegida,
    variables: armado.variables.map((v) => ({ token: v.token, etiqueta: v.etiqueta, propuesto: v.valor })),
    vistaPrevia: armado.vistaPrevia,
    encabezado: x.tpl.variables.header?.text ?? null,
    pie: x.tpl.variables.footer ?? null,
    botones: (x.tpl.variables.buttons ?? []).flatMap((b) => b.text ?? []),
    huella: huellaDe(x.tpl.components),
  };
}

/** Lo que quedó sin confirmar en este chat. Si no se puede leer, lanza: callarlo sería decir que no hay nada en duda. */
async function leerSinConfirmar(conversationId: string, ahora: Date): Promise<{ sinConfirmar: EnvioSinConfirmar | null; enCurso: boolean }> {
  const s = createAdminClient();
  const [registro, ultimo] = await Promise.all([
    (s.from("ops_change_log" as any) as any)
      .select("id, at, action, after")
      .eq("target", destinoReserva(conversationId))
      .in("action", [ACCION_RESERVA, ACCION_LIBERADA, ACCION_ENVIADA])
      .gte("at", new Date(ahora.getTime() - HORAS_SIN_CONFIRMAR * 3_600_000).toISOString())
      .order("id", { ascending: false })
      .limit(500),
    (s.from("messages") as any).select("metadata").eq("conversation_id", conversationId).eq("direction", "saliente").contains("metadata", { reapertura: true }).order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const filas = (exigir(registro, "reapertura: leer el registro de envíos") ?? []) as FilaDelRegistro[];
  const guardado = exigir(ultimo, "reapertura: leer la última plantilla") as { metadata: { reserva?: number } | null } | null;
  return enviosSinConfirmar(filas, Number(guardado?.metadata?.reserva) || null, ahora);
}

/** Qué ve la pantalla: si hace falta plantilla, por qué línea sale y qué plantillas hay. */
export async function contextoDeReapertura(conversationId: string, ahora = new Date()): Promise<ContextoReapertura | null> {
  const c = await cargarConversacion(conversationId);
  if (!c) return null;
  const salida = c.canal === "whatsapp" ? await salidaDeConversacion(conversationId) : null;
  const entrante = await ultimoEntrante(conversationId);
  const decision = decidirComposicion({ ultimoEntrante: entrante.fecha, ahora, canal: c.canal, proveedor: salida?.proveedor ?? null, llegoPorLineaArchivada: entrante.porLineaArchivada });
  const { calendar } = await loadContactCalendar(ahora);
  const fueraDeHorario = !isContactAllowed(ahora, calendar);
  if (decision.modo !== "plantilla") return { decision, linea: null, bloqueo: null, fueraDeHorario, plantillas: [], asistente: null, sinConfirmar: null, enCurso: false };
  const duda = await leerSinConfirmar(conversationId, ahora);
  const linea = await lineaDeLaConversacion(c);
  if (!linea.ok) return { decision, linea: null, bloqueo: linea.motivo, fueraDeHorario, plantillas: [], asistente: null, ...duda };
  const [candidatas, datos, situacion] = await Promise.all([plantillasDeLaLinea(linea.line, c.area), valoresDelPerfil(c), situacionDelAsistente(c, linea.line)]);
  return {
    decision,
    linea: { id: linea.line.id, nombre: linea.line.label },
    bloqueo: candidatas.length ? null : "No hay plantillas aprobadas de este perfil en la cuenta de Meta de la línea. Cargalas o sincronizalas en Configuración → Plantillas.",
    fueraDeHorario,
    plantillas: candidatas.map((x) => opcion(x, datos)),
    asistente: situacion.asistente,
    ...duda,
  };
}

/** Destino de la reserva en el registro (sin datos personales: solo el id del chat). */
const destinoReserva = (conversationId: string) => `conversations:${conversationId}`;

/**
 * Deja la reserva en el registro y lee las del chat. Devuelve su id si este pedido puede mandar, o null si hay otra
 * vigente (y en ese caso libera la propia). Si no se puede reservar, no sale nada.
 */
async function reservarEnvio(conversationId: string, plantilla: string, lineaId: string, ahora: Date): Promise<number | string | null> {
  const s = createAdminClient();
  const log = () => s.from("ops_change_log" as any) as any;
  const { data: mia, error } = await log()
    .insert({ actor: "panel", action: ACCION_RESERVA, target: destinoReserva(conversationId), before: null, after: { plantilla, linea: lineaId } })
    .select("id")
    .single();
  if (error || !mia?.id) throw new ReaperturaError("No se pudo preparar el envío. Probá de nuevo en un momento.", 502);
  const desde = new Date(ahora.getTime() - 2 * 60_000).toISOString();
  // 25/12: dos clics que se cruzan mandan una, no ninguna. El que llegó después se retira; el primero espera a que se retire.
  for (let vuelta = 0; ; vuelta++) {
    const { data: registro, error: lecturaError } = await log()
      .select("id, at, action, after")
      .eq("target", destinoReserva(conversationId))
      .in("action", [ACCION_RESERVA, ACCION_LIBERADA])
      .gte("at", desde)
      .order("id", { ascending: true })
      .limit(200);
    if (lecturaError) {
      await liberarReserva(conversationId, mia.id, "no se pudo leer el registro");
      throw new ReaperturaError("No se pudo preparar el envío. Probá de nuevo en un momento.", 502);
    }
    const filas = (registro ?? []) as { id: number | string; at: string | null; action: string; after: any }[];
    const reservas = filas.filter((f) => f.action === ACCION_RESERVA).map((f) => ({ id: f.id, at: f.at }));
    const liberadas = filas.filter((f) => f.action === ACCION_LIBERADA && f.after?.reserva != null).map((f) => f.after.reserva as number | string);
    if (ganaLaReserva(mia.id, reservas, liberadas, ahora)) return mia.id;
    if (vuelta === 5 || !soloFrenanPosteriores(mia.id, reservas, liberadas, ahora)) break;
    await new Promise((seguir) => setTimeout(seguir, 200));
  }
  await liberarReserva(conversationId, mia.id, "otro envío en curso");
  return null;
}

type EstadoBot = { ai_enabled: boolean; status: string | null; human_takeover_at: string | null };

/** Quién tiene el chat (null si no se pudo leer). */
async function estadoDelBot(conversationId: string): Promise<EstadoBot | null> {
  try {
    const { data, error } = await (createAdminClient().from("conversations") as any)
      .select("ai_enabled, status, human_takeover_at")
      .eq("id", conversationId)
      .maybeSingle();
    if (error || !data) return null;
    return { ai_enabled: Boolean(data.ai_enabled), status: data.status ?? null, human_takeover_at: data.human_takeover_at ?? null };
  } catch {
    return null;
  }
}

/** Cómo estaba el chat antes de tomarlo y con qué hora se tomó: es lo que hace falta para devolverlo. */
interface Toma {
  previo: EstadoBot;
  /** Generada acá: si en el chat hay otra, alguien lo volvió a tomar. */
  hora: string;
  /** Su último mensaje cuando empezó el envío. */
  desde: Date | null;
  /** `undefined`: no se pudo leer. */
  atencion: string | null | undefined;
}

/** Con microsegundos al azar, que la base guarda: dos tomas del mismo milisegundo no se confunden. */
const horaPropia = () => new Date().toISOString().replace("Z", `${String(Math.floor(Math.random() * 1000)).padStart(3, "0")}+00:00`);

/**
 * Toma el chat para la persona. Escribe lo mismo que `claim_manual_send` (0116): apaga el asistente, anula el acuse
 * pendiente y pasa por el mismo candado de la fila, así que tampoco puede salir una respuesta encima (`claim_ai_send`
 * espera ese candado y después la encuentra apagada). Dos diferencias, que la función no permite: la hora es la nuestra
 * y solo toma si el chat sigue como se leyó. `false`: alguien lo tocó en el medio y no se tomó.
 */
async function tomarChat(conversationId: string, { previo, hora }: Toma): Promise<boolean> {
  let q = (createAdminClient().from("conversations") as any)
    .update({ ai_enabled: false, status: "requiere_atencion_humana", ai_ack_token: null, ai_ack_expires_at: null, human_takeover_at: hora })
    .eq("id", conversationId)
    .eq("ai_enabled", previo.ai_enabled);
  q = previo.status === null ? q.is("status", null) : q.eq("status", previo.status);
  q = previo.human_takeover_at === null ? q.is("human_takeover_at", null) : q.eq("human_takeover_at", previo.human_takeover_at);
  return (exigir(await q.select("id"), "reapertura: tomar el chat") as unknown[]).length > 0;
}

/** ¿Escribió algo que tiene que ver una persona? Se mira el texto porque la recepción tarda en dejarlo anotado. */
async function escribioAlgoGrave({ id: conversationId, area }: Conversacion, desde: Date | null, captado: boolean): Promise<boolean> {
  // La misma regla que la recepción: en Jurídico «los voy a denunciar» suele ser contra otro.
  const juridico = perfilDeArea(area) === "juridico";
  let q = createAdminClient().from("messages").select("body").eq("conversation_id", conversationId).eq("direction", "entrante");
  // Un milisegundo más: `Date` corta los microsegundos y, si no, volvería a entrar ese mismo mensaje.
  if (desde) q = q.gte("created_at", new Date(desde.getTime() + 1).toISOString());
  const nuevos = exigir(await q.order("created_at", { ascending: false }).limit(20), "reapertura: leer lo que escribió") as { body: string | null }[];
  return nuevos.some((m) => esCrisis(m.body) || !!reclamoEnMensaje(m.body, { captado, juridico }));
}

/**
 * ¿Mientras salía pasó algo por lo que el chat tiene que quedar con una persona? Reclamo, crisis o un pedido de atención.
 * Hace falta leerlo: esas pausas apagan el asistente sin cambiar la hora de la toma. Si no se puede leer, sí.
 */
async function quedaConUnaPersona(c: Conversacion, toma: Toma): Promise<boolean> {
  try {
    const [opp, incidencias] = await Promise.all([oportunidadDe(c.contact_id), incidenciasQueFrenan(c.contact_id)]);
    const o = exigir(opp, "reapertura: releer la atención") as OportunidadDelChat | null;
    const atencion = o?.attention_state ?? null;
    if ((exigir(incidencias, "reapertura: releer los reclamos") as unknown[]).length) return true;
    if (ESPERA_PERSONA.includes(atencion ?? "") && atencion !== toma.atencion) return true;
    return await escribioAlgoGrave(c, toma.desde, o?.capture_state === "captado");
  } catch (err) {
    console.error("[chat] No se pudo comprobar si el chat se puede devolver; queda con la persona:", err);
    return true;
  }
}

/**
 * Si no salió nada después de tomar el chat, lo devuelve como estaba: también si ya estaba apagado, porque la hora de la
 * toma dice si lo tiene una persona. Nunca pisa una decisión nueva: ni otra toma, ni un reclamo o una crisis que entraron
 * en el medio (25/12).
 */
async function devolverBot(c: Conversacion, toma: Toma): Promise<void> {
  if (await quedaConUnaPersona(c, toma)) return;
  const { ai_enabled, status, human_takeover_at } = toma.previo;
  await anotar(
    (createAdminClient().from("conversations") as any).update({ ai_enabled, status, human_takeover_at }).eq("id", c.id).eq("ai_enabled", false).eq("human_takeover_at", toma.hora),
    "reapertura: dejar el chat como estaba"
  );
}

/**
 * Con el sí de Meta, le devuelve el chat al asistente. `null`: queda con la persona, porque alguien lo tomó mientras
 * salía, porque ya no lo puede seguir (pidió la baja, reclamó) o porque la base no lo guardó.
 * El chat va con una sola actualización condicionada a nuestra toma (no con `cambiarAtencionDelChat`, que no compara):
 * si él escribió mientras salía la plantilla, el asistente no se le enciende encima.
 */
async function devolverAlAsistente(c: Conversacion, line: ProfileLine, toma: Toma, antes: SituacionLeida): Promise<{ encendidoEn: Date } | null> {
  const s = createAdminClient();
  const ahora = await situacionDelAsistente(c, line);
  const espera = ESPERA_PERSONA.includes(ahora.atencion ?? "");
  // Pidió una persona mientras salía la plantilla: la elección ya no vale.
  if (!ahora.asistente.puede || (espera && ahora.atencion !== antes.atencion)) return null;
  try {
    // `puedeSeguir` ya frena a un captado, salvo la venta de Marketing: ahí una queja también es de una persona.
    if (await escribioAlgoGrave(c, toma.desde, ahora.captado)) return null;
  } catch (err) {
    console.error("[chat] No se pudo leer lo que escribió; el chat queda con la persona:", err);
    return null;
  }
  const atencion = (value: string, reason: string) =>
    setOpportunityState({ opportunityId: ahora.oportunidadId!, dimension: "atencion", field: "attention_state", value, actor: "operador", reason });
  try {
    if (espera) await atencion("ia", "Reabrió el chat con una plantilla y eligió que siga el asistente");
  } catch (err) {
    console.error("[chat] No se pudo devolver la atención al asistente:", err);
    return null;
  }
  // La hora se toma antes de encender: lo que figure antes de esta hora entró con el chat tomado y la recepción no lo
  // contesta. Al revés, un mensaje del instante exacto podría tener dos contestaciones.
  const encendidoEn = new Date();
  try {
    const encendido = exigir(
      await (s.from("conversations") as any)
        .update({ ...DEVUELTO_AL_ASISTENTE, status: "en_conversacion" })
        .eq("id", c.id)
        .eq("ai_enabled", false)
        .eq("human_takeover_at", toma.hora)
        .select("id"),
      "reapertura: devolver el chat al asistente"
    ) as unknown[];
    if (encendido.length) return { encendidoEn };
  } catch (err) {
    console.error("[chat] No se pudo devolver el chat al asistente:", err);
  }
  if (espera) await atencion(ahora.atencion!, "El chat quedó con una persona").catch((err) => console.error("[chat] No se pudo reponer la atención:", err));
  return null;
}

/**
 * Si contestó mientras salía la plantilla, su mensaje entró con el chat tomado y la recepción no lo atiende: lo contesta
 * el asistente ahora, con las compuertas de siempre. Lo que entra después de encenderlo es de la recepción.
 */
async function contestarLoQueEntro(conversationId: string, encendidoEn: Date): Promise<void> {
  try {
    const u = exigir(
      await createAdminClient().from("messages").select("direction, created_at").eq("conversation_id", conversationId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
      "reapertura: mirar si contestó"
    ) as { direction: string; created_at: string } | null;
    if (u?.direction !== "entrante" || Date.parse(u.created_at) >= encendidoEn.getTime()) return;
    await rescatarConversacion(conversationId, new Date(), { minMin: 0, maxMin: 23 * 60 });
  } catch (err) {
    // La plantilla ya salió: esto no cambia el resultado. Si quedó sin contestar, lo retoma el latido o pasa a una persona.
    console.error("[chat] No se pudo contestar lo que entró durante el envío:", err);
  }
}

/** Libera una reserva cuando es seguro que no salió nada (el registro no se borra: se agrega la liberación). */
async function liberarReserva(conversationId: string, reserva: number | string, motivo: string): Promise<void> {
  await anotar(
    (createAdminClient().from("ops_change_log" as any) as any).insert({ actor: "panel", action: ACCION_LIBERADA, target: destinoReserva(conversationId), before: null, after: { reserva, motivo } }),
    "reapertura: liberar la reserva"
  );
}

/** Lo que dice `confirmTemplateLive` cuando no puede preguntar viene con nombres de variables y la respuesta de Meta. */
function motivoDePlantilla(mensaje: string | null): string {
  if (!mensaje) return "La plantilla ya no está aprobada en Meta.";
  if (!/^(No se pudo confirmar en Meta|Falta )/.test(mensaje)) return `No se envió. ${mensaje}.`;
  console.error("[chat] No se pudo comprobar la plantilla:", taparDatosPersonales(mensaje));
  return mensaje.startsWith("Falta ")
    ? "No se envió: a esta línea le falta la conexión con Meta. Revisala en Configuración."
    : "No se envió: Meta no contestó al comprobar la plantilla. Probá de nuevo en unos minutos.";
}

export interface ResultadoReapertura {
  /** El texto que quedó en el chat. */
  texto: string;
  fueraDeHorario: boolean;
  /** Con quién quedó el chat de verdad. */
  quienSigue: QuienSigue;
  /** Si no quedó con quien se eligió. */
  aviso: string | null;
}

const AVISO_QUEDO_CON_VOS = "Salió, pero el chat quedó con vos.";

/** Manda la plantilla elegida y deja el chat con quien se eligió. Solo lanza `ReaperturaError`, con un texto para la persona. */
export async function enviarReapertura(conversationId: string, pedido: PedidoReapertura, ahora = new Date()): Promise<ResultadoReapertura> {
  const marca = { llamoAMeta: false };
  try {
    return await enviarPlantilla(conversationId, pedido, ahora, marca);
  } catch (err) {
    if (err instanceof ReaperturaError) throw err;
    console.error("[chat] Falla inesperada al reabrir con plantilla:", taparDatosPersonales(String((err as Error)?.message ?? err)));
    if (marca.llamoAMeta) throw new ReaperturaError(avisoSinConfirmar(new Date(), new Date()), 502, { incierto: true });
    throw new ReaperturaError("No se envió. Probá de nuevo en un momento.", 502, { releer: true });
  }
}

async function enviarPlantilla(conversationId: string, pedido: PedidoReapertura, ahora: Date, marca: { llamoAMeta: boolean }): Promise<ResultadoReapertura> {
  const eleccion: QuienSigue = pedido.quienSigue ?? "persona";
  const freno = frenarSalida("whatsapp", conversationId);
  if (freno) throw new ReaperturaError(freno.mensaje, 409);
  const s = createAdminClient();
  const c = await cargarConversacion(conversationId);
  if (!c) throw new ReaperturaError("No se encontró la conversación.", 404);
  if (c.canal !== "whatsapp") throw new ReaperturaError("Solo se puede reabrir con plantilla un chat de WhatsApp.");
  if (!c.telefono) throw new ReaperturaError("El contacto no tiene teléfono cargado.");
  const salida = await salidaDeConversacion(conversationId);
  const entrante = await ultimoEntrante(conversationId);
  const decision = decidirComposicion({ ultimoEntrante: entrante.fecha, ahora, canal: c.canal, proveedor: salida.proveedor, llegoPorLineaArchivada: entrante.porLineaArchivada });
  if (decision.modo !== "plantilla") {
    throw new ReaperturaError(
      decision.modo === "texto_libre" ? "La ventana de 24 h está abierta (o es una línea por QR): escribile directo desde el chat." : decision.motivo
    );
  }

  const linea = await lineaDeLaConversacion(c);
  if (!linea.ok) throw new ReaperturaError(linea.motivo);
  const line = linea.line;

  // La plantilla tiene que estar entre las de esta línea y este rubro (nunca una de otro perfil).
  const candidatas = await plantillasDeLaLinea(line, c.area);
  const elegida = candidatas.find((x) => x.tpl.id === pedido.templateId);
  if (!elegida) throw new ReaperturaError("Esa plantilla no está disponible para esta línea o es de otro perfil.");

  const datos = await valoresDelPerfil(c);
  const fuentes = fuentesPropuestas(elegida.tpl.variables.bodyVariables.length, elegida.fuentes, elegida.nombre);
  const armado = armarVariables(elegida.tpl.variables, fuentes, datos, pedido.valores);
  if (!armado.parametros) throw new ReaperturaError(`Completá ${armado.faltan.join(", ")} antes de enviar.`, 400);

  // Doble clic: una sola reapertura por minuto en el mismo chat (lo ya guardado en el chat).
  const { data: previa } = await (s.from("messages") as any)
    .select("created_at")
    .eq("conversation_id", conversationId)
    .eq("direction", "saliente")
    .contains("metadata", { reapertura: true })
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (reaperturaReciente(previa?.created_at ? new Date(previa.created_at) : null, ahora)) {
    throw new ReaperturaError("Ya salió una plantilla en este chat hace menos de un minuto.", 429);
  }

  // El asistente se vuelve a comprobar acá: la pantalla pudo quedar abierta o el pedido venir armado a mano.
  const situacion = eleccion === "asistente" ? await situacionDelAsistente(c, line) : null;
  if (situacion && !situacion.asistente.puede) throw new ReaperturaError(`No se envió. ${situacion.asistente.texto}.`);

  // Lo que puede frenar el envío va ANTES de tomar el chat: si no sale nada, el bot sigue como estaba.
  const antes = await manualContactCheck(c.contact_id, conversationId);
  if (!antes.allowed) throw new ReaperturaError(antes.reason ?? "Contacto detenido: no se le puede escribir.");
  // Meta al momento de enviar: si la plantilla cambió o ya no está, no sale.
  const viva = await confirmTemplateLive(elegida.tpl.id, line);
  if (!viva.ok) throw new ReaperturaError(motivoDePlantilla(viva.message));
  // Esa comprobación actualiza el catálogo: se compara con lo que la persona vio, que puede ser de hace horas.
  const { data: deHoy, error: catalogoError } = await s.from("whatsapp_templates").select("components").eq("id", elegida.tpl.id).maybeSingle();
  if (catalogoError || !deHoy) throw new ReaperturaError("No se envió: no se pudo comprobar la plantilla. Probá de nuevo en un momento.", 502);
  const vista = pedido.huella ?? huellaDe(elegida.tpl.components);
  if (vista && huellaDe((deHoy as any).components) !== vista) {
    throw new ReaperturaError("La plantilla cambió en Meta. Revisala y mandala de nuevo.");
  }

  // Reserva antes de llamar a Meta: si hay otro envío en curso o reciente en este chat, este no sale.
  const reserva = await reservarEnvio(conversationId, elegida.tpl.name, line.id, ahora);
  if (reserva === null) {
    throw new ReaperturaError("Hace menos de un minuto ya se mandó una plantilla en este chat. Esperá un minuto antes de mandar otra.", 429);
  }

  // Igual que un mensaje a mano: la persona toma el chat y se respeta la detención (otra vez, por si cambió recién).
  // Antes de tomar el chat se guarda cómo estaba el bot, para devolverlo así si al final no sale nada.
  const [previo, opp] = await Promise.all([estadoDelBot(conversationId), oportunidadDe(c.contact_id)]);
  if (!previo) {
    await liberarReserva(conversationId, reserva, "no se pudo leer el chat");
    throw new ReaperturaError("No se envió: no se pudo leer el chat. Probá de nuevo en un momento.", 502);
  }
  const toma: Toma = { previo, hora: horaPropia(), desde: entrante.fecha, atencion: opp.error ? undefined : (opp.data as OportunidadDelChat | null)?.attention_state ?? null };
  let tomado: boolean;
  try {
    tomado = await tomarChat(conversationId, toma);
  } catch (err) {
    // La toma pudo haber quedado guardada aunque la respuesta se haya perdido: se intenta deshacer y la pantalla relee.
    console.error("[chat] No se pudo tomar el chat antes de enviar:", err);
    await devolverBot(c, toma);
    await liberarReserva(conversationId, reserva, "no se pudo tomar el chat");
    throw new ReaperturaError("No se envió: no se pudo pausar el asistente. Probá de nuevo en un momento.", 502, { releer: true });
  }
  if (!tomado) {
    await liberarReserva(conversationId, reserva, "el chat cambió de manos");
    throw new ReaperturaError("No se envió: el chat cambió recién. Miralo y volvé a probar.", 409, { releer: true });
  }
  // La hora de la plantilla es de antes de llamar a Meta y de la última mirada al chat (25/12): lo que la persona escriba
  // desde acá queda siempre después de la plantilla, y no parece contestado.
  const enviadoEn = new Date().toISOString();
  const recien = await ultimoEntrante(conversationId);
  const sigueCerrada =
    recien.leido &&
    decidirComposicion({ ultimoEntrante: recien.fecha, ahora: new Date(enviadoEn), canal: c.canal, proveedor: recien.porQr ? "wasender" : salida.proveedor, llegoPorLineaArchivada: recien.porLineaArchivada }).modo === "plantilla";
  if (!sigueCerrada) {
    await devolverBot(c, toma);
    await liberarReserva(conversationId, reserva, "la ventana ya no está cerrada");
    throw recien.leido
      ? new ReaperturaError("No se envió: te acaba de escribir. Ya le podés contestar desde el chat.", 409, { releer: true })
      : new ReaperturaError("No se envió: no se pudo leer el chat. Probá de nuevo en un momento.", 502, { releer: true });
  }
  let check: Awaited<ReturnType<typeof manualContactCheck>>;
  try {
    check = await manualContactCheck(c.contact_id, conversationId);
  } catch (err) {
    await devolverBot(c, toma);
    await liberarReserva(conversationId, reserva, "no se pudo comprobar la detención");
    console.error("[chat] No se pudo comprobar la detención antes de enviar:", err);
    throw new ReaperturaError("No se envió: no se pudo comprobar si se le puede escribir. Probá de nuevo en un momento.", 502, { releer: true });
  }
  if (!check.allowed) {
    await devolverBot(c, toma);
    await liberarReserva(conversationId, reserva, "contacto detenido");
    throw new ReaperturaError(check.reason ?? "Contacto detenido: no se le puede escribir.", 409, { releer: true });
  }

  let externalId: string | null = null;
  marca.llamoAMeta = true;
  try {
    const r: any = await sendWhatsAppTemplate(c.area, c.telefono, elegida.tpl.name, elegida.tpl.language, armado.parametros, { credentialKey: line.credential_key });
    externalId = r?.messages?.[0]?.id ?? null;
  } catch (err) {
    const f = classifySendFailure(err);
    const nota = failureNote(f);
    if (f.kind === "plantilla" || f.kind === "cuenta") await recordTemplateSendError(elegida.tpl.id, nota);
    // 26/12: el 131048 es de la línea, salga por donde salga: se pausan sus campañas.
    if (f.code === CODIGO_FRENO_SPAM) await frenarAlEnviar(line.id, s);
    console.error(`[chat] Reapertura con «${elegida.tpl.name}»: ${taparDatosPersonales(nota)}`);
    // Si es seguro que no salió, se puede reintentar enseguida; si quedó en duda, la reserva sigue frenando un minuto.
    if (f.certainNotSent) {
      // No salió nada: el chat vuelve a quedar como estaba.
      await devolverBot(c, toma);
      await liberarReserva(conversationId, reserva, "Meta no lo mandó");
    }
    if (!f.certainNotSent || f.kind === "incierto") throw new ReaperturaError(avisoSinConfirmar(enviadoEn, new Date()), 502, { incierto: true });
    throw new ReaperturaError(err instanceof SalidaFrenadaError ? err.message : f.code === CODIGO_FRENO_SPAM ? TEXTO_FRENO_SPAM : TEXTO_NO_SALIO[f.kind], 502, { releer: true });
  }

  const texto = cuerpoGuardado(elegida.tpl.name, armado.vistaPrevia);
  const fila = {
    conversation_id: conversationId,
    sender_type: "admin",
    direction: "saliente",
    body: texto,
    external_message_id: externalId,
    delivery_status: "enviado",
    delivery_status_at: enviadoEn,
    created_at: enviadoEn,
    origin: "atencion_humana",
    metadata: { plantilla: elegida.tpl.name, reapertura: true, linea: line.id, quien_sigue: eleccion, reserva },
  };
  // Ya salió: si no se guarda se intenta una vez más (23505 = el primer intento sí había quedado).
  const guardar = async () => {
    const { error } = await insertMessageRow(s, fila);
    return error?.code === "23505" ? null : error;
  };
  const insertError = (await guardar()) && (await guardar());
  await s.from("conversations").update({ last_message_at: new Date().toISOString() } as any).eq("id", conversationId);
  // Recién acá, con el sí de Meta y la plantilla en el historial, se enciende el asistente.
  const devuelto = situacion && !insertError ? await devolverAlAsistente(c, line, toma, situacion) : null;
  // Registro sin datos personales: qué plantilla, por qué línea y en qué chat.
  await (s.from("ops_change_log" as any) as any).insert({
    actor: "panel",
    action: ACCION_ENVIADA,
    target: `conversations:${conversationId}`,
    before: null,
    after: { plantilla: elegida.tpl.name, linea: line.id, mensaje_meta: externalId, guardado: !insertError, reserva, quien_sigue: eleccion, quedo_con: devuelto ? "asistente" : "persona" },
  });
  if (insertError) {
    console.error(`[chat] La plantilla salió (${externalId ?? "sin id"}) y no se pudo guardar en ${conversationId}: ${taparDatosPersonales(String(insertError.message ?? "error de la base"))}`);
    throw new ReaperturaError("Salió, pero no se pudo guardar en el chat. No la mandes de nuevo: el chat quedó con vos.", 502, { incierto: true });
  }
  if (devuelto) await contestarLoQueEntro(conversationId, devuelto.encendidoEn);
  // Si contestó y el asistente no pudo o lo derivó, el chat ya volvió a una persona: se dice cómo quedó de verdad.
  const sigueElAsistente = eleccion === "asistente" && (await estadoDelBot(conversationId))?.ai_enabled === true;
  const { calendar } = await loadContactCalendar(ahora);
  return {
    texto,
    fueraDeHorario: !isContactAllowed(ahora, calendar),
    quienSigue: sigueElAsistente ? "asistente" : "persona",
    aviso: eleccion === "asistente" && !sigueElAsistente ? AVISO_QUEDO_CON_VOS : null,
  };
}
