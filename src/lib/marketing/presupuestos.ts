/**
 * Marketing · venta consultiva y «Pide presupuesto» (16/10).
 *
 *  - La apertura no afirma investigación previa. Cuando la persona acepta
 *    («sí», «dale», «contame»), se marca la etapa y se hace el análisis
 *    profundo con fuentes reales.
 *  - Cierre: el agente pregunta si quiere un presupuesto; si dice que sí,
 *    se registra el pedido (cuenta como captado), se avisa a los números de
 *    aviso y se promete en menos de 24 h. El agente nunca lo arma.
 *  - El equipo sube el archivo en «Pide presupuesto»: con la ventana de 24 h
 *    abierta se envía en el momento; si no, sale la plantilla
 *    mkt_presupuesto_listo y el archivo se envía apenas la persona responda.
 *    Después el asistente retoma para cerrar, salvo que el chat lo tenga una
 *    persona (25/12); aprobado = cerrado.
 *  - Se guardan los datos de cada fase (necesidad, servicios, precios,
 *    plazos) para automatizar después.
 */
import { canalWhatsAppDeArea } from "@/lib/campanas/canal-whatsapp";
import { findOrCreateConversation } from "@/lib/contacts";
import { createAdminClient } from "@/lib/supabase/admin";
import { getProfile } from "@/lib/profiles";
import { RUBRO_IDS } from "@/lib/rubros";
import { sendWhatsAppMedia, sendWhatsAppTemplate, WhatsAppSendError, WhatsAppUnconfirmedError, whatsappCredentials } from "@/lib/whatsapp/client";
import { BUCKET_PRESUPUESTOS, enlaceFirmado, tipoMedio } from "@/lib/adjuntos/salientes";
import { insertMessageRow } from "@/lib/messaging";
import { DEVUELTO_AL_ASISTENTE } from "@/lib/atencion/chat";
import { contactBlockReason, detencionSinVerificar, manualContactCheck } from "@/lib/detention";
import { getLeadByContact, logMarketingEvent } from "./leads";
import { anotar, esFallaDeBase, exigir, FallaDeBase, type ErrorBase } from "@/lib/base/resultado";
import { claveDeEnvio } from "@/lib/linea-de-envio";
import { salidaDeConversacion, type Salida } from "@/lib/wasender/proveedor";
import { enviarPorWasender } from "@/lib/wasender/envio";
import { notifyMarketingHandoff } from "@/lib/notify-marketing";
import { sumarAlPedido } from "./pedido-ampliado";
import { esperaAUnaPersona, loTieneUnaPersona, INCIDENCIAS_DE_UNA_PERSONA } from "@/lib/atencion/espera-persona";
import { estadoDeLaFalla } from "@/lib/chat/envio-unico-servidor";
import { derivarPorPresupuesto } from "./derivar-presupuesto";
import { getAutomationPause } from "@/lib/automation-pause";
import { loadContactCalendar } from "@/lib/contacto/calendario";
import { isContactAllowed } from "@/lib/contacto/reglas";
import { MARCA_PRESUPUESTO_AL_ESCRIBIR } from "@/lib/ai-agent/espera";
import { describirProgramacion, validarProgramacion } from "./programacion";
import { corteReservaVencida, cuerpoMensajePresupuesto, estadoReservaEnvio, patronMensajeDelArchivo } from "./reserva-envio";
import {
  avanzarEtapa,
  fusionarDatosVenta,
  guiaVenta,
  textoEnvioPresupuesto,
  ventanaAbierta,
  type DatosVenta,
  type EtapaVenta,
} from "./venta";
import { exigirSalida, SalidaFrenadaError } from "@/lib/entorno/salidas";


/**
 * Documento por enlace (solo dentro de la ventana de 24 h). Meta lo descarga del enlace firmado. Falla con los errores
 * de `src/lib/envios/errores.ts`, que dicen si es seguro que no salió.
 */
async function sendWhatsAppDocument(to: string, link: string, filename: string, caption: string, { phoneNumberId, accessToken }: ReturnType<typeof whatsappCredentials>) {
  exigirSalida("whatsapp", to);
  const res = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", to, type: "document", document: { link, filename: filename.slice(0, 200), caption: caption.slice(0, 1000) } }),
    signal: AbortSignal.timeout(20_000),
  });
  const raw = await res.text();
  let j: any = null;
  try {
    j = raw ? JSON.parse(raw) : null;
  } catch {
    // queda en null: no se pudo leer
  }
  if (!res.ok) {
    const codigo = j?.error?.code;
    throw new WhatsAppSendError(`WhatsApp no aceptó el documento (${res.status}): ${raw.slice(0, 300)}`, res.status, typeof codigo === "number" ? codigo : null);
  }
  if (!j?.messages?.[0]?.id) throw new WhatsAppUnconfirmedError("Meta respondió sin el identificador del mensaje: no se puede confirmar el envío.");
  return j;
}
export const PLANTILLA_PRESUPUESTO = "mkt_presupuesto_listo";

export class PresupuestoError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
    this.name = "PresupuestoError";
  }
}

/** 409 de un presupuesto cuyo documento ya había salido (20/12). `marcado`: si quedó guardado como enviado. */
export class PresupuestoYaSalio extends PresupuestoError {
  constructor(
    public marcado: boolean,
    /** Con quién quedó el chat (`retomarSalvoPersona`); null si no se llegó a decidir. */
    public sigueElAsistente: boolean | null = null
  ) {
    super(
      marcado
        ? "Este presupuesto ya había salido; quedó marcado como enviado."
        : "Este presupuesto ya había salido, pero no se pudo guardar como enviado. No lo vuelvas a mandar: se vuelve a revisar en el próximo intento.",
      409
    );
    this.name = "PresupuestoYaSalio";
  }
}

/**
 * Queda en `programado_error` cuando no se sabe si el documento salió (25/12): Meta no llegó a contestar o el servidor
 * se cortó. La reserva no se suelta sola, así que nada lo reenvía: lo resolvés vos en Presupuestos. Es un valor fijo,
 * por el que se filtra: si lo cambiás, los que ya están anotados dejan de reconocerse.
 */
export const TEXTO_EN_DUDA = "No se pudo confirmar si el presupuesto salió";

/** ¿Está anotado que no se sabe si salió? */
export const estaEnDuda = (b: { envio_reservado_at?: string | null; programado_error?: string | null }) => !!b.envio_reservado_at && b.programado_error === TEXTO_EN_DUDA;

/** No se sabe si el documento salió: no se vuelve a mandar hasta que lo decidas. */
export class PresupuestoEnDuda extends PresupuestoError {
  constructor() {
    super(`${TEXTO_EN_DUDA}. No se reenvía solo, para que no le llegue dos veces: fijate con la persona y elegí en Presupuestos si ya le llegó o si lo mandás de nuevo.`, 409);
    this.name = "PresupuestoEnDuda";
  }
}

/** La persona contestó que no: solo, no sale nada. Lo decidís vos. */
class PresupuestoRetenido extends PresupuestoError {
  constructor(motivo: string) {
    super(motivo, 409);
    this.name = "PresupuestoRetenido";
  }
}

/**
 * Queda en `programado_error` cuando no se sabe si salió la plantilla de aviso (26/12). No es lo mismo que `TEXTO_EN_DUDA`:
 * el documento seguro no salió, así que se manda igual cuando la persona escriba. También es un valor fijo.
 */
export const AVISO_EN_DUDA = "No se pudo confirmar si salió el aviso de que el presupuesto está listo. No se manda otro solo: fijate con la persona antes de repetirlo. Si escribe, el archivo sale igual.";

const ahora = () => new Date().toISOString();
/** En `messages.metadata`: el documento salió solo, no lo mandaste vos (`enviarDocumento`). La leen Prioritarios y el asistente. */
export { MARCA_PRESUPUESTO_AL_ESCRIBIR };
/** El presupuesto cambió mientras el equipo cargaba el archivo (se está enviando o ya salió). */
const CAMBIO_EN_EL_MEDIO = "El presupuesto cambió mientras lo guardabas: se está enviando o ya salió. Recargá la lista antes de volver a cargarlo.";
/** Esperas entre los intentos de guardar «enviado» después de que el documento salió (20/12). */
const ESPERAS_GUARDADO_ENVIO = [0, 300, 1000, 2000];

/**
 * Para lo que responde al panel (19/12, tanda T5): si la base falla, el detalle queda completo en el registro
 * del servidor y se lanza `PresupuestoError` con un motivo claro, en lugar de responder «guardado» sin guardar.
 */
function exigirParaElPanel<T>(r: { data: T; error: ErrorBase }, contexto: string, motivo: string): T {
  try {
    return exigir(r, contexto);
  } catch (err) {
    console.error(`[presupuesto] ${(err as Error).message}`);
    throw new PresupuestoError(motivo, 500);
  }
}

/** Cambia la etapa (solo hacia adelante) y suma datos de venta. */
export async function registrarVenta(contactId: string, input: { etapa?: EtapaVenta; datos?: DatosVenta }) {
  const s = createAdminClient();
  const lead = await getLeadByContact(contactId);
  if (!lead) return null;
  const etapa = input.etapa ? avanzarEtapa(lead.sale_stage, input.etapa) : lead.sale_stage;
  const cambios: Record<string, unknown> = { updated_at: ahora() };
  if (etapa !== lead.sale_stage) {
    cambios.sale_stage = etapa;
    if (etapa === "acepto" && !lead.accepted_at) cambios.accepted_at = ahora();
    if (etapa === "propuesta" && !lead.proposal_at) cambios.proposal_at = ahora();
    if (etapa === "presupuesto_pedido" && !lead.budget_requested_at) cambios.budget_requested_at = ahora();
    if (etapa === "presupuesto_enviado" && !lead.budget_sent_at) cambios.budget_sent_at = ahora();
    if (etapa === "cerrado" && !lead.closed_won_at) cambios.closed_won_at = ahora();
  }
  if (input.datos) cambios.sale_data = fusionarDatosVenta(lead.sale_data, input.datos);
  exigir(await s.from("marketing_leads").update(cambios).eq("id", lead.id), "guardar etapa de venta");
  if (etapa !== lead.sale_stage) {
    await logMarketingEvent({ leadId: lead.id, contactId, type: `etapa_${etapa}`, detail: input.datos ? { datos: input.datos } : {} }).catch(() => {});
  }
  return { ...lead, ...cambios };
}

/**
 * Si la persona aceptó escuchar (respuesta a la apertura), marca la etapa
 * y deja el análisis profundo pendiente. Devuelve true si recién aceptó.
 */
