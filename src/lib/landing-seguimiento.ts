import { createAdminClient } from "@/lib/supabase/admin";
import { lineaDeEnvio } from "@/lib/linea-de-envio";
import { findOrCreateConversation } from "@/lib/contacts";
import { exigir } from "@/lib/base/resultado";
import { getAutomationPause } from "@/lib/automation-pause";
import { contactBlockReason } from "@/lib/detention";
import { loadContactCalendar } from "@/lib/contacto/calendario";
import { automaticosSinRespuesta, TEXTO_TOPE, topeAlcanzado } from "@/lib/contacto/tope";
import { getSendWindow } from "@/lib/horario";
import { GENERAL_SCHEDULE } from "@/lib/plantillas/catalogo";
import type { CalendarException } from "@/lib/contacto/reglas";
import { insertMessageRow } from "@/lib/messaging";
import { reaplicarEstadosGuardados } from "@/lib/delivery-status";
import { sendWhatsAppTemplate } from "@/lib/whatsapp/client";
import { classifySendFailure } from "@/lib/envios/errores";
import { CODIGO_FRENO_SPAM } from "@/lib/envios/freno-spam";
import { frenarAlEnviar, motivoFrenoAutomatico } from "@/lib/whatsapp/freno-spam-servidor";
import type { Area } from "@/lib/supabase/database.types";

/**
 * Formularios de las landings (21/10, pedido de la responsable): a los 5
 * minutos de dejar la consulta en la web, el agente le escribe por WhatsApp
 * con la plantilla aprobada «form_recibido_*» del rubro. Cuando la persona
 * responde, sigue el agente del perfil en la misma conversación.
 *
 * Lo corre el latido. Respeta la pausa general de envíos y las detenciones,
 * no repite (si ya hay un envío de esa plantilla, no vuelve a salir) y solo
 * mira formularios de las últimas 48 h.
 *
 * 11/12 (auditoría B, C4): además respeta la misma franja horaria que las
 * campañas (horario general con las excepciones del calendario; si el
 * calendario no se puede leer, no sale nada) y el tope de mensajes automáticos
 * sin respuesta por persona. Fuera de la franja el formulario espera al
 * próximo latido dentro de horario.
 */
export const ESPERA_MS = 5 * 60_000;
const VENTANA_MS = 48 * 3_600_000;

export const PLANTILLA_FORMULARIO: Record<string, string> = {
  civil: "form_recibido_jur",
  penal: "form_recibido_jur",
  coberturas_medicas: "form_recibido_cob",
  agencia_0km: "form_recibido_autos",
  marketing: "form_recibido_mkt",
};

/** ¿Le toca el primer mensaje? Pura. */
export function tocaContactar(creadoAt: string, ahora: Date): boolean {
  const t = new Date(creadoAt).getTime();
  return ahora.getTime() - t >= ESPERA_MS && ahora.getTime() - t <= VENTANA_MS;
}

/**
 * ¿Puede salir el primer mensaje? Solo si la cuenta de mensajes previos se pudo leer y dio cero. Pura.
 * 4/12 · auditoría: una falla de lectura contaba como «nunca le escribimos».
 */
export function puedeSalirElPrimerMensaje(yaEscritos: number | null | undefined, errorDeLectura: unknown): boolean {
  if (errorDeLectura) return false;
  return typeof yaEscritos === "number" && yaEscritos === 0;
}

/**
 * ¿Estamos en la franja en que puede salir el primer mensaje? La misma regla que las campañas
 * (getSendWindow con el horario general y las excepciones del calendario de contacto). Pura.
 */
export function franjaDelPrimerMensaje(ahora: Date, excepciones: CalendarException[] = []): { withinWindow: boolean; opensAt: Date } {
  return getSendWindow({ send_window_start_hour: GENERAL_SCHEDULE.startHour, send_window_end_hour: GENERAL_SCHEDULE.endHour }, ahora, excepciones);
}

export function primerNombre(nombre: string | null | undefined): string {
  const n = String(nombre ?? "").trim().split(/\s+/)[0] ?? "";
  return n.slice(0, 40) || "¿cómo estás?";
}

