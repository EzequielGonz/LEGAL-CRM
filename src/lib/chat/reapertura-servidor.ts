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
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { getLine, getProfile, getProfileLines, profileIdForArea, type ProfileLine } from "@/lib/profiles";
import { confirmTemplateLive, lineWabaId, recordTemplateSendError, templateProblems, type CatalogTemplateRow } from "@/lib/plantillas";
import { sendWhatsAppTemplate } from "@/lib/whatsapp/client";
import { classifySendFailure, failureNote } from "@/lib/envios/errores";
import { CODIGO_FRENO_SPAM } from "@/lib/envios/freno-spam";
import { frenarAlEnviar } from "@/lib/whatsapp/freno-spam-servidor";
import { insertMessageRow } from "@/lib/messaging";
import { manualContactCheck } from "@/lib/detention";
import { decidirSalida, salidaDeConversacion } from "@/lib/wasender/proveedor";
import { reemplazoDeConversacion } from "@/lib/wasender/equivalencias";
import { isContactAllowed } from "@/lib/contacto/reglas";
import { loadContactCalendar } from "@/lib/contacto/calendario";
import type { Area } from "@/lib/supabase/database.types";
import { decidirLineaArchivada } from "@/lib/juridico/linea-unica";
import { AVISO_SALIO_SIN_COMPROBAR } from "@/lib/inbox/ventana-24h";
import type { SourceValues } from "@/lib/plantillas/catalogo";
import {
  ACCION_LIBERADA,
  ACCION_RESERVA,
  armarVariables,
  cuerpoGuardado,
  decidirComposicion,
  esPlantillaDelRubro,
  fuentesPropuestas,
  ganaLaReserva,
  marcaReapertura,
  nombrePropuesto,
  ordenarAsignacionesParaReabrir,
  ordenarParaReabrir,
  perfilDeArea,
  reaperturaReciente,
  type DecisionComposicion,
  type PedidoReapertura,
} from "@/lib/chat/reapertura";
import { frenarSalida } from "@/lib/entorno/salidas";

export class ReaperturaError extends Error {
  status: number;
  constructor(message: string, status = 409) {
    super(message);
    this.name = "ReaperturaError";
    this.status = status;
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
}

export interface ContextoReapertura {
  decision: DecisionComposicion;
  linea: { id: string; nombre: string } | null;
  /** Por qué no se puede reabrir (si no se puede). */
  bloqueo: string | null;
  fueraDeHorario: boolean;
  plantillas: OpcionPlantilla[];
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

type Candidata = { tpl: CatalogTemplateRow; fuentes: string[] | null; asignada: boolean; paraReabrir: boolean; elegida: boolean };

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
    porId.set(tpl.id, { tpl, fuentes, ...marcaReapertura(lista) });
  }
  for (const tpl of (delWaba ?? []) as CatalogTemplateRow[]) {
    if (!porId.has(tpl.id)) porId.set(tpl.id, { tpl, fuentes: null, asignada: false, paraReabrir: false, elegida: false });
  }
  return ordenarParaReabrir(
    [...porId.values()].filter(
      (x) => esPlantillaDelRubro(x.tpl.name, perfil, x.asignada) && templateProblems(x.tpl, waba).length === 0 && x.tpl.variables?.bodyText
    )
  );
}

function opcion(x: Candidata, datos: SourceValues): OpcionPlantilla {
  const fuentes = fuentesPropuestas(x.tpl.variables.bodyVariables.length, x.fuentes);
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
  };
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
  if (decision.modo !== "plantilla") return { decision, linea: null, bloqueo: null, fueraDeHorario, plantillas: [] };
  const linea = await lineaDeLaConversacion(c);
  if (!linea.ok) return { decision, linea: null, bloqueo: linea.motivo, fueraDeHorario, plantillas: [] };
  const [candidatas, datos] = await Promise.all([plantillasDeLaLinea(linea.line, c.area), valoresDelPerfil(c)]);
  return {
    decision,
    linea: { id: linea.line.id, nombre: linea.line.label },
    bloqueo: candidatas.length ? null : "No hay plantillas aprobadas de este perfil en la cuenta de Meta de la línea. Cargalas o sincronizalas en Configuración → Plantillas.",
    fueraDeHorario,
    plantillas: candidatas.map((x) => opcion(x, datos)),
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
  await liberarReserva(conversationId, mia.id, "otro envío en curso");
  return null;
}

/** Libera una reserva cuando es seguro que no salió nada (el registro no se borra: se agrega la liberación). */
type EstadoBot = { ai_enabled: boolean; status: string | null; human_takeover_at: string | null } | null;