export async function marcarAceptacion(contactId: string): Promise<boolean> {
  const lead = await getLeadByContact(contactId);
  if (!lead || lead.sale_stage !== "apertura") return false;
  // 19/12 (tanda T5): primero el análisis pendiente; si la etapa fallara después, el turno siguiente reintenta (sigue en «apertura»).
  if (["no_iniciado", "error", "omitido"].includes(lead.analysis_status)) {
    exigir(
      await createAdminClient().from("marketing_leads").update({ analysis_status: "pendiente", updated_at: ahora() }).eq("id", lead.id),
      "marcar análisis pendiente"
    );
  }
  await registrarVenta(contactId, { etapa: "acepto" });
  return true;
}

interface PresupuestoAbierto {
  id: string;
  estado: "pedido" | "listo";
  detalle_pedido: string | null;
  servicios: string[] | null;
  presupuesto_mencionado: string | null;
  urgencia: string | null;
  notas: string | null;
}

/** Pedido de presupuesto desde la conversación (herramienta del agente). */
export async function pedirPresupuesto(input: {
  contactId: string;
  opportunityId: string | null;
  conversationId: string;
  detalle: string;
  servicios?: string[];
  presupuestoMencionado?: string | null;
  urgencia?: string | null;
  /** Lo carga una persona del equipo: no hace falta avisarle al equipo. */
  desdeElEquipo?: boolean;
}) {
  const s = createAdminClient();
  const lead = await getLeadByContact(input.contactId);
  for (let intento = 0; intento < 2; intento++) {
    // 19/12 (tanda T5): con la base caída, «no hay pedido abierto» duplicaría el pedido. Se lanza antes de escribir.
    const abierto = exigir(
      await s
        .from("marketing_budgets")
        .select("id, estado, detalle_pedido, servicios, presupuesto_mencionado, urgencia, notas")
        .eq("contact_id", input.contactId)
        .in("estado", ["pedido", "listo"])
        .limit(1)
        .maybeSingle(),
      "buscar pedido abierto"
    ) as PresupuestoAbierto | null;
    if (!abierto) break;
    // 25/12: lo que suma después se guarda en el pedido abierto y se le avisa al equipo. Antes se perdía y el bot lo confirmaba igual.
    const cambios = sumarAlPedido(abierto, input);
    if (!cambios) return { id: abierto.id, nuevo: false };
    const guardado = exigir(
      await s.from("marketing_budgets").update({ ...cambios, updated_at: ahora() }).eq("id", abierto.id).eq("estado", abierto.estado).select("id").maybeSingle(),
      "sumar lo nuevo al pedido abierto"
    );
    if (!guardado) continue; // salió o cambió de estado en el medio: se vuelve a mirar
    if (!input.desdeElEquipo) {
      await notifyMarketingHandoff(
        input.contactId,
        `🧾 SUMÓ ALGO AL PRESUPUESTO${abierto.estado === "listo" ? " que ya está cargado: revisalo antes de que salga" : " que estás por preparar"}. Lo que pidió ahora: ${input.detalle.slice(0, 500)}`,
        "atender"
      ).catch((err) => console.error(`[presupuesto] No se pudo avisar que cambió el pedido ${abierto.id}:`, (err as Error)?.message ?? err));
    }
    return { id: abierto.id, nuevo: false };
  }
  const { data, error } = await s
    .from("marketing_budgets")
    .insert({
      lead_id: lead?.id ?? null,
      contact_id: input.contactId,
      opportunity_id: input.opportunityId,
      conversation_id: input.conversationId,
      detalle_pedido: input.detalle.slice(0, 2000) || "(sin detalle)",
      servicios: (input.servicios ?? []).slice(0, 10).map((x) => String(x).slice(0, 120)),
      presupuesto_mencionado: input.presupuestoMencionado?.slice(0, 200) ?? null,
      urgencia: input.urgencia?.slice(0, 200) ?? null,
    })
    .select("id")
    .single();
  if (error) throw new PresupuestoError(error.message, 500);
  // 19/12 (tanda T5): el pedido ya está creado; si la etapa no se guarda, no se corta el flujo (se perdería el aviso al equipo).
  await registrarVenta(input.contactId, {
    etapa: "presupuesto_pedido",
    datos: { necesidad: input.detalle.slice(0, 500), servicios_conversados: input.servicios ?? [], ...(input.presupuestoMencionado ? { presupuesto_cliente: input.presupuestoMencionado } : {}) },
  }).catch((err) => console.error(`[presupuesto] Pedido ${(data as any).id} creado pero no se guardó la etapa:`, err));
  return { id: (data as any).id as string, nuevo: true };
}

/**
 * Cuál aprobó si no se sabe: el que recibió antes que uno sin mandar; entre iguales, el más nuevo (25/12). Si repite que
 * aprueba y lo que queda sin mandar ya estaba pedido cuando aprobó el otro, no es una aprobación nueva: null. Pura.
 */
export function presupuestoQueAprobo<T extends { estado: string; pedido_at: string | null; respuesta_at?: string | null }>(presupuestos: T[]): T | null {
  const orden = ["enviado", "listo", "pedido"];
  const ultimaAprobacion = presupuestos.filter((p) => p.estado === "aprobado").map((p) => p.respuesta_at ?? "").sort().at(-1) ?? "";
  const abiertos = presupuestos.filter((p) => orden.includes(p.estado) && (p.estado === "enviado" || Date.parse(p.pedido_at ?? "") > (Date.parse(ultimaAprobacion) || -Infinity) || !ultimaAprobacion));
  return abiertos.sort((a, b) => orden.indexOf(a.estado) - orden.indexOf(b.estado) || String(b.pedido_at ?? "").localeCompare(String(a.pedido_at ?? "")))[0] ?? null;
}

/**
 * Presupuesto aprobado → cerrado. Con `budgetId` (registrado a mano en el panel) no se toca ningún otro de la persona;
 * sin él (aprobó en la conversación) se busca cuál fue.
 */
export async function aprobarPresupuesto(input: { contactId: string; evidencia: string; budgetId?: string }) {
  const s = createAdminClient();
  const presupuestos = input.budgetId
    ? []
    : exigir(await s.from("marketing_budgets").select("id, estado, pedido_at, respuesta_at").eq("contact_id", input.contactId).in("estado", ["enviado", "listo", "pedido", "aprobado"]), "buscar el presupuesto a aprobar") ?? [];
  const b = input.budgetId ? null : presupuestoQueAprobo(presupuestos as { id: string; estado: string; pedido_at: string | null; respuesta_at: string | null }[]);
  if (b) {
    exigir(
      await s.from("marketing_budgets").update({ estado: "aprobado", respuesta_at: ahora(), resultado_detalle: input.evidencia.slice(0, 1000), updated_at: ahora() }).eq("id", (b as any).id),
      "marcar el presupuesto aprobado"
    );
  }
  await registrarVenta(input.contactId, { etapa: "cerrado" });
  const lead = await getLeadByContact(input.contactId);
  if (lead) {
    exigir(
      await s.from("marketing_leads").update({ outreach_status: "cerrado", closed_at: ahora(), closed_reason: "Presupuesto aprobado", updated_at: ahora() }).eq("id", lead.id),
      "cerrar el lead por presupuesto aprobado"
    );
  }
  return { ok: true, presupuestoId: (b as any)?.id ?? null };
}

/** Enlace firmado para subir el archivo del presupuesto (bucket privado). */
export async function urlSubidaPresupuesto(budgetId: string, nombreArchivo: string) {
  const ext = (nombreArchivo.split(".").pop() ?? "pdf").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5) || "pdf";
  if (!["pdf", "png", "jpg", "jpeg", "doc", "docx", "xls", "xlsx"].includes(ext)) throw new PresupuestoError("Formato no admitido: subí PDF, imagen, Word o Excel.");
  const path = `${budgetId}/${Date.now()}.${ext}`;
  const { data, error } = await createAdminClient().storage.from(BUCKET_PRESUPUESTOS).createSignedUploadUrl(path);
  if (error || !data) throw new PresupuestoError(`No se pudo preparar la subida: ${error?.message ?? "sin enlace"}`, 500);
  return { path, token: (data as any).token as string, signedUrl: (data as any).signedUrl as string };
}

type Db = ReturnType<typeof createAdminClient>;
type FilaDeReserva = { enviado_at: string | null; envio_reservado_at: string | null; programado_error: string | null; resultado_detalle?: string | null };
type EnvioPrevio = { created_at: string; conversation_id?: string | null };

/**
 * ¿El documento de este presupuesto figura en alguna conversación del contacto desde `desde`? Devuelve cuándo
 * salió y por cuál. Solo cuentan los mensajes que deja el envío del equipo (`admin` / `atencion_humana`), nunca un texto
 * de la IA que copie el formato. Desde el 20/12 el mensaje lleva el id del presupuesto en `metadata.budget_id`
 * y se busca por ese id (aunque el equipo haya cambiado el archivo o haya otro presupuesto del contacto); los
 * mensajes anteriores, sin id, se reconocen por el nombre del archivo.
 */
async function buscarEnvioPrevio(s: Db, budget: any, desde: string): Promise<EnvioPrevio | null> {
  const buscar = async (filtro: (q: any) => any, contexto: string) =>
    (exigirParaElPanel(
      await filtro(
        s
          .from("messages")
          .select("created_at, conversation_id, conversations!inner(contact_id)")
          .eq("conversations.contact_id", budget.contact_id)
          .eq("direction", "saliente")
          .eq("sender_type", "admin")
          .eq("origin", "atencion_humana")
          .gte("created_at", desde)
      )
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle(),
      contexto,
      "No se pudo revisar si el presupuesto ya había salido. Probá de nuevo en un momento."
    ) as EnvioPrevio | null);
  const porId = await buscar((q) => q.eq("metadata->>budget_id", String(budget.id)), "buscar si el presupuesto ya había salido");
  if (porId) return porId;
  return buscar(
    (q) => q.is("metadata->>budget_id", null).like("body", patronMensajeDelArchivo(budget.archivo_nombre)),
    "buscar si el presupuesto ya había salido (mensajes anteriores al 20/12)"
  );
}

/**
 * El documento había salido antes de cortarse el servidor: se marca como enviado y se hace lo que el corte dejó sin
 * hacer, también devolver el chat al asistente si no lo tiene una persona (25/12). Devuelve si quedó guardado.
 */