/**
 * 11/12 noche (auditoría C9): «¿ya le escribimos?» para todos los candidatos de una vez, en vez de una cuenta por
 * candidato (N+1 dentro del latido). Recibe las conversaciones de WhatsApp de los candidatos y los mensajes de esas
 * conversaciones. Si la lectura de mensajes llegó al tope, no se puede saber quién quedó afuera: devuelve null y se
 * cuenta de a uno como antes (nunca se supone «nunca le escribimos»). Pura.
 */
export const TOPE_MENSAJES_YA_ESCRITOS = 1000;
export function contactosYaEscritos(
  conversaciones: { id: string; contact_id: string | null }[] | null | undefined,
  mensajes: { conversation_id: string | null }[] | null | undefined,
  tope = TOPE_MENSAJES_YA_ESCRITOS
): Set<string> | null {
  if (!conversaciones || !mensajes || mensajes.length >= tope) return null;
  const contactoDe = new Map(conversaciones.filter((c) => c?.id && c.contact_id).map((c) => [c.id, c.contact_id as string]));
  const ya = new Set<string>();
  for (const m of mensajes) {
    const contacto = m?.conversation_id ? contactoDe.get(m.conversation_id) : undefined;
    if (contacto) ya.add(contacto);
  }
  return ya;
}

async function leerYaEscritos(s: ReturnType<typeof createAdminClient>, contactos: string[]): Promise<Set<string> | null> {
  if (!contactos.length) return new Set();
  try {
    const { data: convs, error: e1 } = await s.from("conversations").select("id, contact_id, channels!inner(type)").in("contact_id", contactos).eq("channels.type", "whatsapp");
    if (e1) return null;
    const ids = ((convs ?? []) as { id: string }[]).map((c) => c.id);
    if (!ids.length) return new Set();
    const { data: msgs, error: e2 } = await s.from("messages").select("conversation_id").in("conversation_id", ids).limit(TOPE_MENSAJES_YA_ESCRITOS);
    if (e2) return null;
    return contactosYaEscritos(convs as { id: string; contact_id: string | null }[], msgs as { conversation_id: string | null }[]);
  } catch {
    return null;
  }
}

export interface CandidatoFormulario {
  id: string;
  area: Area;
  full_name: string | null;
  phone: string;
  created_at: string;
}

/** Cuántos formularios se leen por vuelta y tope de seguridad por latido (25/12). */
export const PAGINA_FORMULARIOS = 30;
export const TOPE_FORMULARIOS = 600;
/** Con muchos formularios frenados (detenidos, en el tope) no se lleva el latido entero: sigue en el próximo. */
const MAX_MS_FORMULARIOS = 15_000;

/**
 * Formularios de la ventana, del más viejo al más nuevo, sin los que ya tienen mensaje (25/12). Lee de a páginas y sigue
 * mientras quien la usa pida más: antes se leían solo los 30 más viejos, aunque a todos ya se les hubiera escrito, y los
 * nuevos esperaban hasta que esos salieran de la ventana. `ya` null = no se pudo saber de una vez (se cuenta de a uno).
 */
export async function* formulariosSinMensaje(
  s: ReturnType<typeof createAdminClient>,
  ahora: Date,
  leerYa: (ids: string[]) => Promise<Set<string> | null> = (ids) => leerYaEscritos(s, ids)
): AsyncGenerator<{ c: CandidatoFormulario; ya: false | null }> {
  const desde = new Date(ahora.getTime() - VENTANA_MS).toISOString();
  const hasta = new Date(ahora.getTime() - ESPERA_MS).toISOString();
  for (let inicio = 0; inicio < TOPE_FORMULARIOS; inicio += PAGINA_FORMULARIOS) {
    const pagina = (exigir(
      await s
        .from("contacts")
        .select("id, area, full_name, phone, created_at")
        .eq("source", "landing")
        .gte("created_at", desde)
        .lte("created_at", hasta)
        .not("phone", "is", null)
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(inicio, inicio + PAGINA_FORMULARIOS - 1),
      "leer los formularios de las landings"
    ) ?? []) as CandidatoFormulario[];
    const lista = pagina.filter((c) => tocaContactar(c.created_at, ahora) && !!PLANTILLA_FORMULARIO[c.area]);
    // 11/12 noche (C9): una sola lectura por página; si no alcanza para saber, se cuenta de a uno como antes.
    const ya = await leerYa(lista.map((c) => c.id));
    for (const c of lista) if (!ya?.has(c.id)) yield { c, ya: ya ? false : null };
    if (pagina.length < PAGINA_FORMULARIOS) return;
  }
}

