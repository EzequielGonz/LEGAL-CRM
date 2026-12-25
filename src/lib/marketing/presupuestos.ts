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
import { createAdminClient } from "@/lib/supabase/admin";
import { getProfile } from "@/lib/profiles";
import { RUBRO_IDS } from "@/lib/rubros";
import { sendWhatsAppMedia, sendWhatsAppTemplate, whatsappCredentials } from "@/lib/whatsapp/client";
import { enlaceFirmado, tipoMedio } from "@/lib/adjuntos/salientes";
import { insertMessageRow } from "@/lib/messaging";
import { manualContactCheck } from "@/lib/detention";
import { getLeadByContact, logMarketingEvent } from "./leads";
import { anotar, exigir, type ErrorBase } from "@/lib/base/resultado";
import { derivarPorPresupuesto } from "./derivar-presupuesto";
import { getAutomationPause } from "@/lib/automation-pause";
import { loadContactCalendar } from "@/lib/contacto/calendario";
import { isContactAllowed } from "@/lib/contacto/reglas";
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
import { exigirSalida } from "@/lib/entorno/salidas";

export const BUCKET_PRESUPUESTOS = "presupuestos";

/** Documento por enlace (solo dentro de la ventana de 24 h). Meta lo descarga del enlace firmado. */
async function sendWhatsAppDocument(to: string, link: string, filename: string, caption: string, credentialKey: string | null) {
  exigirSalida("whatsapp", to);
  const { phoneNumberId, accessToken } = whatsappCredentials("marketing", credentialKey);
  const res = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", to, type: "document", document: { link, filename: filename.slice(0, 200), caption: caption.slice(0, 1000) } }),
    signal: AbortSignal.timeout(20_000),
  });
  const raw = await res.text();
  if (!res.ok) throw new PresupuestoError(`WhatsApp no aceptó el documento (${res.status}): ${raw.slice(0, 300)}`, 502);
  const j = raw ? JSON.parse(raw) : {};
  if (!j?.messages?.[0]?.id) throw new PresupuestoError("Meta respondió sin el identificador del mensaje: no se puede confirmar el envío.", 502);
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

const ahora = () => new Date().toISOString();
/** En `messages.metadata`: el documento salió porque la persona escribió (`enviarDocumento`). La lee Prioritarios. */
export const MARCA_PRESUPUESTO_AL_ESCRIBIR = "presupuesto_al_escribir";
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