async function marcarEnviadoTrasCorte(s: Db, budget: any, envio: EnvioPrevio): Promise<{ marcado: boolean; sigueElAsistente: boolean | null }> {
  const enviadoAt = envio.created_at;
  const conversationId = envio.conversation_id ?? (budget.conversation_id as string | null);
  const chat = conversationId ? { id: conversationId, contact_id: budget.contact_id as string } : null;
  let sigueElAsistente: boolean | null = null;
  const marcado = await anotar(
    s
      .from("marketing_budgets")
      .update({ estado: "enviado", enviado_at: enviadoAt, enviado_via: budget.plantilla_pendiente ? "plantilla" : "ventana", plantilla_pendiente: false, programado_error: null, updated_at: ahora() })
      .eq("id", budget.id)
      .is("enviado_at", null),
    `marcar enviado el presupuesto ${budget.id} que había salido antes de cortarse el servidor`
  );
  if (marcado) {
    if (chat) {
      sigueElAsistente = await retomarSalvoPersona(s, chat, await mirarChats(s, chat.contact_id));
      await subirChat(s, chat.id, enviadoAt);
    }
    await registrarVenta(budget.contact_id, { etapa: "presupuesto_enviado" }).catch((err) =>
      console.error(`[presupuesto] No se pudo guardar la etapa de venta del presupuesto ${budget.id}:`, (err as Error)?.message ?? err)
    );
    await derivarPorPresupuesto(budget.contact_id, enviadoAt);
  }
  return { marcado, sigueElAsistente };
}

/**
 * Toma la reserva del envío del documento y devuelve su marca. Lanza 409 si ya salió o si otro proceso lo
 * está mandando.
 *
 * 20/12: la reserva va en `envio_reservado_at` (antes usaba `enviado_at` y, si el servidor se cortaba en el
 * medio, el presupuesto quedaba trabado para siempre). Una reserva de más de 15 minutos se revisa: si el
 * documento figura en la conversación se marca como enviado. 25/12: si no figura, no se sabe si salió (la reserva se
 * toma justo antes de llamar a Meta) y queda en duda: solo vos lo podés mandar de nuevo.
 *
 * `aviso`: la reserva es para la plantilla. Queda anotada como dudosa desde el principio, así un corte no se confunde con
 * uno del documento, y no se toma si otro clic ya mandó un aviso después de que se leyó el presupuesto.
 *
 * 26/12: se toma solo si las anotaciones siguen como se leyeron, así un «no» que llega en el medio obliga a leer de nuevo:
 * lo del sistema no sale y lo tuyo sí. En esa misma escritura se quita la duda del aviso (si quedara, un corte del documento
 * pasaría por uno del aviso y saldría dos veces) y el «no» pasa a `resultado_detalle`, donde nada lo pisa.
 */
async function reservarEnvio(s: Db, budget: any, quien: "sistema" | "equipo", aviso = false): Promise<string> {
  let visto: Pick<FilaDeReserva, "programado_error" | "resultado_detalle"> = budget;
  for (let intento = 0; intento < 3; intento++) {
    const rechazo = motivoDelRechazo(visto);
    if (rechazo && quien === "sistema") throw new PresupuestoRetenido(rechazo);
    const reservaAt = ahora();
    const cambios: Record<string, unknown> = { envio_reservado_at: reservaAt, updated_at: reservaAt };
    if (aviso) cambios.programado_error = AVISO_EN_DUDA;
    else if (rechazo || visto.programado_error === AVISO_EN_DUDA) cambios.programado_error = null;
    if (rechazo) cambios.resultado_detalle = rechazo;
    let tomar = s.from("marketing_budgets").update(cambios).eq("id", budget.id).is("enviado_at", null).is("envio_reservado_at", null);
    for (const columna of ["programado_error", "resultado_detalle"] as const) {
      const valor = visto[columna] ?? null;
      tomar = valor === null ? tomar.is(columna, null) : tomar.eq(columna, valor);
    }
    if (aviso) tomar = tomar.eq("plantilla_pendiente", !!budget.plantilla_pendiente);
    const tomada = exigirParaElPanel(
      await tomar.select("id").maybeSingle(),
      "reservar el envío del presupuesto",
      "No se pudo preparar el envío del presupuesto. Probá de nuevo en un momento."
    );
    if (tomada) return reservaAt;
    const fila = exigirParaElPanel(
      await s.from("marketing_budgets").select("enviado_at, envio_reservado_at, programado_error, resultado_detalle").eq("id", budget.id).maybeSingle(),
      "leer la reserva del presupuesto",
      "No se pudo preparar el envío del presupuesto. Probá de nuevo en un momento."
    ) as FilaDeReserva | null;
    if (!fila) throw new PresupuestoError("Presupuesto inexistente.", 404);
    const estado = estadoReservaEnvio(fila, new Date());
    if (estado === "enviado") throw new PresupuestoError("Este presupuesto ya salió.", 409);
    visto = fila;
    if (estado === "libre") continue; // cambió una anotación o se soltó la reserva en el medio: se prueba de nuevo
    if (estado === "en_curso" && !estaEnDuda(fila)) throw new PresupuestoError("Este presupuesto se está enviando en este momento.", 409);
    if (fila.programado_error === AVISO_EN_DUDA) {
      await soltarReserva(s, budget.id, fila.envio_reservado_at as string); // era del aviso: el documento no salió
      continue;
    }
    // Reserva vencida: ¿el documento salió igual? Se busca su mensaje después de la reserva.
    const envio = await buscarEnvioPrevio(s, budget, fila.envio_reservado_at as string);
    if (envio) {
      const r = await marcarEnviadoTrasCorte(s, budget, envio);
      throw new PresupuestoYaSalio(r.marcado, r.sigueElAsistente);
    }
    await anotarEnDuda(s, budget.id, fila.envio_reservado_at as string);
    throw new PresupuestoEnDuda();
  }
  throw new PresupuestoError("Este presupuesto se está enviando en este momento.", 409);
}

/** Suelta la reserva si sigue siendo la misma. Devuelve si se pudo guardar. */
async function soltarReserva(s: Db, budgetId: string, reservaAt: string, cambios: Record<string, unknown> = {}): Promise<boolean> {
  return anotar(
    s.from("marketing_budgets").update({ envio_reservado_at: null, ...cambios, updated_at: ahora() }).eq("id", budgetId).is("enviado_at", null).eq("envio_reservado_at", reservaAt),
    `soltar la reserva del presupuesto ${budgetId}`
  );
}

/** Deja a la vista que no se sabe si salió. Si no se puede guardar, la reserva igual frena el reenvío. */
async function anotarEnDuda(s: Db, budgetId: string, reservaAt: string): Promise<void> {
  await anotar(
    s.from("marketing_budgets").update({ programado_error: TEXTO_EN_DUDA, updated_at: ahora() }).eq("id", budgetId).is("enviado_at", null).eq("envio_reservado_at", reservaAt),
    `anotar que no se sabe si salió el presupuesto ${budgetId}`
  );
}

type ChatDeVenta = { id: string; contact_id: string };
/** Los chats de Marketing de una persona: el presupuesto sale por WhatsApp, pero la charla (y quien la tomó) puede estar en otro. */
interface Mirada {
  /** Los que atiende el asistente. */
  conAsistente: string[];
  /** Alguno lo tomó una persona, o ella espera a alguien y alguno está pausado: el asistente no sigue en ninguno. */
  conPersona: boolean;
  /** La toma vigente más nueva (ms), o null. */
  tomadoDesde: number | null;
  esperaPersona: boolean;
  /** Lo mismo sin contar la atención anotada, que queda aunque el chat se haya devuelto al asistente. */
  loPideAhora: boolean;
  /** Último mensaje de la persona en los minutos recién pasados (ms), o null. */
  escribio: number | null;
}
/** Cuánto se mira para atrás lo que escribió la persona: alcanza para el mensaje que dispara el envío y los que se crucen. */
const RECIEN_MS = 10 * 60_000;

/** Quién tiene sus chats de Marketing y si espera a una persona. null si algo no se pudo leer: ahí no se enciende nada. */
async function mirarChats(s: Db, contactId: string): Promise<Mirada | null> {
  try {
    const [convs, opps, incidencias, mensajes] = await Promise.all([
      s.from("conversations").select("id, ai_enabled, human_takeover_at").eq("contact_id", contactId).eq("area", "marketing"),
      s.from("opportunities").select("attention_state, capture_state").eq("contact_id", contactId).eq("rubro_id", RUBRO_IDS.marketing),
      (s.from("incidences") as any).select("id").eq("contact_id", contactId).eq("status", "abierta").in("kind", [...INCIDENCIAS_DE_UNA_PERSONA]).limit(1),
      s
        .from("messages")
        .select("body, created_at, conversations!inner(contact_id, area)")
        .eq("conversations.contact_id", contactId)
        .eq("conversations.area", "marketing")
        .eq("direction", "entrante")
        .gte("created_at", new Date(Date.now() - RECIEN_MS).toISOString())
        .order("created_at", { ascending: false })
        .limit(20),
    ]);
    const chats = (exigir(convs, "leer quién tiene sus chats") ?? []) as { id: string; ai_enabled: boolean; human_takeover_at: string | null }[];
    const oportunidades = (exigir(opps, "leer la atención") ?? []) as { attention_state: string | null; capture_state: string | null }[];
    const escritos = (exigir(mensajes, "leer lo que escribió") ?? []) as { body: string | null; created_at: string }[];
    const situacion = {
      captado: oportunidades.some((o) => o.capture_state === "captado"),
      incidenciaAbierta: ((exigir(incidencias, "leer las incidencias") ?? []) as unknown[]).length > 0,
      escribio: escritos.map((m) => m.body),
    };
    const esperaPersona = esperaAUnaPersona({ ...situacion, atenciones: oportunidades.map((o) => o.attention_state) });
    const tomas = chats.filter(loTieneUnaPersona).map((c) => Date.parse(c.human_takeover_at as string));
    return {
      conAsistente: chats.filter((c) => c.ai_enabled).map((c) => c.id),
      conPersona: tomas.length > 0 || (esperaPersona && chats.some((c) => !c.ai_enabled)),
      tomadoDesde: tomas.length ? Math.max(...tomas) : null,
      esperaPersona,
      loPideAhora: esperaAUnaPersona({ ...situacion, atenciones: [] }),
      escribio: escritos.length ? Date.parse(escritos[0].created_at) : null,
    };
  } catch (err) {
    console.error(`[presupuesto] No se pudo comprobar quién tiene que seguir los chats del contacto ${contactId}; no se enciende el asistente:`, (err as Error)?.message ?? err);
    return null;
  }
}

/** ¿Pasó algo por lo que el chat tiene que quedar con una persona? Si escribió en el medio, su mensaje puede ser ese pedido y todavía no estar anotado. */
const quedaConUnaPersona = (antes: Mirada, luego: Mirada) => luego.conPersona || luego.esperaPersona || (luego.escribio !== null && luego.escribio > (antes.escribio ?? 0));