export async function contactarFormulariosDeLanding(ahora = new Date(), limite = 5): Promise<{ enviados: number; pendientes: string[] }> {
  const s = createAdminClient();
  const pausa = await getAutomationPause();
  if (pausa.outboundPaused) return { enviados: 0, pendientes: ["pausa general de envíos"] };
  // 11/12 (C4): misma franja que las campañas; sin calendario no se envía.
  const calendario = await loadContactCalendar(ahora);
  if (calendario.error) return { enviados: 0, pendientes: [`Formularios: ${calendario.error}. No se envía por las dudas.`] };
  if (!franjaDelPrimerMensaje(ahora, calendario.calendar.exceptions).withinWindow) return { enviados: 0, pendientes: [] };

  let enviados = 0;
  const pendientes: string[] = [];
  const plantillas = new Map<string, { name: string; language: string } | null>();
  const empezo = Date.now();
  for await (const { c, ya } of formulariosSinMensaje(s, ahora)) {
    if (enviados >= limite || Date.now() - empezo > MAX_MS_FORMULARIOS) break;
    const plantilla = PLANTILLA_FORMULARIO[c.area];
    if (!plantilla) continue;

    // ¿Ya le escribimos (con esta plantilla o la persona ya habló por WhatsApp)?
    const { count: yaEscrito, error: errorCuenta } = ya === false
      ? { count: 0, error: null }
      : await s
          .from("messages")
          .select("id, conversations!inner(contact_id, channels!inner(type))", { count: "exact", head: true })
          .eq("conversations.contact_id", c.id)
          .eq("conversations.channels.type", "whatsapp");
    // 4/12 · auditoría: si no se pudo contar, no se envía (antes la falla valía «0» y el mensaje podía repetirse).
    if (!puedeSalirElPrimerMensaje(yaEscrito, errorCuenta)) {
      if (errorCuenta) pendientes.push(`No se pudo comprobar si ya se le escribió a un formulario de ${c.area}: no se envía por las dudas`);
      continue;
    }
    // 25/12: la plantilla se busca una vez por latido y antes que lo demás: sin aprobar, no se lee nada de cada persona.
    if (!plantillas.has(plantilla)) {
      const { data } = await s.from("whatsapp_templates").select("name, language").eq("name", plantilla).eq("status", "APPROVED").is("missing_since", null).limit(1).maybeSingle();
      plantillas.set(plantilla, data);
    }
    const tpl = plantillas.get(plantilla);
    if (!tpl) {
      pendientes.push(`${plantilla} todavía no está aprobada en Meta`);
      continue;
    }
    if (await contactBlockReason(c.id)) continue;
    // 11/12 (C4): el mismo tope por persona que campañas y seguimientos (si no se puede leer, frena).
    const automaticos = await automaticosSinRespuesta(c.id, s);
    if (automaticos === null) {
      pendientes.push(`No se pudo comprobar el tope de un formulario de ${c.area}: no se envía por las dudas`);
      continue;
    }
    if (topeAlcanzado(automaticos)) {
      pendientes.push(`Formulario de ${c.area} sin primer mensaje: ${TEXTO_TOPE}`);
      continue;
    }

    const [{ data: canal }, { data: activa }] = await Promise.all([
      s.from("channels").select("id").eq("area", c.area).eq("type", "whatsapp").limit(1).maybeSingle(),
      s.from("profile_lines").select("id, credential_key").eq("area", c.area).eq("active", true).order("created_at").limit(1).maybeSingle(),
    ]);
    if (!canal) continue;
    let linea = activa as { id: string; credential_key: string } | null;
    // 25/12, orden del dueño: sin línea activa del área (Penal usa la de Civil), sale por la nueva o no sale.
    if (!linea) {
      const destino = await lineaDeEnvio({ area: c.area, line_id: null }, s, { conexionDeSiempre: true }).catch(() => null);
      if (!destino?.ok) {
        pendientes.push(`Formulario de ${c.area} sin primer mensaje: ${destino ? destino.motivo : "no se pudo comprobar la línea"}`);
        continue;
      }
      linea = destino.line;
    }
    // 26/12: tampoco por una línea que Meta limitó por spam. Sin reserva: vuelve a probar en los próximos latidos.
    if (linea) {
      const frenada = await motivoFrenoAutomatico(linea.id, s);
      if (frenada) {
        pendientes.push(`Formulario de ${c.area} sin primer mensaje: ${frenada}`);
        continue;
      }
    }
    // 4/12 · auditoría: el mensaje se guarda ANTES de llamar a Meta. Ese registro es la reserva: aunque después
    // falle algo, el próximo latido ya lo ve y no vuelve a mandar la plantilla (antes podía repetirse cada minuto).
    let reservaId: string | null = null;
    try {
      const conv: any = await findOrCreateConversation({ contactId: c.id, channelId: (canal as any).id, area: c.area });
      const { data: reserva, error: errorReserva } = await insertMessageRow(
        s,
        {
          conversation_id: conv.id,
          sender_type: "agente_ia",
          direction: "saliente",
          body: `[Plantilla ${(tpl as any).name}] Primer mensaje automático por la consulta de la web.`,
          metadata: { formulario_primer_mensaje: "enviando" },
          origin: "inicio_campana",
        },
        { select: "id" }
      );
      reservaId = (reserva?.id as string | undefined) ?? null;
      if (errorReserva || !reservaId) {
        pendientes.push(`No se pudo dejar anotado el primer mensaje a un formulario de ${c.area}: no se envía por las dudas`);
        continue;
      }
      const r: any = await sendWhatsAppTemplate(c.area, c.phone, (tpl as any).name, (tpl as any).language, [primerNombre(c.full_name)], {
        credentialKey: linea?.credential_key ?? null,
      });
      const ahoraIso = new Date().toISOString();
      const { error: errorCierre } = await (s.from("messages") as any)
        .update({ external_message_id: r?.messages?.[0]?.id ?? null, delivery_status: "enviado", delivery_status_at: ahoraIso, metadata: { formulario_primer_mensaje: "enviado" } })
        .eq("id", reservaId);
      if (errorCierre) console.error("[formularios] El mensaje salió pero no se pudo completar su registro:", errorCierre.message);
      // 25/12: el aviso de entrega pudo llegar antes de completar la fila. Nunca lanza ni envía.
      else await reaplicarEstadosGuardados(r?.messages?.[0]?.id, s);
      await s.from("conversations").update({ last_message_at: ahoraIso, ...(linea ? { line_id: linea.id } : {}) } as any).eq("id", conv.id);
      enviados++;
    } catch (err: any) {
      const motivo = String(err?.message ?? err).slice(0, 120);
      // La reserva queda marcada como fallida: se ve en el chat y no se reintenta sola.
      if (reservaId) {
        await (s.from("messages") as any)
          .update({ delivery_status: "fallido", delivery_status_at: new Date().toISOString(), metadata: { formulario_primer_mensaje: "fallido", motivo } })
          .eq("id", reservaId);
      }
      pendientes.push(`No se pudo escribir a un formulario de ${c.area}: ${motivo}`);
      // 26/12: el 131048 es de la línea: se pausan sus campañas.
      if (linea && classifySendFailure(err).code === CODIGO_FRENO_SPAM) await frenarAlEnviar((linea as any).id, s);
    }
  }
  return { enviados, pendientes: Array.from(new Set(pendientes)) };
}