/** Cómo estaba el bot del chat antes de tomarlo (null si no se pudo leer: entonces no se toca nada después). */
async function estadoDelBot(conversationId: string): Promise<EstadoBot> {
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

/**
 * Si no salió nada después de tomar el chat, lo devuelve como estaba. Solo si el bot estaba
 * encendido antes y nadie lo volvió a tocar desde la toma (sigue apagado): nunca pisa una decisión nueva.
 */
async function devolverBot(conversationId: string, previo: EstadoBot): Promise<void> {
  if (!previo || !previo.ai_enabled) return;
  await (createAdminClient().from("conversations") as any)
    .update({ ai_enabled: true, status: previo.status, human_takeover_at: previo.human_takeover_at })
    .eq("id", conversationId)
    .eq("ai_enabled", false)
    .then(
      () => undefined,
      () => undefined
    );
}

async function liberarReserva(conversationId: string, reserva: number | string, motivo: string): Promise<void> {
  await (createAdminClient().from("ops_change_log" as any) as any)
    .insert({ actor: "panel", action: ACCION_LIBERADA, target: destinoReserva(conversationId), before: null, after: { reserva, motivo } })
    .then(
      () => undefined,
      () => undefined
    );
}

/** Manda la plantilla elegida. Devuelve el texto que quedó en el chat. */
export async function enviarReapertura(conversationId: string, pedido: PedidoReapertura, ahora = new Date()): Promise<{ texto: string; fueraDeHorario: boolean }> {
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
  const fuentes = fuentesPropuestas(elegida.tpl.variables.bodyVariables.length, elegida.fuentes);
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

  // Lo que puede frenar el envío va ANTES de tomar el chat: si no sale nada, el bot sigue como estaba.
  const antes = await manualContactCheck(c.contact_id, conversationId);
  if (!antes.allowed) throw new ReaperturaError(antes.reason ?? "Contacto detenido: no se le puede escribir.");
  // Meta al momento de enviar: si la plantilla cambió o ya no está, no sale.
  const viva = await confirmTemplateLive(elegida.tpl.id, line);
  if (!viva.ok) throw new ReaperturaError(viva.message ?? "La plantilla ya no está aprobada en Meta.");

  // Reserva antes de llamar a Meta: si hay otro envío en curso o reciente en este chat, este no sale.
  const reserva = await reservarEnvio(conversationId, elegida.tpl.name, line.id, ahora);
  if (reserva === null) {
    throw new ReaperturaError("Ya hay otro envío de plantilla en este chat (o salió uno hace menos de un minuto). Mirá el chat antes de volver a probar.", 429);
  }

  // Igual que un mensaje a mano: la persona toma el chat y se respeta la detención (otra vez, por si cambió recién).
  // Antes de tomar el chat se guarda cómo estaba el bot, para devolverlo así si al final no sale nada.
  const previo = await estadoDelBot(conversationId);
  const { error: tomaError } = await s.rpc("claim_manual_send", { p_conversation: conversationId });
  if (tomaError) {
    await liberarReserva(conversationId, reserva, "no se pudo tomar el chat");
    throw new ReaperturaError("No se pudo pausar el bot del chat antes de enviar.", 502);
  }
  let check: Awaited<ReturnType<typeof manualContactCheck>>;
  try {
    check = await manualContactCheck(c.contact_id, conversationId);
  } catch (err) {
    await devolverBot(conversationId, previo);
    await liberarReserva(conversationId, reserva, "no se pudo comprobar la detención");
    throw err;
  }
  if (!check.allowed) {
    await devolverBot(conversationId, previo);
    await liberarReserva(conversationId, reserva, "contacto detenido");
    throw new ReaperturaError(check.reason ?? "Contacto detenido: no se le puede escribir.");
  }

  let externalId: string | null = null;
  try {
    const r: any = await sendWhatsAppTemplate(c.area, c.telefono, elegida.tpl.name, elegida.tpl.language, armado.parametros, { credentialKey: line.credential_key });
    externalId = r?.messages?.[0]?.id ?? null;
  } catch (err) {
    const f = classifySendFailure(err);
    const nota = failureNote(f);
    if (f.kind === "plantilla" || f.kind === "cuenta") await recordTemplateSendError(elegida.tpl.id, nota);
    // 26/12: el 131048 es de la línea, salga por donde salga: se pausan sus campañas.
    if (f.code === CODIGO_FRENO_SPAM) await frenarAlEnviar(line.id, s);
    // Si es seguro que no salió, se puede reintentar enseguida; si quedó en duda, la reserva sigue frenando un minuto.
    if (f.certainNotSent) {
      // No salió nada: el chat vuelve a quedar como estaba.
      await devolverBot(conversationId, previo);
      await liberarReserva(conversationId, reserva, "Meta no lo mandó");
    }
    throw new ReaperturaError(nota, 502);
  }

  const texto = cuerpoGuardado(elegida.tpl.name, armado.vistaPrevia);
  const enviadoEn = new Date().toISOString();
  const { error: insertError } = await insertMessageRow(s, {
    conversation_id: conversationId,
    sender_type: "admin",
    direction: "saliente",
    body: texto,
    external_message_id: externalId,
    delivery_status: "enviado",
    delivery_status_at: enviadoEn,
    created_at: enviadoEn,
    origin: "atencion_humana",
    metadata: { plantilla: elegida.tpl.name, reapertura: true, linea: line.id },
  });
  await s.from("conversations").update({ last_message_at: enviadoEn } as any).eq("id", conversationId);
  // Registro sin datos personales: qué plantilla, por qué línea y en qué chat.
  await (s.from("ops_change_log" as any) as any).insert({
    actor: "panel",
    action: "reabrir_con_plantilla",
    target: `conversations:${conversationId}`,
    before: null,
    after: { plantilla: elegida.tpl.name, linea: line.id, mensaje_meta: externalId, guardado: !insertError, reserva },
  });
  if (insertError) {
    throw new ReaperturaError(`Meta aceptó la plantilla (${externalId ?? "sin id"}) pero no se pudo guardar en el chat. No la mandes de nuevo.`, 502);
  }
  const { calendar } = await loadContactCalendar(ahora);
  return { texto, fueraDeHorario: !isContactAllowed(ahora, calendar) };
}