/**
 * Con el presupuesto enviado, el asistente retoma la venta. No, si este u otro chat suyo de Marketing lo tiene una persona
 * (`loTieneUnaPersona`; 26/12: si este seguía encendido se apaga, salvo que haya escrito acá después de esa toma), si la
 * persona la está esperando (`esperaAUnaPersona`: esas pausas no cargan la hora) o si lo pausaron mientras salía el
 * documento. Queda la pausa simple de la captación, que sí se levanta.
 *
 * `antes`: cómo estaban sus chats al empezar. La toma se comprueba en la propia actualización; lo demás está en otras
 * tablas, así que se vuelve a mirar después de encender y, si cambió, se apaga sin pisar una toma. Nunca lanza.
 * Devuelve si sigue el asistente, o null si no se pudo confirmar.
 */
async function retomarSalvoPersona(s: Db, chat: ChatDeVenta, antes: Mirada | null): Promise<boolean | null> {
  /** Cambia el chat si todavía cumple la condición. null: la base no lo confirmó. */
  const cambiar = async (cambios: Record<string, unknown>, condicion: (q: any) => any): Promise<boolean | null> => {
    let filas = 0;
    const confirmado = await anotar(
      condicion((s.from("conversations") as any).update(cambios).eq("id", chat.id))
        .select("id")
        .then((r: any) => {
          filas = r.data?.length ?? 0;
          return r;
        }),
      `dejar la conversación ${chat.id} con quien corresponde tras enviar el presupuesto`
    );
    return confirmado ? filas > 0 : null;
  };

  /** Queda en pausa simple, sin hora: no es una toma. Con el asistente encendido, la que hubiera es vieja. */
  const apagar = async (): Promise<false | null> => {
    const intento = () => cambiar({ ...DEVUELTO_AL_ASISTENTE, ai_enabled: false, status: "requiere_atencion_humana" }, (q) => q.eq("ai_enabled", true));
    return ((await intento()) ?? (await intento())) === null ? null : false;
  };

  /** Una toma vieja en otro chat no saca al asistente de este, si la persona escribió acá después. Si no se puede leer, manda la toma. */
  const siguioAca = async (mirada: Mirada): Promise<boolean> => {
    if (mirada.esperaPersona || mirada.tomadoDesde === null || !mirada.conAsistente.includes(chat.id)) return false;
    const { data, error } = await s.from("messages").select("id").eq("conversation_id", chat.id).eq("direction", "entrante").gt("created_at", new Date(mirada.tomadoDesde).toISOString()).limit(1);
    if (error) console.error(`[presupuesto] No se pudo leer lo último del chat ${chat.id}; queda con la persona:`, error.message);
    return !!data?.length;
  };

  const hoy = await mirarChats(s, chat.contact_id);
  if (hoy?.conPersona && !(await siguioAca(hoy))) return apagar();
  if (antes && hoy && !antes.conAsistente.includes(chat.id) && !hoy.conAsistente.includes(chat.id) && !quedaConUnaPersona(antes, hoy)) {
    const encendido = await cambiar({ ai_enabled: true, status: "en_conversacion" }, (q) => q.eq("ai_enabled", false).is("human_takeover_at", null));
    if (encendido === null) return null;
    if (encendido) {
      const luego = await mirarChats(s, chat.contact_id);
      return luego && !quedaConUnaPersona(antes, luego) ? luego.conAsistente.includes(chat.id) : apagar();
    }
  }
  const sigue = await cambiar({ status: "en_conversacion" }, (q) => q.eq("ai_enabled", true));
  if (sigue !== false) return sigue;
  return hoy ? false : null;
}

/** El chat sube a la hora del envío, salvo que ya tenga algo más nuevo: la persona pudo escribir mientras salía. */
async function subirChat(s: Db, conversationId: string, hora: string): Promise<void> {
  await anotar(
    s.from("conversations").update({ last_message_at: hora }).eq("id", conversationId).or(`last_message_at.is.null,last_message_at.lt.${hora}`),
    `anotar la salida del presupuesto en la conversación ${conversationId}`
  );
}

/** Con quién quedó el chat, para el aviso del botón de Presupuestos. */
function textoQuienSigue(sigueElAsistente: boolean | null): string {
  if (sigueElAsistente === null) return "No se pudo confirmar quién sigue el chat: abrilo y fijate.";
  return sigueElAsistente ? "El chat quedó en manos del asistente." : "El chat sigue con vos: el asistente no contesta.";
}

/**
 * ¿Se le puede mandar? 25/12: lo que sale solo (programado, reserva cortada, al recibir un mensaje) se frena con
 * cualquier detención; lo que manda una persona, con las reglas del envío manual. Si no se pudo leer, no sale y se
 * vuelve a intentar (`FallaDeBase`).
 */
async function exigirContactoHabilitado(contactId: string, conversationId: string, quien: "sistema" | "equipo"): Promise<void> {
  const b = await contactBlockReason(contactId);
  if (!b) return;
  if (detencionSinVerificar(b)) {
    if (quien === "sistema") throw new FallaDeBase("comprobar la detención del contacto", { message: "no se pudo leer" });
    throw new PresupuestoError("No se pudo comprobar si el contacto está detenido: no se le mandó nada. Probá de nuevo en un momento.", 503);
  }
  if (quien === "sistema") throw new PresupuestoError(`Contacto detenido (${b.label}): no se le mandó`, 409);
  const check = await manualContactCheck(contactId, conversationId);
  if (!check.allowed) throw new PresupuestoError(check.reason ?? "Contacto detenido.", 409);
}

/** La línea por la que habla el chat; si no se pudo leer, el panel recibe un motivo claro y el latido reintenta. */
async function lineaDeSalida(conversationId: string, quien: "sistema" | "equipo"): Promise<Salida> {
  try {
    return await salidaDeConversacion(conversationId);
  } catch (err) {
    if (quien === "sistema" || !esFallaDeBase(err)) throw err;
    throw new PresupuestoError("No se pudo comprobar por qué línea habla este chat: no se mandó nada. Probá de nuevo en un momento.", 503);
  }
}

/**
 * Manda un archivo por la línea del chat (QR o Meta). Devuelve cómo queda registrado el mensaje. `alLlamar` avisa justo
 * antes de llamar al proveedor: si algo falla antes, seguro que no salió.
 */
async function enviarArchivo(
  salida: Salida,
  to: string,
  media: { kind: "image" | "video" | "document"; link: string; filename?: string },
  texto: string,
  credentialKey: string | null,
  alLlamar: () => void = () => {}
): Promise<{ externalId: string | null; metadata: Record<string, unknown> }> {
  if (salida.proveedor === "wasender") {
    const r = await enviarPorWasender(
      { lineaId: salida.lineaId, to, body: texto, media },
      {
        fetchImpl: (url, init) => {
          alLlamar();
          return fetch(url, init);
        },
      }
    );
    return { externalId: r.externalId, metadata: r.metadata };
  }
  const credenciales = whatsappCredentials("marketing", credentialKey);
  alLlamar();
  const r: any =
    media.kind === "document"
      ? await sendWhatsAppDocument(to, media.link, media.filename ?? "presupuesto.pdf", texto, credenciales)
      : await sendWhatsAppMedia("marketing", to, { kind: media.kind, link: media.link }, { credentialKey });
  return { externalId: r?.messages?.[0]?.id ?? null, metadata: {} };
}

/** Resultado del envío: si quedó guardado como enviado y cuántas fotos o videos no se confirmaron. */
interface EnvioDocumento {
  guardado: boolean;
  /** Con quién quedó el chat (`retomarSalvoPersona`). */
  sigueElAsistente: boolean | null;
  extras: number;
  extrasFallidos: number;
}

/** Qué decirle al equipo si falló algún adjunto. Vacío si salieron todos. Pura. */
export function avisoDeAdjuntos({ extras, extrasFallidos }: { extras: number; extrasFallidos: number }): string {
  if (!extrasFallidos) return "";
  return ` Ojo: no se confirmó ${extrasFallidos === extras ? (extras === 1 ? "la foto o el video" : `ninguno de los ${extras} adjuntos`) : `el envío de ${extrasFallidos} de ${extras} adjuntos`}. Mirá el chat y mandá lo que falte desde ahí.`;
}

/**
 * Manda el documento del presupuesto. Devuelve si el estado «enviado» quedó guardado y si el chat lo sigue el
 * asistente (`retomarSalvoPersona`).
 *
 * Antes de mandar se reserva el envío (`reservarEnvio`), así una segunda entrega (otro mensaje, el latido o el
 * botón) no lo reenvía. La reserva se suelta solo si es seguro que no salió; en la duda queda puesta (`TEXTO_EN_DUDA`). Después de enviar nada lanza: primero se
 * guarda el estado «enviado» (se reintenta una vez), después el mensaje en la conversación y los adjuntos.
 *
 * `quien` = «sistema»: el documento sale solo (porque la persona escribió, o por el latido), no porque lo mandaste vos. Queda
 * como último mensaje del chat, pero no contesta lo que ella preguntó: la marca es para que Prioritarios no la dé por atendida. Va
 * siempre, porque el mensaje se guarda antes de saber quién sigue; al leer solo cuenta con el asistente apagado.
 *
 * 26/12: todo queda con la hora de la reserva, tomada antes de llamar al proveedor. Con la de después, lo que la
 * persona escribe mientras sale quedaba «antes» del documento, como si ya le hubieras contestado.
 */