/** Pedido de presupuesto desde la conversación (herramienta del agente). */
export async function pedirPresupuesto(input: {
  contactId: string;
  opportunityId: string | null;
  conversationId: string;
  detalle: string;
  servicios?: string[];
  presupuestoMencionado?: string | null;
  urgencia?: string | null;
}) {
  const s = createAdminClient();
  const lead = await getLeadByContact(input.contactId);
  // 19/12 (tanda T5): con la base caída, «no hay pedido abierto» duplicaría el pedido. Se lanza antes de escribir.
  const abierto = exigir(
    await s
      .from("marketing_budgets")
      .select("id")
      .eq("contact_id", input.contactId)
      .in("estado", ["pedido", "listo"])
      .limit(1)
      .maybeSingle(),
    "buscar pedido abierto"
  );
  if (abierto) return { id: (abierto as any).id as string, nuevo: false };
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

/** Presupuesto aprobado en la conversación → cerrado. */
export async function aprobarPresupuesto(input: { contactId: string; evidencia: string }) {
  const s = createAdminClient();
  const b = exigir(
    await s
      .from("marketing_budgets")
      .select("id")
      .eq("contact_id", input.contactId)
      .in("estado", ["enviado", "listo", "pedido"])
      .order("pedido_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    "buscar el presupuesto a aprobar"
  );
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
  let sigueElAsistente: boolean | null = null;
  const marcado = await anotar(
    s
      .from("marketing_budgets")
      .update({ estado: "enviado", enviado_at: enviadoAt, enviado_via: budget.plantilla_pendiente ? "plantilla" : "ventana", plantilla_pendiente: false, updated_at: ahora() })
      .eq("id", budget.id)
      .is("enviado_at", null),
    `marcar enviado el presupuesto ${budget.id} que había salido antes de cortarse el servidor`
  );
  if (marcado) {
    // Sin la hora del envío: después de esa pudo escribir la persona y el chat bajaría en la lista.
    if (conversationId) sigueElAsistente = await retomarSalvoPersona(s, conversationId, null);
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
 * documento figura en la conversación se marca como enviado; si no, se toma de nuevo y sale.
 */
async function reservarEnvio(s: Db, budget: any): Promise<string> {
  for (let intento = 0; intento < 2; intento++) {
    const reservaAt = ahora();
    const tomada = exigirParaElPanel(
      await s
        .from("marketing_budgets")
        .update({ envio_reservado_at: reservaAt, updated_at: reservaAt })
        .eq("id", budget.id)
        .is("enviado_at", null)
        .is("envio_reservado_at", null)
        .select("id")
        .maybeSingle(),
      "reservar el envío del presupuesto",
      "No se pudo preparar el envío del presupuesto. Probá de nuevo en un momento."
    );
    if (tomada) return reservaAt;
    const fila = exigirParaElPanel(
      await s.from("marketing_budgets").select("enviado_at, envio_reservado_at").eq("id", budget.id).maybeSingle(),
      "leer la reserva del presupuesto",
      "No se pudo preparar el envío del presupuesto. Probá de nuevo en un momento."
    ) as { enviado_at: string | null; envio_reservado_at: string | null } | null;
    if (!fila) throw new PresupuestoError("Presupuesto inexistente.", 404);
    const estado = estadoReservaEnvio(fila, new Date());
    if (estado === "enviado") throw new PresupuestoError("Este presupuesto ya salió.", 409);
    if (estado === "en_curso") throw new PresupuestoError("Este presupuesto se está enviando en este momento.", 409);
    if (estado === "libre") continue; // otro proceso soltó la reserva entre las dos consultas: se prueba de nuevo
    // Reserva vencida: ¿el documento salió igual? Se busca su mensaje después de la reserva.
    const envio = await buscarEnvioPrevio(s, budget, fila.envio_reservado_at as string);
    if (envio) {
      const r = await marcarEnviadoTrasCorte(s, budget, envio);
      throw new PresupuestoYaSalio(r.marcado, r.sigueElAsistente);
    }
    const reservaAt2 = ahora();
    const retomada = exigirParaElPanel(
      await s
        .from("marketing_budgets")
        .update({ envio_reservado_at: reservaAt2, updated_at: reservaAt2 })
        .eq("id", budget.id)
        .is("enviado_at", null)
        .eq("envio_reservado_at", fila.envio_reservado_at as string)
        .select("id")
        .maybeSingle(),
      "retomar el envío del presupuesto",
      "No se pudo preparar el envío del presupuesto. Probá de nuevo en un momento."
    );
    if (retomada) {
      console.warn(`[presupuesto] La reserva del presupuesto ${budget.id} había quedado colgada desde ${fila.envio_reservado_at}: se retoma el envío.`);
      return reservaAt2;
    }
    throw new PresupuestoError("Este presupuesto se está enviando en este momento.", 409);
  }
  throw new PresupuestoError("Este presupuesto se está enviando en este momento.", 409);
}

/**
 * Con el presupuesto enviado, el asistente retoma la venta, salvo que el chat lo tenga una persona:
 * `ai_enabled = false` con `human_takeover_at` (25/12). La pausa de la captación no carga esa hora. La condición
 * viaja en la actualización y no en una lectura previa: así no pisa una toma hecha mientras salía el documento.
 * `sentAt` es la hora del último mensaje del chat; con null no se toca. Nunca lanza. Devuelve si sigue el
 * asistente, o null si la base no lo confirmó.
 */
async function retomarSalvoPersona(s: Db, conversationId: string, sentAt: string | null): Promise<boolean | null> {
  const ultimoMensaje = sentAt ? { last_message_at: sentAt } : {};
  // Primero el chat que nadie tomó (hora vacía) y, si no era ese, el que tiene una hora vieja con el asistente
  // encendido. Van por separado: PostgREST rechaza (42703) un `or` en una actualización que devuelve solo `id`.
  for (const [columna, valor] of [["human_takeover_at", null], ["ai_enabled", true]] as const) {
    let sigue = false;
    const confirmado = await anotar(
      s
        .from("conversations")
        .update({ ai_enabled: true, status: "en_conversacion", ...ultimoMensaje })
        .eq("id", conversationId)
        .is(columna, valor)
        .select("id")
        .maybeSingle()
        .then((r) => {
          sigue = !!r.data;
          return r;
        }),
      `devolver la conversación ${conversationId} al asistente tras enviar el presupuesto`
    );
    if (!confirmado) return null;
    if (sigue) return true;
  }
  if (sentAt) await anotar(s.from("conversations").update(ultimoMensaje).eq("id", conversationId), `anotar la salida del presupuesto en la conversación ${conversationId}`);
  return false;
}

/** Con quién quedó el chat, para el aviso del botón de Presupuestos. */
function textoQuienSigue(sigueElAsistente: boolean | null): string {
  if (sigueElAsistente === null) return "No se pudo confirmar quién sigue el chat: abrilo y fijate.";
  return sigueElAsistente ? "El chat quedó en manos del asistente." : "El chat sigue con vos: el asistente no contesta.";
}

/**
 * Manda el documento del presupuesto. Devuelve si el estado «enviado» quedó guardado y si el chat lo sigue el
 * asistente (`retomarSalvoPersona`).
 *
 * Antes de mandar se reserva el envío (`reservarEnvio`), así una segunda entrega (otro mensaje, el latido o el
 * botón) no lo reenvía. Si el envío falla, la reserva se suelta. Después de enviar nada lanza: primero se
 * guarda el estado «enviado» (se reintenta una vez), después el mensaje en la conversación y los adjuntos.
 *
 * `alEscribir`: el documento sale porque la persona escribió, no porque lo mandaste vos. Queda como último mensaje
 * del chat, pero no contesta lo que ella preguntó: la marca es para que Prioritarios no la dé por atendida. Va
 * siempre, porque el mensaje se guarda antes de saber quién sigue; al leer solo cuenta con el asistente apagado.
 */
async function enviarDocumento(budget: any, conv: any, alEscribir = false): Promise<{ guardado: boolean; sigueElAsistente: boolean | null }> {
  const s = createAdminClient();
  const to = conv.contacts?.phone;
  if (!to) throw new PresupuestoError("El contacto no tiene teléfono.");
  const check = await manualContactCheck(conv.contact_id, conv.id);
  if (!check.allowed) throw new PresupuestoError(check.reason ?? "Contacto detenido.", 409);
  const { data: firmado, error } = await s.storage.from(BUCKET_PRESUPUESTOS).createSignedUrl(budget.archivo_path, 3600);
  if (error || !firmado?.signedUrl) throw new PresupuestoError("No se pudo abrir el archivo guardado.", 500);
  const caption = textoEnvioPresupuesto({ nombre: conv.contacts?.full_name, monto: budget.monto != null ? Number(budget.monto) : null, moneda: budget.moneda, plazo: budget.plazo_entrega });
  const credentialKey = conv.profile_lines?.active ? conv.profile_lines.credential_key : null;
  const reservaAt = await reservarEnvio(s, budget);
  let r: any;
  try {
    r = await sendWhatsAppDocument(to, firmado.signedUrl, budget.archivo_nombre ?? "presupuesto.pdf", caption, credentialKey);
  } catch (err) {
    await anotar(
      s.from("marketing_budgets").update({ envio_reservado_at: null, updated_at: ahora() }).eq("id", budget.id).is("enviado_at", null).eq("envio_reservado_at", reservaAt),
      `liberar la reserva del presupuesto ${budget.id} tras un envío fallido`
    );
    throw err;
  }
  // El documento ya salió: desde acá nada lanza. Lo primero es dejarlo marcado como enviado.
  const sentAt = ahora();
  const marcarEnviado = () =>
    s.from("marketing_budgets").update({ estado: "enviado", enviado_at: sentAt, enviado_via: budget.plantilla_pendiente ? "plantilla" : "ventana", plantilla_pendiente: false, updated_at: sentAt }).eq("id", budget.id);
  // Una falla pasajera de la base no debe dejarlo sin marcar: hasta cuatro intentos en unos 3 segundos.
  let guardado = false;
  for (const [intento, espera] of ESPERAS_GUARDADO_ENVIO.entries()) {
    if (espera) await new Promise((listo) => setTimeout(listo, espera));
    guardado = await anotar(marcarEnviado(), `marcar enviado el presupuesto ${budget.id}${intento ? ` (reintento ${intento})` : ""}`);
    if (guardado) break;
  }
  const marca = { budget_id: String(budget.id), ...(alEscribir ? { [MARCA_PRESUPUESTO_AL_ESCRIBIR]: true } : {}) };
  // El mensaje en la conversación es también la prueba que busca la revisión de una reserva vencida.
  const mensajeDelDocumento = {
    conversation_id: conv.id,
    sender_type: "admin",
    direction: "saliente",
    body: cuerpoMensajePresupuesto(budget.archivo_nombre, caption),
    metadata: marca,
    external_message_id: r?.messages?.[0]?.id ?? null,
    delivery_status: "enviado",
    delivery_status_at: sentAt,
    origin: "atencion_humana",
  };
  let fila = await insertMessageRow(s, mensajeDelDocumento).catch((err) => ({ data: null, error: err }));
  if (fila?.error) fila = await insertMessageRow(s, mensajeDelDocumento).catch((err) => ({ data: null, error: err }));
  if (fila?.error) console.error(`[presupuesto] El presupuesto ${budget.id} salió pero no quedó el mensaje en la conversación:`, fila.error?.message ?? fila.error);
  if (!guardado) {
    console.error(
      `[presupuesto] El presupuesto ${budget.id} salió (${sentAt}) pero no quedó marcado como enviado. La reserva frena un reenvío por 15 minutos${fila?.error ? "; como tampoco quedó el mensaje en la conversación, después puede volver a salir: revisalo" : "; después se marca solo con el mensaje de la conversación"}.`
    );
  }
  // Fotos o videos que acompañan al presupuesto (22/10), después del archivo.
  for (const a of (Array.isArray(budget.adjuntos) ? budget.adjuntos : []) as { path: string; nombre?: string }[]) {
    const kind = tipoMedio(a.path);
    if (!kind) continue;
    try {
      const rm: any = await sendWhatsAppMedia("marketing", to, { kind, link: await enlaceFirmado(a.path) }, { credentialKey });
      await insertMessageRow(s, {
        conversation_id: conv.id,
        sender_type: "admin",
        direction: "saliente",
        body: `[${kind === "image" ? "Foto" : "Video"} del presupuesto${a.nombre ? `: ${a.nombre}` : ""}]`,
        message_type: kind,
        metadata: { saliente_path: a.path, saliente_bucket: "chat-salientes", ...marca },
        external_message_id: rm?.messages?.[0]?.id ?? null,
        delivery_status: "enviado",
        delivery_status_at: ahora(),
        origin: "atencion_humana",
      });
    } catch (err) {
      console.error("[presupuesto] No se pudo enviar un adjunto:", err);
    }
  }
  const sigueElAsistente = await retomarSalvoPersona(s, conv.id, sentAt);
  await registrarVenta(conv.contact_id, { etapa: "presupuesto_enviado" }).catch((err) =>
    console.error(`[presupuesto] El presupuesto ${budget.id} salió pero no se pudo guardar la etapa de venta:`, (err as Error)?.message ?? err)
  );
  // 24/10: con el presupuesto enviado, deja de figurar como «captado para derivar».
  await derivarPorPresupuesto(conv.contact_id, sentAt);
  return { guardado, sigueElAsistente };
}

async function conversacionDe(budget: any) {
  const s = createAdminClient();
  let convId = budget.conversation_id as string | null;
  if (!convId) {
    const { data } = await s.from("conversations").select("id").eq("contact_id", budget.contact_id).eq("area", "marketing").order("last_message_at", { ascending: false, nullsFirst: false }).limit(1).maybeSingle();
    convId = (data as any)?.id ?? null;
  }
  if (!convId) throw new PresupuestoError("No hay conversación de WhatsApp con este contacto.", 409);
  const { data: conv } = await s
    .from("conversations")
    .select("id, contact_id, area, line_id, contacts(full_name, phone, qualification_data), profile_lines(credential_key, active)")
    .eq("id", convId)
    .single();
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
  const reserva = estadoReservaEnvio({ envio_reservado_at: (b as any).envio_reservado_at ?? null }, new Date());
  if (reserva === "en_curso") throw new PresupuestoError("Este presupuesto se está enviando en este momento.", 409);
  if (reserva === "vencida") {
    const hecho = await soltarReservaVencida(s, b);
    if (hecho === "marcado") throw new PresupuestoYaSalio(true);
    if (hecho === "salio_sin_marcar") throw new PresupuestoYaSalio(false);
    if (hecho !== "soltada") throw new PresupuestoError(CAMBIO_EN_EL_MEDIO, 409);
  }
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
        .update({ envio_programado_at: programado.toISOString(), programado_procesado_at: null, programado_error: null, updated_at: ahora() })
        .eq("id", input.budgetId),
      "programar presupuesto",
      "No se pudo programar el envío del presupuesto. Probá de nuevo en un momento."
    );
    return { estado: "programado", detalle: `Presupuesto guardado. Sale solo el ${describirProgramacion(programado)} (hora de Buenos Aires).` };
  }
  await s.from("marketing_budgets").update({ envio_programado_at: null, updated_at: ahora() }).eq("id", input.budgetId);
  return despacharPresupuesto(input.budgetId);
}

/**
 * Manda un presupuesto «listo» con su archivo: con la ventana de 24 h abierta
 * sale el documento; si no, la plantilla de aviso y el archivo queda para
 * cuando la persona responda.
 */
async function despacharPresupuesto(budgetId: string): Promise<Despacho<"enviado" | "aviso_enviado" | "listo">> {
  const s = createAdminClient();
  const input = { budgetId };
  const { data: listo } = await s.from("marketing_budgets").select("*").eq("id", budgetId).single();
  if (!listo || (listo as any).estado !== "listo" || !(listo as any).archivo_path) throw new PresupuestoError("El presupuesto no tiene archivo cargado o ya no está listo.", 409);
  const { conv, ultimoEntrante } = await conversacionDe(listo);
  if (ventanaAbierta(ultimoEntrante)) {
    const { guardado, sigueElAsistente } = await enviarDocumento(listo, conv);
    const salida = guardado
      ? "La ventana de 24 h estaba abierta: el presupuesto se envió."
      : "El presupuesto se envió, pero no se pudo guardar su estado en la base: no lo vuelvas a mandar y revisalo en la lista.";
    return { estado: "enviado", detalle: `${salida} ${textoQuienSigue(sigueElAsistente)}`, sigueElAsistente };
  }
  // Fuera de la ventana: plantilla aprobada de aviso.
  const { data: tpl } = await s.from("whatsapp_templates").select("name, language, status").eq("name", PLANTILLA_PRESUPUESTO).eq("status", "APPROVED").limit(1).maybeSingle();
  if (!tpl) {
    await s.from("marketing_budgets").update({ plantilla_pendiente: true, updated_at: ahora() }).eq("id", input.budgetId);
    return { estado: "listo", detalle: `La ventana de 24 h está cerrada y la plantilla ${PLANTILLA_PRESUPUESTO} todavía no figura aprobada en el catálogo. El archivo quedó listo y se envía apenas la persona escriba.` };
  }
  const nombre = (conv.contacts?.full_name ?? "").split(" ")[0] || "¿cómo estás?";
  const negocio = (conv.contacts?.qualification_data?.rubro_buscado as string) || "tu negocio";
  const credentialKey = conv.profile_lines?.active ? conv.profile_lines.credential_key : null;
  const r: any = await sendWhatsAppTemplate("marketing", conv.contacts?.phone, (tpl as any).name, (tpl as any).language, [nombre, negocio], { credentialKey });
  await insertMessageRow(s, {
    conversation_id: conv.id,
    sender_type: "admin",
    direction: "saliente",
    body: `[Plantilla ${PLANTILLA_PRESUPUESTO}] Aviso de presupuesto listo.`,
    external_message_id: r?.messages?.[0]?.id ?? null,
    delivery_status: "enviado",
    delivery_status_at: ahora(),
    origin: "atencion_humana",
  });
  await s.from("marketing_budgets").update({ plantilla_pendiente: true, updated_at: ahora() }).eq("id", input.budgetId);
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
  const { data: conv } = await s
    .from("conversations")
    .select("id, contact_id, area, line_id, contacts(full_name, phone, qualification_data), profile_lines(credential_key, active)")
    .eq("id", conversationId)
    .maybeSingle();
  if (!conv || (conv as any).area !== "marketing") return nada;
  const b = exigir(
    await s
    .from("marketing_budgets")
    .select("*")
    .eq("contact_id", (conv as any).contact_id)
    .eq("estado", "listo")
    .not("archivo_path", "is", null)
    .is("enviado_at", null)
    // 20/12: no toma uno que se está mandando; sí uno con la reserva vencida (se revisa al reservar).
    .or(`envio_reservado_at.is.null,envio_reservado_at.lt.${corteReservaVencida(new Date())}`)
    .order("listo_at", { ascending: true })
    .limit(1)
    .maybeSingle(),
    "leer el presupuesto pendiente"
  ) as any;
  if (!b) return nada;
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
    const { sigueElAsistente } = await enviarDocumento(b, conv, true);
    return { entregado: true, sigueElAsistente };
  } catch (err) {
    // Había salido antes de un corte y recién ahora el chat volvió al asistente: que conteste este mensaje.
    if (err instanceof PresupuestoYaSalio && err.sigueElAsistente) return { entregado: false, sigueElAsistente: true };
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

/**
 * Lo mismo para la recepción (`inbound.ts`), que solo pregunta si tiene que dejar contestar al asistente. No dice
 * si el presupuesto salió: en un chat que tiene una persona sale igual y devuelve false.
 */
export async function entregarPresupuestoPendiente(conversationId: string): Promise<boolean> {
  return (await entregarPresupuesto(conversationId)).sigueElAsistente === true;
}

/**
 * Suelta una reserva vencida que no se puede retomar ahora (ventana cerrada, contacto detenido, sin
 * conversación, programado para más tarde). Antes mira si el documento salió igual: si salió, lo marca como
 * enviado. Si el presupuesto está programado para más tarde, también lo devuelve a su hora (el latido lo toma).
 */
async function soltarReservaVencida(s: Db, budget: any): Promise<"marcado" | "salio_sin_marcar" | "soltada" | "nada"> {
  const fila = exigir(
    await s.from("marketing_budgets").select("enviado_at, envio_reservado_at").eq("id", budget.id).maybeSingle(),
    `leer la reserva del presupuesto ${budget.id}`
  ) as { enviado_at: string | null; envio_reservado_at: string | null } | null;
  if (!fila || estadoReservaEnvio(fila, new Date()) !== "vencida") return "nada";
  const envio = await buscarEnvioPrevio(s, budget, fila.envio_reservado_at as string);
  if (envio) return (await marcarEnviadoTrasCorte(s, budget, envio)).marcado ? "marcado" : "salio_sin_marcar";
  const cambios: Record<string, unknown> = { envio_reservado_at: null, updated_at: ahora() };
  if (programadoParaMasTarde(budget)) cambios.programado_procesado_at = null;
  const soltada = exigir(
    await s
      .from("marketing_budgets")
      .update(cambios)
      .eq("id", budget.id)
      .is("enviado_at", null)
      .eq("envio_reservado_at", fila.envio_reservado_at as string)
      .select("id")
      .maybeSingle(),
    `soltar la reserva vencida del presupuesto ${budget.id}`
  );
  return soltada ? "soltada" : "nada";
}

/** ¿Está programado para una hora que todavía no llegó? (aunque un mensaje lo haya tomado antes y se cortara). */
function programadoParaMasTarde(budget: any): boolean {
  return !!budget.envio_programado_at && Date.parse(budget.envio_programado_at) > Date.now();
}

/**
 * 20/12: reservas de envío que quedaron colgadas (el servidor se cortó entre la reserva y el envío). Con la
 * ventana de 24 h abierta, el documento sale (la reserva revisa antes si ya había salido); si no, la reserva se
 * suelta y el presupuesto queda «listo» para cuando la persona responda. Una falla no traba el latido: la
 * reserva se suelta igual y queda en el registro.
 */
async function recuperarReservasVencidas(s: Db, ids: string[], hastaMs: number): Promise<{ recuperados: number; pendientes: string[] }> {
  let recuperados = 0;
  const pendientes: string[] = [];
  for (const id of ids) {
    if (Date.now() > hastaMs) {
      pendientes.push(`Presupuesto ${id}: el envío cortado se revisa en el próximo latido (no alcanzó el tiempo).`);
      continue;
    }
    let b: any = null;
    try {
      b = exigir(await s.from("marketing_budgets").select("*").eq("id", id).maybeSingle(), `leer el presupuesto ${id}`);
      if (!b || b.estado !== "listo" || b.enviado_at || !b.envio_reservado_at) continue;
      // Si el equipo lo programó para más tarde, sale a su hora por el lazo de programados: acá solo se suelta.
      const programadoMasTarde = programadoParaMasTarde(b);
      const { conv, ultimoEntrante } = programadoMasTarde ? { conv: null, ultimoEntrante: null } : await conversacionDe(b);
      if (!programadoMasTarde && ventanaAbierta(ultimoEntrante)) {
        // No se sabe si el envío cortado era del botón o de un mensaje de la persona: ante la duda, no la da por atendida.
        await enviarDocumento(b, conv, true);
        recuperados++;
        continue;
      }
      const hecho = await soltarReservaVencida(s, b);
      if (hecho === "marcado") recuperados++;
      else if (hecho === "salio_sin_marcar") pendientes.push(`Presupuesto ${id}: el documento ya había salido pero no se pudo guardar como enviado; se revisa de nuevo.`);
      else if (programadoMasTarde) pendientes.push(`Presupuesto ${id}: el envío se había cortado; sale a la hora programada.`);
      else pendientes.push(`Presupuesto ${id}: el envío se había cortado y la ventana de 24 h ya cerró; sale cuando la persona responda.`);
    } catch (err: any) {
      if (err instanceof PresupuestoYaSalio && err.marcado) {
        recuperados++;
        continue;
      }
      const detalle = String(err?.message ?? err).slice(0, 300);
      console.error(`[presupuesto] No se pudo recuperar el envío cortado del presupuesto ${id}: ${detalle}`);
      if (b && !(err instanceof PresupuestoYaSalio)) {
        await soltarReservaVencida(s, b).catch((e) => console.error(`[presupuesto] No se pudo soltar la reserva vencida del presupuesto ${id}:`, (e as Error)?.message ?? e));
      }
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
 * 20/12: también retoma los envíos que quedaron cortados (reserva vencida), con las mismas reglas.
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
      const r = await despacharPresupuesto(v.id);
      if (r.estado !== "listo") enviados++;
      else pendientes.push(r.detalle);
    } catch (err: any) {
      // Una reserva cortada que resultó ya enviada y quedó marcada no es una falla.
      if (err instanceof PresupuestoYaSalio && err.marcado) {
        enviados++;
        continue;
      }
      const detalle = String(err?.message ?? err).slice(0, 500);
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

/** Cambia la hora programada, la quita o lo manda ya («ahora»). */
export async function reprogramarPresupuesto(budgetId: string, cuando: string): Promise<Despacho<string>> {
  const s = createAdminClient();
  const { data: b } = await s.from("marketing_budgets").select("id, estado, archivo_path, programado_procesado_at").eq("id", budgetId).maybeSingle();
  if (!b) throw new PresupuestoError("Presupuesto inexistente.", 404);
  if ((b as any).estado !== "listo" || !(b as any).archivo_path) throw new PresupuestoError("Solo se puede reprogramar un presupuesto con archivo que todavía no salió.", 409);
  if (cuando === "ahora") {
    await s.from("marketing_budgets").update({ envio_programado_at: null, programado_procesado_at: null, programado_error: null, updated_at: ahora() }).eq("id", budgetId);
    return despacharPresupuesto(budgetId);
  }
  const { calendar } = await loadContactCalendar();
  const v = validarProgramacion(cuando, new Date(), calendar);
  if (!v.ok) throw new PresupuestoError(v.error, 400);
  exigirParaElPanel(
    await s
      .from("marketing_budgets")
      .update({ envio_programado_at: v.instante.toISOString(), programado_procesado_at: null, programado_error: null, plantilla_pendiente: false, updated_at: ahora() })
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
  });
}

/** Guía de venta + presupuesto para el contexto del agente de Marketing. */
export async function briefVenta(contactId: string): Promise<string> {
  const lead = await getLeadByContact(contactId);
  if (!lead || lead.sale_stage == null) return "";
  // Contactados con la apertura vieja (antes del 16/10): los guía buildMarketingBrief.
  if (lead.source_kind === "scraper" && !lead.extraction_id && lead.sale_stage === "apertura") return "";
  const profile = await getProfile(RUBRO_IDS.marketing);
  const { data: b } = await createAdminClient()
    .from("marketing_budgets")
    .select("estado, monto, moneda, alcance, plazo_entrega")
    .eq("contact_id", contactId)
    .order("pedido_at", { ascending: false })
    .limit(1)
    .maybeSingle();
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