async function enviarDocumento(budget: any, conv: any, quien: "sistema" | "equipo", salida: Salida): Promise<EnvioDocumento> {
  const s = createAdminClient();
  const to = conv.contacts?.phone;
  if (!to) throw new PresupuestoError("El contacto no tiene teléfono.");
  await exigirContactoHabilitado(conv.contact_id, conv.id, quien);
  const { data: firmado, error } = await s.storage.from(BUCKET_PRESUPUESTOS).createSignedUrl(budget.archivo_path, 3600);
  if (error || !firmado?.signedUrl) throw new PresupuestoError("No se pudo abrir el archivo guardado.", 500);
  const caption = textoEnvioPresupuesto({ nombre: conv.contacts?.full_name, monto: budget.monto != null ? Number(budget.monto) : null, moneda: budget.moneda, plazo: budget.plazo_entrega });
  // 25/12, orden del dueño: con la línea del chat apagada sale por la nueva activa o no sale.
  let credentialKey: string | null = null;
  if (salida.proveedor !== "wasender") {
    const destino = await claveDeEnvio(conv, s, { conexionDeSiempre: true });
    if (!destino.ok) throw new PresupuestoError(destino.motivo, 409);
    credentialKey = destino.clave;
    whatsappCredentials("marketing", credentialKey); // sin claves lanza acá, antes de cambiar la línea y de reservar
    await destino.pasar();
  }
  const antes = await mirarChats(s, conv.contact_id);
  const reservaAt = await reservarEnvio(s, budget, quien);
  let r: Awaited<ReturnType<typeof enviarArchivo>>;
  let llamado = false;
  try {
    r = await enviarArchivo(salida, to, { kind: "document", link: firmado.signedUrl, filename: budget.archivo_nombre ?? "presupuesto.pdf" }, caption, credentialKey, () => (llamado = true));
  } catch (err) {
    if (llamado && estadoDeLaFalla(err) !== "no_salio") {
      console.error(`[presupuesto] No se sabe si salió el presupuesto ${budget.id}:`, (err as Error)?.message ?? err);
      await anotarEnDuda(s, budget.id, reservaAt);
      throw new PresupuestoEnDuda();
    }
    // No salió: si había quedado en duda el aviso, sigue en duda.
    await soltarReserva(s, budget.id, reservaAt, budget.programado_error === AVISO_EN_DUDA ? { programado_error: AVISO_EN_DUDA } : {});
    if (err instanceof WhatsAppSendError && !(err instanceof SalidaFrenadaError)) throw new PresupuestoError(err.message, 502);
    throw err;
  }
  // El documento ya salió: desde acá nada lanza. Lo primero es dejarlo marcado como enviado.
  const sentAt = reservaAt;
  const marcarEnviado = () =>
    s.from("marketing_budgets").update({ estado: "enviado", enviado_at: sentAt, enviado_via: budget.plantilla_pendiente ? "plantilla" : "ventana", plantilla_pendiente: false, updated_at: ahora() }).eq("id", budget.id);
  // Una falla pasajera de la base no debe dejarlo sin marcar: hasta cuatro intentos en unos 3 segundos.
  let guardado = false;
  for (const [intento, espera] of ESPERAS_GUARDADO_ENVIO.entries()) {
    if (espera) await new Promise((listo) => setTimeout(listo, espera));
    guardado = await anotar(marcarEnviado(), `marcar enviado el presupuesto ${budget.id}${intento ? ` (reintento ${intento})` : ""}`);
    if (guardado) break;
  }
  const marca = { budget_id: String(budget.id), ...(quien === "sistema" ? { [MARCA_PRESUPUESTO_AL_ESCRIBIR]: true } : {}) };
  // El mensaje en la conversación es también la prueba que busca la revisión de una reserva vencida.
  const mensajeDelDocumento = {
    conversation_id: conv.id,
    sender_type: "admin",
    direction: "saliente",
    body: cuerpoMensajePresupuesto(budget.archivo_nombre, caption),
    metadata: { ...r.metadata, ...marca, saliente_path: budget.archivo_path, saliente_bucket: BUCKET_PRESUPUESTOS },
    message_type: "document",
    external_message_id: r.externalId,
    delivery_status: "enviado",
    delivery_status_at: sentAt,
    created_at: sentAt,
    origin: "atencion_humana",
  };
  let fila = await insertMessageRow(s, mensajeDelDocumento).catch((err) => ({ data: null, error: err }));
  if (fila?.error) fila = await insertMessageRow(s, mensajeDelDocumento).catch((err) => ({ data: null, error: err }));
  if (fila?.error) console.error(`[presupuesto] El presupuesto ${budget.id} salió pero no quedó el mensaje en la conversación:`, fila.error?.message ?? fila.error);
  if (!guardado) {
    console.error(
      `[presupuesto] El presupuesto ${budget.id} salió (${sentAt}) pero no quedó marcado como enviado. La reserva frena un reenvío por 15 minutos${fila?.error ? "; como tampoco quedó el mensaje en la conversación, después queda en duda, a la vista en Presupuestos" : "; después se marca solo con el mensaje de la conversación"}.`
    );
  }
  // Fotos o videos que acompañan al presupuesto (22/10), después del archivo.
  let extras = 0;
  let extrasFallidos = 0;
  for (const a of (Array.isArray(budget.adjuntos) ? budget.adjuntos : []) as { path: string; nombre?: string }[]) {
    const kind = tipoMedio(a.path);
    if (!kind) continue;
    extras++;
    let rm: Awaited<ReturnType<typeof enviarArchivo>> | null = null;
    try {
      rm = await enviarArchivo(salida, to, { kind, link: await enlaceFirmado(a.path) }, "", credentialKey);
    } catch (err) {
      extrasFallidos++;
      console.error("[presupuesto] No se pudo enviar un adjunto:", (err as Error)?.message ?? err);
    }
    // 25/12: el que no salió queda en el chat como «no enviado» (y lo cuenta Salud). Antes no quedaba en ningún lado.
    const guardadoExtra = await insertMessageRow(s, {
      conversation_id: conv.id,
      sender_type: "admin",
      direction: "saliente",
      body: `[${kind === "image" ? "Foto" : "Video"} del presupuesto${a.nombre ? `: ${a.nombre}` : ""}]`,
      message_type: kind,
      metadata: { ...(rm?.metadata ?? {}), saliente_path: a.path, saliente_bucket: "chat-salientes", ...marca },
      external_message_id: rm?.externalId ?? null,
      delivery_status: rm ? "enviado" : "fallido",
      delivery_status_at: ahora(),
      // Un milisegundo más por cada uno: van después del documento y en orden.
      created_at: new Date(Date.parse(sentAt) + extras).toISOString(),
      origin: "atencion_humana",
    }).catch((err) => ({ data: null, error: err }));
    if (guardadoExtra?.error) console.error(`[presupuesto] No se guardó en el chat un adjunto del presupuesto ${budget.id}:`, guardadoExtra.error?.message ?? guardadoExtra.error);
  }
  const sigueElAsistente = await retomarSalvoPersona(s, conv, antes);
  await subirChat(s, conv.id, sentAt);
  await registrarVenta(conv.contact_id, { etapa: "presupuesto_enviado" }).catch((err) =>
    console.error(`[presupuesto] El presupuesto ${budget.id} salió pero no se pudo guardar la etapa de venta:`, (err as Error)?.message ?? err)
  );
  // 24/10: con el presupuesto enviado, deja de figurar como «captado para derivar».
  await derivarPorPresupuesto(conv.contact_id, sentAt);
  return { guardado, extras, extrasFallidos, sigueElAsistente };
}

/** 26/12: quien solo escribió por una red y dejó su teléfono no tiene hilo de WhatsApp: se abre antes de mandarle. */
async function abrirHiloWhatsApp(contactId: string): Promise<string | null> {
  const s = createAdminClient();
  const contacto = exigir(await s.from("contacts").select("phone").eq("id", contactId).maybeSingle(), "leer el teléfono del contacto");
  if (!(contacto as { phone?: string | null } | null)?.phone) return null;
  const canal = await canalWhatsAppDeArea(s, "marketing");
  if (!canal.ok) throw new PresupuestoError("No se pudo comprobar el canal de WhatsApp de Marketing. Probá de nuevo en un momento.", 503);
  // Nace encendido (así lo crea la base), salvo que la charla ya la tenga o la espere una persona en otro chat.
  const mirada = await mirarChats(s, contactId);
  if (!mirada || mirada.conPersona || mirada.loPideAhora) {
    const creado = await s.from("conversations").insert({ contact_id: contactId, channel_id: canal.id, area: "marketing", ai_enabled: false, status: "requiere_atencion_humana" });
    if (creado.error?.code !== "23505") exigir(creado, "abrir el hilo de WhatsApp del presupuesto"); // 23505: lo abrió otro recién
  }
  return (await findOrCreateConversation({ contactId, channelId: canal.id, area: "marketing" })).id as string;
}

async function conversacionDe(budget: any) {
  const s = createAdminClient();
  // 26/12: sale por WhatsApp, así que queda en su hilo de WhatsApp aunque el pedido haya entrado por una red.
  const hiloWa = exigir(
    await s.from("conversations").select("id, channels!inner(type)").eq("contact_id", budget.contact_id).eq("area", "marketing").eq("channels.type", "whatsapp").limit(1).maybeSingle(),
    "buscar la conversación del presupuesto"
  );
  const convId = (hiloWa as { id?: string } | null)?.id ?? (await abrirHiloWhatsApp(budget.contact_id)) ?? (budget.conversation_id as string | null);
  if (!convId) throw new PresupuestoError("No hay conversación de WhatsApp con este contacto.", 409);
  const conv = exigir(
    await s
      .from("conversations")
      .select("id, contact_id, area, line_id, contacts(full_name, phone, qualification_data), channels(type), profile_lines(credential_key, active)")
      .eq("id", convId)
      .maybeSingle(),
    "leer la conversación del presupuesto"
  );
  if (!conv) throw new PresupuestoError("No hay conversación de WhatsApp con este contacto.", 409);
  // Decide si sale el documento (ventana abierta) o la plantilla: una falla no se toma como «sin mensajes».
  const ultimo = exigir(
    await s.from("messages").select("created_at").eq("conversation_id", convId).eq("direction", "entrante").order("created_at", { ascending: false }).limit(1).maybeSingle(),
    "leer el último mensaje entrante"
  );
  return { conv: conv as any, ultimoEntrante: ((ultimo as any)?.created_at ?? null) as string | null };
}

/** Resultado para el panel. `sigueElAsistente` viene solo si el documento salió (null: la base no lo confirmó). */
type Despacho<E extends string> = { estado: E; detalle: string; sigueElAsistente?: boolean | null };

/**
 * El equipo cargó el archivo: guarda los datos y lo envía (ventana abierta)
 * o manda la plantilla de aviso y lo deja listo para cuando responda.
 */
export async function cargarYEnviarPresupuesto(input: {
  budgetId: string;
  archivoPath: string;
  archivoNombre: string;
  archivoMime?: string | null;
  monto?: number | null;
  moneda?: "ARS" | "USD" | null;
  alcance?: string | null;
  plazo?: string | null;
  notas?: string | null;
  /** «AAAA-MM-DDTHH:mm» en hora de Buenos Aires. Sin valor: sale en el momento. */
  programadoPara?: string | null;
  /** Fotos o videos que acompañan (22/10), subidos antes con «subida_extra». */
  adjuntos?: { path: string; nombre?: string }[];
}): Promise<Despacho<"enviado" | "aviso_enviado" | "listo" | "programado">> {
  const s = createAdminClient();
  const { data: b } = await s.from("marketing_budgets").select("*").eq("id", input.budgetId).maybeSingle();
  if (!b) throw new PresupuestoError("Presupuesto inexistente.", 404);
  if (!["pedido", "listo"].includes((b as any).estado)) throw new PresupuestoError(`El presupuesto está «${(b as any).estado}».`, 409);
  if (!input.archivoPath.startsWith(`${input.budgetId}/`)) throw new PresupuestoError("El archivo no corresponde a este presupuesto.", 400);
  // 20/12: no se pisa el archivo de un envío en curso ni de uno que se cortó y ya había salido.
  await soltarPorDecisionTuya(s, b);
  let programado: Date | null = null;
  if (input.programadoPara) {
    const { calendar } = await loadContactCalendar();
    const v = validarProgramacion(input.programadoPara, new Date(), calendar);
    if (!v.ok) throw new PresupuestoError(v.error, 400);
    programado = v.instante;
  }
  const guardadoArchivo = exigirParaElPanel(
    await s
      .from("marketing_budgets")
      .update({
        estado: "listo",
        archivo_path: input.archivoPath,
        archivo_nombre: input.archivoNombre.slice(0, 200),
        archivo_mime: input.archivoMime ?? null,
        monto: input.monto ?? null,
        moneda: input.moneda ?? null,
        alcance: input.alcance?.slice(0, 2000) ?? null,
        plazo_entrega: input.plazo?.slice(0, 200) ?? null,
        notas: input.notas?.slice(0, 2000) ?? null,
        adjuntos: (input.adjuntos ?? [])
          .filter((a) => typeof a?.path === "string" && a.path.startsWith(`presupuesto-${input.budgetId}/`) && tipoMedio(a.path))
          .slice(0, 10)
          .map((a) => ({ path: a.path, nombre: String(a.nombre ?? "").slice(0, 200) })),
        listo_at: ahora(),
        updated_at: ahora(),
      })
      .eq("id", input.budgetId)
      // 20/12: solo si sigue libre; si en el medio salió o lo tomó un envío, no se pisa nada.
      .in("estado", ["pedido", "listo"])
      .is("enviado_at", null)
      .is("envio_reservado_at", null)
      .select("id")
      .maybeSingle(),
    "guardar archivo del presupuesto",
    "No se pudo guardar el presupuesto. Probá de nuevo en un momento."
  );
  if (!guardadoArchivo) throw new PresupuestoError(CAMBIO_EN_EL_MEDIO, 409);
  await registrarVenta((b as any).contact_id, {
    datos: {
      ...(input.monto != null && input.moneda ? { precios_mencionados: [`Presupuesto: ${input.moneda} ${input.monto}`] } : {}),
      ...(input.plazo ? { notas: [`Plazo de entrega ofrecido: ${input.plazo}`] } : {}),
    },
  });
  if (programado) {
    exigirParaElPanel(
      await s
        .from("marketing_budgets")
        .update({ envio_programado_at: programado.toISOString(), programado_procesado_at: null, programado_error: null, resultado_detalle: null, updated_at: ahora() })
        .eq("id", input.budgetId),
      "programar presupuesto",
      "No se pudo programar el envío del presupuesto. Probá de nuevo en un momento."
    );
    return { estado: "programado", detalle: `Presupuesto guardado. Sale solo el ${describirProgramacion(programado)} (hora de Buenos Aires).` };
  }
  // Vuelve a decidir el equipo: se limpia lo que haya quedado de un envío programado que falló o se retuvo.
  await s.from("marketing_budgets").update({ envio_programado_at: null, programado_procesado_at: null, programado_error: null, resultado_detalle: null, updated_at: ahora() }).eq("id", input.budgetId);
  return despacharPresupuesto(input.budgetId, "equipo");
}

/**
 * Manda un presupuesto «listo» con su archivo: con la ventana de 24 h abierta
 * sale el documento; si no, la plantilla de aviso y el archivo queda para
 * cuando la persona responda. 25/12: por QR no hay ventana, sale el documento.
 */
async function despacharPresupuesto(budgetId: string, quien: "sistema" | "equipo"): Promise<Despacho<"enviado" | "aviso_enviado" | "listo">> {
  const s = createAdminClient();
  const input = { budgetId };
  const listo = exigir(await s.from("marketing_budgets").select("*").eq("id", budgetId).maybeSingle(), "leer el presupuesto a enviar");
  if (!listo || (listo as any).estado !== "listo" || !(listo as any).archivo_path) throw new PresupuestoError("El presupuesto no tiene archivo cargado o ya no está listo.", 409);
  // Contestó que no mientras se intentaba mandar: solo, no sale.
  if (quien === "sistema" && retenidoPorRechazo(listo as any)) throw new PresupuestoRetenido(motivoDelRechazo(listo as any));
  const { conv, ultimoEntrante } = await conversacionDe(listo);
  // 25/12: antes de elegir por dónde sale. La plantilla de aviso también es escribirle a la persona.
  await exigirContactoHabilitado((conv as any).contact_id, (conv as any).id, quien);
  const salida = await lineaDeSalida((conv as any).id, quien);
  const porQr = salida.proveedor === "wasender";
  if (porQr || ventanaAbierta(ultimoEntrante)) {
    const envio = await enviarDocumento(listo, conv, quien, salida);
    const como = !envio.guardado
      ? "El presupuesto se envió, pero no se pudo guardar su estado en la base: no lo vuelvas a mandar y revisalo en la lista."
      : porQr
        ? "El presupuesto se envió por la línea del chat."
        : "La ventana de 24 h estaba abierta: el presupuesto se envió.";
    return { estado: "enviado", detalle: `${como} ${textoQuienSigue(envio.sigueElAsistente)}${avisoDeAdjuntos(envio)}`, sigueElAsistente: envio.sigueElAsistente };
  }
  // Fuera de la ventana: plantilla aprobada de aviso.
  const tpl = exigir(
    await s.from("whatsapp_templates").select("name, language, status").eq("name", PLANTILLA_PRESUPUESTO).eq("status", "APPROVED").limit(1).maybeSingle(),
    "leer la plantilla de aviso del presupuesto"
  );
  if (!tpl) {
    await s.from("marketing_budgets").update({ plantilla_pendiente: true, updated_at: ahora() }).eq("id", input.budgetId);
    return { estado: "listo", detalle: `La ventana de 24 h está cerrada y la plantilla ${PLANTILLA_PRESUPUESTO} todavía no figura aprobada en el catálogo. El archivo quedó listo y se envía apenas la persona escriba.` };
  }
  const nombre = (conv.contacts?.full_name ?? "").split(" ")[0] || "¿cómo estás?";
  const negocio = (conv.contacts?.qualification_data?.rubro_buscado as string) || "tu negocio";
  const destino = await claveDeEnvio(conv, s, { conexionDeSiempre: true });
  if (!destino.ok) return { estado: "listo", detalle: `El archivo quedó listo pero no se mandó nada. ${destino.motivo}` };
  const credentialKey = destino.clave;
  whatsappCredentials("marketing", credentialKey); // sin claves lanza acá, antes de cambiar la línea y de reservar
  await destino.pasar();
  const reservaAt = await reservarEnvio(s, listo, quien, true);
  let r: any;
  try {
    r = await sendWhatsAppTemplate("marketing", conv.contacts?.phone, (tpl as any).name, (tpl as any).language, [nombre, negocio], { credentialKey });
  } catch (err) {
    if (estadoDeLaFalla(err) === "no_salio") {
      await soltarReserva(s, budgetId, reservaAt, { programado_error: null });
      throw err;
    }
    console.error(`[presupuesto] No se sabe si salió el aviso del presupuesto ${budgetId}:`, (err as Error)?.message ?? err);
    await soltarReserva(s, budgetId, reservaAt, { plantilla_pendiente: true });
    throw new PresupuestoError(AVISO_EN_DUDA, 409);
  }
  await insertMessageRow(s, {
    conversation_id: conv.id,
    sender_type: "admin",
    direction: "saliente",
    body: `[Plantilla ${PLANTILLA_PRESUPUESTO}] Aviso de presupuesto listo.`,
    external_message_id: r?.messages?.[0]?.id ?? null,
    delivery_status: "enviado",
    delivery_status_at: reservaAt,
    created_at: reservaAt, // antes de llamar a Meta, como el documento
    origin: "atencion_humana",
  });
  const soltar = () => soltarReserva(s, budgetId, reservaAt, { plantilla_pendiente: true, programado_error: null });
  if (!(await soltar())) await soltar();
  return { estado: "aviso_enviado", detalle: "La ventana estaba cerrada: salió la plantilla de aviso. El archivo se envía solo apenas la persona responda." };
}

/**
 * Al llegar un mensaje: si hay un presupuesto listo esperando, se envía ahora
 * (ventana abierta). Desde el 21/10 también sale el programado aunque todavía
 * no haya llegado su hora: si la persona escribe, se aprovecha la conversación
 * (pedido de la responsable). El asistente retoma la venta solo si el chat no
 * lo tiene una persona; `sigueElAsistente` es null si no se entregó nada o si
 * la base no lo confirmó. `entregado` es si salió ahora: uno que ya había salido
 * antes de un corte da false y puede dejar el chat en el asistente.
 */
export async function entregarPresupuesto(conversationId: string): Promise<{ entregado: boolean; sigueElAsistente: boolean | null }> {
  const nada = { entregado: false, sigueElAsistente: null };
  const s = createAdminClient();
  const conv = exigir(
    await s
      .from("conversations")
      .select("id, contact_id, area, line_id, contacts(full_name, phone, qualification_data), channels(type), profile_lines(credential_key, active)")
      .eq("id", conversationId)
      .maybeSingle(),
    "leer la conversación del presupuesto pendiente"
  );
  if (!conv || (conv as any).area !== "marketing") return nada;
  const contactId = (conv as any).contact_id as string;
  const b = exigir(
    await s
    .from("marketing_budgets")
    .select("*")
    .eq("contact_id", contactId)
    .eq("estado", "listo")
    .not("archivo_path", "is", null)
    .is("enviado_at", null)
    // 20/12: no toma uno que se está mandando; sí uno con la reserva vencida (al reservar se mira si ya había salido).
    .or(`envio_reservado_at.is.null,envio_reservado_at.lt.${corteReservaVencida(new Date())}`)
    .order("listo_at", { ascending: true })
    .limit(1)
    .maybeSingle(),
    "leer el presupuesto pendiente"
  ) as any;
  // 25/12: si antes contestó que no, lo decide una persona aunque después escriba otra cosa.
  if (!b || retenidoPorRechazo(b)) return nada;
  // 26/12: escribió por una red. El documento va por su hilo de WhatsApp y con la ventana de ESE hilo; si está cerrada sigue
  // pendiente, sin mandar la plantilla: ya salió al cargarlo o sale a su hora.
  const porOtroCanal = ((conv as any).channels?.type ?? "whatsapp") !== "whatsapp";
  const hilo = porOtroCanal ? await conversacionDe(b) : { conv: conv as any, ultimoEntrante: null };
  if (porOtroCanal && hilo.conv.channels?.type !== "whatsapp") return nada; // no dejó teléfono
  const salida = await salidaDeConversacion(hilo.conv.id);
  if (porOtroCanal && salida.proveedor !== "wasender" && !ventanaAbierta(hilo.ultimoEntrante)) return nada;
  const antes = porOtroCanal ? await mirarChats(s, contactId) : null;
  /** Quien llama pregunta por el chat donde escribió, no por el hilo por el que salió el documento. */
  const quienSigueAca = async (enElHilo: boolean | null) => (porOtroCanal ? retomarSalvoPersona(s, { id: conversationId, contact_id: contactId }, antes) : enElHilo);
  const programadoPendiente = !!(b as any).envio_programado_at && !(b as any).programado_procesado_at;
  if (programadoPendiente) {
    // Se toma el programado para que el latido no lo mande otra vez.
    const marca = ahora();
    const { data: tomado } = await s
      .from("marketing_budgets")
      .update({ programado_procesado_at: marca, updated_at: marca })
      .eq("id", (b as any).id)
      .is("programado_procesado_at", null)
      .select("id")
      .maybeSingle();
    if (!tomado) return nada; // el latido lo está mandando en este momento
  }
  try {
    const { sigueElAsistente } = await enviarDocumento(b, hilo.conv, "sistema", salida);
    return { entregado: true, sigueElAsistente: await quienSigueAca(sigueElAsistente) };
  } catch (err) {
    // Había salido antes de un corte y recién ahora el chat volvió al asistente: que conteste este mensaje.
    if (err instanceof PresupuestoYaSalio && (await quienSigueAca(err.sigueElAsistente))) return { entregado: false, sigueElAsistente: true };
    // Contestó que no mientras se preparaba el envío: ya quedó retenido y a la vista.
    if (err instanceof PresupuestoRetenido) return nada;
    // No se sabe si salió: no vuelve a su hora ni se reintenta; ya quedó a la vista.
    if (err instanceof PresupuestoEnDuda) return nada;
    // Si falla, el programado vuelve a quedar para su hora.
    if (programadoPendiente) {
      await anotar(
        s.from("marketing_budgets").update({ programado_procesado_at: null, updated_at: ahora() }).eq("id", (b as any).id),
        `devolver a su hora el presupuesto programado ${(b as any).id}`
      );
    }
    throw err;
  }
}

const RETENIDO_POR_RECHAZO = "la persona contestó que no";

/**
 * El motivo si la persona contestó que no, o "". Va en `programado_error`; si en ese momento el envío estaba en curso o en
 * duda, en `resultado_detalle`, para no pisar la duda. Pura.
 */
export const motivoDelRechazo = (b: { programado_error?: string | null; resultado_detalle?: string | null }): string =>
  [b.programado_error, b.resultado_detalle].find((x) => x?.startsWith(RETENIDO_POR_RECHAZO)) ?? "";

/** ¿Quedó retenido porque la persona contestó que no? Se suelta cuando el equipo lo reprograma, lo recarga o lo manda. Pura. */
export function retenidoPorRechazo(b: { programado_error?: string | null; resultado_detalle?: string | null }): boolean {
  return !!motivoDelRechazo(b);
}

/**
 * 25/12: la persona contestó que no (o que no le escriban) con un presupuesto listo esperando. No se le manda ni ahora ni a
 * la hora programada: queda «listo» con el motivo a la vista y se le avisa una vez al equipo, que decide.
 * 26/12: si justo estaba saliendo o no se sabe si salió, eso no se pisa: el motivo va aparte y el aviso lo dice.
 */
export async function retenerPresupuestoPorRechazo(contactId: string, motivo: string): Promise<boolean> {
  const s = createAdminClient();
  const listos = (exigir(await s.from("marketing_budgets").select("id, programado_error, resultado_detalle").eq("contact_id", contactId).eq("estado", "listo").is("enviado_at", null), "buscar presupuestos listos") ?? []) as { id: string; programado_error: string | null; resultado_detalle: string | null }[];
  const ids = listos.filter((b) => !retenidoPorRechazo(b)).map((b) => b.id);
  if (!ids.length) return false;
  const marca = ahora();
  const contesto = `${RETENIDO_POR_RECHAZO} («${motivo}»)`;
  const retener = async (cambios: Record<string, unknown>, cuales: string[], sinReserva: boolean) => {
    if (!cuales.length) return [];
    let q = s.from("marketing_budgets").update({ programado_procesado_at: marca, ...cambios, updated_at: marca }).in("id", cuales).eq("estado", "listo").is("enviado_at", null);
    if (sinReserva) q = q.is("envio_reservado_at", null);
    return ((exigir(await q.select("id"), "retener el presupuesto de quien contestó que no") ?? []) as { id: string }[]).map((b) => b.id);
  };
  const retenidos = await retener({ programado_error: contesto }, ids, true);
  const saliendo = await retener({ resultado_detalle: contesto }, ids.filter((id) => !retenidos.includes(id)), false);
  if (!retenidos.length && !saliendo.length) return false;
  const aviso = saliendo.length
    ? `Contestó que no («${motivo}») con un presupuesto saliendo o sin confirmar: puede que le haya llegado. Miralo en «Pide presupuesto».`
    : `Tenía un presupuesto listo y contestó que no («${motivo}»). No se le mandó: decidí si se lo mandás igual o lo anulás en «Pide presupuesto».`;
  await notifyMarketingHandoff(contactId, aviso, "atender").catch((err) =>
    console.error(`[presupuesto] No se pudo avisar el rechazo del contacto ${contactId}:`, (err as Error)?.message ?? err)
  );
  return true;
}

/**
 * Lo mismo para la recepción (`inbound.ts`), que solo pregunta si tiene que dejar contestar al asistente. No dice
 * si el presupuesto salió: en un chat que tiene una persona sale igual y devuelve false.
 */
export async function entregarPresupuestoPendiente(conversationId: string): Promise<boolean> {
  return (await entregarPresupuesto(conversationId)).sigueElAsistente === true;
}

/** Mira si un envío que quedó cortado había salido: si salió, lo marca como enviado; si no figura, queda en duda. */
async function revisarReservaVencida(s: Db, budget: any): Promise<"marcado" | "salio_sin_marcar" | "en_duda" | "era_el_aviso" | "nada"> {
  const fila = exigir(
    await s.from("marketing_budgets").select("enviado_at, envio_reservado_at, programado_error").eq("id", budget.id).maybeSingle(),
    `leer la reserva del presupuesto ${budget.id}`
  ) as FilaDeReserva | null;
  if (!fila || (estadoReservaEnvio(fila, new Date()) !== "vencida" && !estaEnDuda(fila))) return "nada";
  // Se cortó mandando la plantilla de aviso: el documento no salió y sigue listo.
  if (fila.programado_error === AVISO_EN_DUDA) return (await soltarReserva(s, budget.id, fila.envio_reservado_at as string)) ? "era_el_aviso" : "nada";
  const envio = await buscarEnvioPrevio(s, budget, fila.envio_reservado_at as string);
  if (envio) return (await marcarEnviadoTrasCorte(s, budget, envio)).marcado ? "marcado" : "salio_sin_marcar";
  if (!estaEnDuda(fila)) await anotarEnDuda(s, budget.id, fila.envio_reservado_at as string);
  return "en_duda";
}

/**
 * Vas a volver a cargarlo, mandarlo o programarlo. Si había quedado en duda, suelta la reserva: ya viste el aviso y lo
 * decidís vos. Si el aviso recién aparece ahora, primero te lo muestra. Lanza si se está enviando o si ya había salido.
 */
async function soltarPorDecisionTuya(s: Db, b: any): Promise<void> {
  const reserva = estadoReservaEnvio({ envio_reservado_at: b.envio_reservado_at ?? null }, new Date());
  if (reserva === "libre") return;
  if (reserva === "en_curso" && !estaEnDuda(b)) throw new PresupuestoError("Este presupuesto se está enviando en este momento.", 409);
  const hecho = await revisarReservaVencida(s, b);
  if (hecho === "marcado") throw new PresupuestoYaSalio(true);
  if (hecho === "salio_sin_marcar") throw new PresupuestoYaSalio(false);
  if (hecho === "era_el_aviso") return;
  if (hecho === "en_duda" && !estaEnDuda(b)) throw new PresupuestoEnDuda();
  const soltada =
    hecho === "en_duda" &&
    exigirParaElPanel(
      await s
        .from("marketing_budgets")
        .update({ envio_reservado_at: null, programado_error: null, updated_at: ahora() })
        .eq("id", b.id)
        .is("enviado_at", null)
        .eq("envio_reservado_at", b.envio_reservado_at)
        .select("id")
        .maybeSingle(),
      "soltar la reserva del presupuesto en duda",
      "No se pudo preparar el envío del presupuesto. Probá de nuevo en un momento."
    );
  if (!soltada) throw new PresupuestoError(CAMBIO_EN_EL_MEDIO, 409);
}

/**
 * 20/12: reservas de envío que quedaron colgadas (el servidor se cortó entre la reserva y el final). Si el documento
 * figura en la conversación, se marca como enviado. 25/12: si no figura, no se manda de nuevo: queda en duda, a la
 * vista. Una falla no traba el latido.
 */
async function recuperarReservasVencidas(s: Db, ids: string[], hastaMs: number): Promise<{ recuperados: number; pendientes: string[] }> {
  let recuperados = 0;
  const pendientes: string[] = [];
  for (const id of ids) {
    if (Date.now() > hastaMs) {
      pendientes.push(`Presupuesto ${id}: el envío cortado se revisa en el próximo latido (no alcanzó el tiempo).`);
      continue;
    }
    try {
      const b = exigir(await s.from("marketing_budgets").select("*").eq("id", id).maybeSingle(), `leer el presupuesto ${id}`) as any;
      if (!b || b.estado !== "listo") continue;
      const hecho = await revisarReservaVencida(s, b);
      if (hecho === "marcado") recuperados++;
      else if (hecho === "salio_sin_marcar") pendientes.push(`Presupuesto ${id}: el documento ya había salido pero no se pudo guardar como enviado; se revisa de nuevo.`);
      else if (hecho === "era_el_aviso") pendientes.push(`Presupuesto ${id}: ${AVISO_EN_DUDA}`);
      else if (hecho === "en_duda") pendientes.push(`Presupuesto ${id}: ${TEXTO_EN_DUDA}. No se reenvía solo: resolvelo en Presupuestos.`);
    } catch (err: any) {
      const detalle = String(err?.message ?? err).slice(0, 300);
      console.error(`[presupuesto] No se pudo revisar el envío cortado del presupuesto ${id}: ${detalle}`);
      pendientes.push(`Presupuesto ${id}: ${detalle}`);
    }
  }
  return { recuperados, pendientes };
}

/**
 * Latido: manda los presupuestos programados cuya hora ya llegó (21/10).
 * Respeta la pausa general y el horario de salidas de la empresa (si el
 * latido llega tarde y ya son las 21, espera a la próxima franja). Cada uno
 * se toma una sola vez (marca atómica): si el envío falla, queda el error a
 * la vista y no se reintenta solo.
 * 20/12: también revisa los envíos que quedaron cortados (reserva vencida), con las mismas reglas.
 */
export async function enviarPresupuestosProgramados(
  ahoraFecha = new Date(),
  limite = 3,
  /** Hasta cuándo (epoch en ms) se puede empezar un envío: después queda para el próximo latido (20/12). */
  opciones: { hastaMs?: number } = {}
): Promise<{ enviados: number; pendientes: string[]; recuperados: number }> {
  const hastaMs = opciones.hastaMs ?? Number.POSITIVE_INFINITY;
  const s = createAdminClient();
  const { data: vencidos } = await s
    .from("marketing_budgets")
    .select("id")
    .eq("estado", "listo")
    .not("archivo_path", "is", null)
    .is("programado_procesado_at", null)
    .lte("envio_programado_at", ahoraFecha.toISOString())
    .order("envio_programado_at", { ascending: true })
    .limit(limite);
  const { data: cortados, error: errorCortados } = await s
    .from("marketing_budgets")
    .select("id")
    .eq("estado", "listo")
    .not("archivo_path", "is", null)
    .is("enviado_at", null)
    .lt("envio_reservado_at", corteReservaVencida(ahoraFecha))
    // Los que ya están en duda te esperan a vos: si no, ocuparían el cupo de todos los latidos.
    .or(`programado_error.is.null,programado_error.neq."${TEXTO_EN_DUDA}"`)
    .order("envio_reservado_at", { ascending: true })
    .limit(limite);
  if (errorCortados) console.error(`[presupuesto] No se pudieron leer los envíos cortados: ${errorCortados.message ?? "error de la base"}`);
  const programados = (vencidos ?? []) as { id: string }[];
  const cortadosIds = ((cortados ?? []) as { id: string }[]).map((c) => c.id);
  if (!programados.length && !cortadosIds.length) return { enviados: 0, pendientes: [], recuperados: 0 };
  const total = programados.length + cortadosIds.length;
  const pausa = await getAutomationPause();
  if (pausa.outboundPaused) return { enviados: 0, pendientes: [`${total} presupuesto(s) retenido(s) por la pausa general`], recuperados: 0 };
  const { calendar } = await loadContactCalendar(ahoraFecha);
  if (!isContactAllowed(ahoraFecha, calendar)) return { enviados: 0, pendientes: [`${total} presupuesto(s) esperan la próxima franja de envío`], recuperados: 0 };

  let enviados = 0;
  const pendientes: string[] = [];
  for (const v of programados) {
    if (Date.now() > hastaMs) {
      pendientes.push(`Presupuesto ${v.id}: sale en el próximo latido (no alcanzó el tiempo).`);
      continue;
    }
    const marca = ahora();
    const { data: tomado } = await s
      .from("marketing_budgets")
      .update({ programado_procesado_at: marca, updated_at: marca })
      .eq("id", v.id)
      .is("programado_procesado_at", null)
      .select("id")
      .maybeSingle();
    if (!tomado) continue; // otro latido ya lo tomó
    try {
      const r = await despacharPresupuesto(v.id, "sistema");
      if (r.estado !== "listo") enviados++;
      else pendientes.push(r.detalle);
    } catch (err: any) {
      // Una reserva cortada que resultó ya enviada y quedó marcada no es una falla.
      if (err instanceof PresupuestoYaSalio && err.marcado) {
        enviados++;
        continue;
      }
      const detalle = String(err?.message ?? err).slice(0, 500);
      if (err instanceof PresupuestoEnDuda) {
        pendientes.push(`Presupuesto ${v.id}: ${TEXTO_EN_DUDA}. No se reenvía solo: resolvelo en Presupuestos.`);
        continue; // ya quedó anotado
      }
      // 25/12: una lectura que falló es de antes del envío: vuelve a su hora y se intenta en el próximo latido.
      if (esFallaDeBase(err) && (await anotar(s.from("marketing_budgets").update({ programado_procesado_at: null, updated_at: ahora() }).eq("id", v.id).is("enviado_at", null), `devolver a su hora el presupuesto programado ${v.id}`))) {
        pendientes.push(`Presupuesto ${v.id}: no se pudo leer la base, se reintenta en el próximo latido.`);
        continue;
      }
      await anotar(
        s.from("marketing_budgets").update({ programado_error: detalle, updated_at: ahora() }).eq("id", v.id),
        `guardar el error del presupuesto programado ${v.id}`
      );
      pendientes.push(detalle);
    }
  }
  let recuperados = 0;
  if (cortadosIds.length) {
    const r = await recuperarReservasVencidas(s, cortadosIds, hastaMs);
    recuperados = r.recuperados;
    pendientes.push(...r.pendientes);
  }
  return { enviados, pendientes, recuperados };
}

/** Cambia la hora programada, la quita o lo manda ya («ahora»). «ya_salio»: estaba en duda y sabés que le llegó. */
export async function reprogramarPresupuesto(budgetId: string, cuando: string): Promise<Despacho<string>> {
  const s = createAdminClient();
  const { data: b } = await s.from("marketing_budgets").select("*").eq("id", budgetId).maybeSingle();
  if (!b) throw new PresupuestoError("Presupuesto inexistente.", 404);
  if ((b as any).estado !== "listo" || !(b as any).archivo_path) throw new PresupuestoError("Solo se puede reprogramar un presupuesto con archivo que todavía no salió.", 409);
  if (cuando === "ya_salio") {
    if (!estaEnDuda(b as any)) throw new PresupuestoError("Este presupuesto ya no está en duda. Recargá la lista.", 409);
    const r = await marcarEnviadoTrasCorte(s, b, { created_at: (b as any).envio_reservado_at });
    if (!r.marcado) throw new PresupuestoError("No se pudo guardar. Probá de nuevo en un momento.", 500);
    return { estado: "enviado", detalle: `Quedó como enviado. ${textoQuienSigue(r.sigueElAsistente)}`, sigueElAsistente: r.sigueElAsistente };
  }
  if (cuando === "ahora") {
    await soltarPorDecisionTuya(s, b);
    await s.from("marketing_budgets").update({ envio_programado_at: null, programado_procesado_at: null, programado_error: null, resultado_detalle: null, updated_at: ahora() }).eq("id", budgetId);
    return despacharPresupuesto(budgetId, "equipo");
  }
  const { calendar } = await loadContactCalendar();
  const v = validarProgramacion(cuando, new Date(), calendar);
  if (!v.ok) throw new PresupuestoError(v.error, 400);
  await soltarPorDecisionTuya(s, b);
  exigirParaElPanel(
    await s
      .from("marketing_budgets")
      .update({ envio_programado_at: v.instante.toISOString(), programado_procesado_at: null, programado_error: null, resultado_detalle: null, plantilla_pendiente: false, updated_at: ahora() })
      .eq("id", budgetId),
    "reprogramar presupuesto",
    "No se pudo reprogramar el envío del presupuesto. Probá de nuevo en un momento."
  );
  return { estado: "programado", detalle: `Reprogramado: sale el ${describirProgramacion(v.instante)} (hora de Buenos Aires).` };
}

/**
 * Presupuesto cargado por el equipo sin que la persona lo haya pedido por el
 * agente (21/10): se abre sobre una conversación de Marketing existente.
 */
export async function crearPresupuestoManual(input: { conversationId: string; detalle: string }): Promise<{ id: string; nuevo: boolean }> {
  const s = createAdminClient();
  const { data: conv } = await s.from("conversations").select("id, contact_id, area").eq("id", input.conversationId).maybeSingle();
  if (!conv || (conv as any).area !== "marketing") throw new PresupuestoError("Elegí una conversación de Kocos Marketing.", 400);
  const { data: opp } = await s.from("opportunities").select("id").eq("contact_id", (conv as any).contact_id).eq("area", "marketing").order("created_at", { ascending: false }).limit(1).maybeSingle();
  return pedirPresupuesto({
    contactId: (conv as any).contact_id,
    opportunityId: (opp as any)?.id ?? null,
    conversationId: (conv as any).id,
    detalle: input.detalle.trim() || "Presupuesto cargado por el equipo",
    desdeElEquipo: true,
  });
}

/** De qué presupuesto se habla: el más nuevo que siga abierto y, si no hay, el último (25/12). Recibe del más nuevo al más viejo. Pura. */
export function presupuestoVigente<T extends { estado: string }>(delMasNuevo: T[]): T | null {
  return delMasNuevo.find((p) => ["pedido", "listo", "enviado"].includes(p.estado)) ?? delMasNuevo[0] ?? null;
}

/** Guía de venta + presupuesto para el contexto del agente de Marketing. */
export async function briefVenta(contactId: string): Promise<string> {
  const lead = await getLeadByContact(contactId);
  if (!lead || lead.sale_stage == null) return "";
  // Contactados con la apertura vieja (antes del 16/10): los guía buildMarketingBrief.
  if (lead.source_kind === "scraper" && !lead.extraction_id && lead.sale_stage === "apertura") return "";
  const profile = await getProfile(RUBRO_IDS.marketing);
  const { data: presupuestos } = await createAdminClient()
    .from("marketing_budgets")
    .select("estado, monto, moneda, alcance, plazo_entrega")
    .eq("contact_id", contactId)
    .order("pedido_at", { ascending: false })
    .limit(20);
  const b = presupuestoVigente((presupuestos ?? []) as { estado: string }[]);
  const lineas = guiaVenta({
    etapa: lead.sale_stage,
    origen: lead.source_kind === "directa" ? "directa" : "scraper",
    presentacion: profile?.agent_presentation_name?.trim() ?? "",
    marca: profile?.brand_name?.trim() ?? "",
    analisisListo: lead.analysis_status === "listo",
    presupuesto: b ? { estado: (b as any).estado, monto: (b as any).monto != null ? Number((b as any).monto) : null, moneda: (b as any).moneda, alcance: (b as any).alcance, plazo: (b as any).plazo_entrega } : null,
  });
  const d = lead.sale_data ?? {};
  const sabido = [
    d.necesidad ? `Necesidad: ${d.necesidad}` : null,
    d.servicios_conversados?.length ? `Servicios conversados: ${d.servicios_conversados.join(", ")}` : null,
    d.objeciones?.length ? `Objeciones: ${d.objeciones.join("; ")}` : null,
    d.plazo_deseado ? `Plazo deseado: ${d.plazo_deseado}` : null,
  ].filter(Boolean);
  return ["=== VENTA CONSULTIVA (etapa: " + lead.sale_stage + ") ===", ...lineas, ...(sabido.length ? ["Lo que ya sabés:", ...sabido] : [])].join("\n");
}
