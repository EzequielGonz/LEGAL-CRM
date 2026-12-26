/**
 * Quien entró por el formulario web y sigue por WhatsApp, Instagram o Facebook tiene dos chats, y su oportunidad puede
 * haber quedado en el del formulario, donde no se le puede contestar (25/12). `ensureOpportunity` la pasa al otro
 * cuando la persona escribe; para las que ya quedaron, acá se mira qué pasó en el chat donde sí se conversa.
 */
import { enTandas, leerTodasLasPaginas, type PaginaLeida } from "@/lib/cifras/paginar";
import type { EntradaEspera } from "@/lib/cifras/esperan";
import { GRACIA_BOT_MIN } from "@/lib/hoy/colas";
import { cierreClaroDe } from "@/lib/hoy/descartes";
import { CANALES_DE_MENSAJERIA, esDeMensajeria } from "@/lib/opportunities";
import { createAdminClient } from "@/lib/supabase/admin";

const DIA = 24 * 3600 * 1000;
/** Los mismos 7 días de «Te escribieron» (`te_escribio`). */
const DIAS_TE_ESCRIBIO = 7;
const DIAS_CON_MOVIMIENTO = 30;
const TOPE = 5000;
const TOPE_MENSAJES = 20_000;

type Canal = { type: string } | null;

export interface ChatDelContacto {
  id: string;
  ai_enabled: boolean;
  area: string | null;
  last_message_at: string | null;
  channels: Canal;
}

/** Para leer, dentro de `contacts(…)`, los chats de la persona. */
export const chatsDelContacto = (filtra: "" | "!inner" = "") => `chats:conversations!conversations_contact_id_fkey${filtra}(id, ai_enabled, area, last_message_at, channels${filtra}(type))`;

/** Si la oportunidad quedó en el chat del formulario, el chat donde se conversa: el de mensajería con lo último. Pura. */
export function chatParaContestar(o: { conversations: { channels?: Canal } | null; contacts: { chats?: ChatDelContacto[] } | null }): ChatDelContacto | null {
  if (o.conversations?.channels?.type !== "landing") return null;
  const movimiento = (c: ChatDelContacto) => Date.parse(c.last_message_at ?? "") || 0;
  return (o.contacts?.chats ?? []).filter((c) => esDeMensajeria(c.channels?.type)).reduce<ChatDelContacto | null>((u, c) => (!u || movimiento(c) > movimiento(u) ? c : u), null);
}

/** Alguien con la oportunidad en el chat del formulario y movimiento en otro chat. */
export interface FormularioConChat {
  oportunidadId: string;
  contactId: string;
  nombre: string | null;
  captado: boolean;
  chat: Pick<ChatDelContacto, "id" | "ai_enabled">;
  /** Su último mensaje, en cualquiera de los dos chats. */
  desde: string | null;
  /** Escribió en el otro chat. */
  escribio: boolean;
  /** Lo que dijo ahí. */
  texto: string | null;
  /** Después de `desde` le contestó alguien, el equipo o el asistente. */
  contestado: boolean;
  contestoElEquipo: boolean;
}

export interface MensajeDelChat {
  conversation_id: string;
  direction: string;
  sender_type: string;
  origin: string | null;
  delivery_status: string | null;
  created_at: string;
  body: string | null;
  campana: string | null;
}

/** Qué pasó en el chat. Lo que no llegó, una campaña o la plantilla automática del formulario no son una respuesta. Pura. */
export function loQuePaso(mensajes: MensajeDelChat[], ultimoEnLaWeb: string | null): Pick<FormularioConChat, "desde" | "escribio" | "texto" | "contestado" | "contestoElEquipo"> {
  const suyo = mensajes.filter((m) => m.direction === "entrante").reduce<MensajeDelChat | null>((u, m) => (!u || Date.parse(m.created_at) > Date.parse(u.created_at) ? m : u), null);
  const enLaWeb = Date.parse(ultimoEnLaWeb ?? "") || 0;
  const desde = suyo && Date.parse(suyo.created_at) >= enLaWeb ? suyo.created_at : ultimoEnLaWeb;
  const respuestas = mensajes.filter(
    (m) => m.direction === "saliente" && m.delivery_status !== "fallido" && m.origin !== "inicio_campana" && !m.campana && Date.parse(m.created_at) > (Date.parse(desde ?? "") || 0)
  );
  return { desde, escribio: !!suyo, texto: suyo?.body ?? null, contestado: respuestas.length > 0, contestoElEquipo: respuestas.some((m) => m.sender_type === "admin") };
}

/** Escribió en el otro chat y nadie le contestó. Pura. */
export const esperaEnElOtroChat = (f: FormularioConChat) => f.escribio && !f.contestado;

/** Las dos fuentes de «Esperan respuesta», corregidas con lo que pasó en el chat donde se conversa. Pura. */
export function corregirConElOtroChat(e: { escribieron: EntradaEspera[]; pidieron: EntradaEspera[] }, formularios: FormularioConChat[], ahora = new Date()): { escribieron: EntradaEspera[]; pidieron: EntradaEspera[] } {
  if (!formularios.length) return e;
  const deLaOportunidad = new Map(formularios.map((f) => [f.oportunidadId, f]));
  const hace = (f: FormularioConChat) => ahora.getTime() - (Date.parse(f.desde ?? "") || 0);
  // Como en `colasDeHoy`: al asistente se le dan unos minutos para contestar.
  const enGracia = (f: FormularioConChat) => f.escribio && f.chat.ai_enabled && hace(f) < GRACIA_BOT_MIN * 60_000;
  const texto = (f: FormularioConChat) => (f.texto ? `«${f.texto.slice(0, 90)}»` : null);
  const corregir = (entradas: EntradaEspera[], sale: (f: FormularioConChat) => boolean, conSuTexto: boolean) =>
    entradas.flatMap((x) => {
      const f = x.oportunidadId ? deLaOportunidad.get(x.oportunidadId) : undefined;
      if (!f) return [x];
      return sale(f) ? [] : [{ ...x, conversationId: f.chat.id, desde: f.desde, texto: (conSuTexto && texto(f)) || x.texto }];
    });
  const yaEstan = new Set(e.escribieron.map((x) => x.oportunidadId));
  const faltan = formularios
    .filter((f) => !yaEstan.has(f.oportunidadId) && esperaEnElOtroChat(f) && !enGracia(f) && hace(f) <= DIAS_TE_ESCRIBIO * DIA && (f.captado || !cierreClaroDe(f.texto)))
    .map((f): EntradaEspera => ({ contactId: f.contactId, conversationId: f.chat.id, nombre: f.nombre, desde: f.desde, texto: texto(f), oportunidadId: f.oportunidadId }));
  return {
    escribieron: [...corregir(e.escribieron, (f) => f.contestado || enGracia(f), true), ...faltan],
    pidieron: corregir(e.pidieron, (f) => f.contestoElEquipo, false),
  };
}

async function completas<T>(que: string, tope: number, pedir: (desde: number, hasta: number) => PromiseLike<PaginaLeida<T>>): Promise<T[]> {
  const r = await leerTodasLasPaginas<T>(pedir, { tope });
  if (!r.completa) throw new Error(`Más de ${tope} filas al leer ${que}: no se puede afirmar quiénes esperan.`);
  return r.filas;
}

interface OportunidadDelFormulario {
  id: string;
  contact_id: string;
  capture_state: string;
  last_inbound_at: string | null;
  contacts: { full_name: string | null; chats: ChatDelContacto[] };
  conversations: { channels: Canal };
}

/** Lanza si no se puede leer entero. En la mayoría de los casos no hay ninguno y es una sola consulta. */
export async function leerFormulariosConChat(rubroId: string, ahora = new Date()): Promise<FormularioConChat[]> {
  const s = createAdminClient();
  const desde30 = new Date(ahora.getTime() - DIAS_CON_MOVIMIENTO * DIA).toISOString();
  const oportunidades = await completas<OportunidadDelFormulario>("los formularios de la web", TOPE, (desde, hasta) =>
    (s.from("opportunities") as any)
      .select(`id, contact_id, capture_state, last_inbound_at, contacts!inner(full_name, ${chatsDelContacto("!inner")}), conversations!opportunities_conversation_id_fkey!inner(channels!inner(type))`)
      .eq("rubro_id", rubroId)
      .neq("capture_state", "perdido")
      .or("attention_category.is.null,attention_category.neq.detencion")
      .eq("conversations.channels.type", "landing")
      .in("contacts.chats.channels.type", CANALES_DE_MENSAJERIA)
      .gte("contacts.chats.last_message_at", desde30)
      .order("id", { ascending: true })
      .range(desde, hasta)
  );
  const conChat = oportunidades.flatMap((o) => {
    const chat = chatParaContestar(o);
    return chat ? [{ o, chat }] : [];
  });
  const partes = await Promise.all(
    enTandas(conChat, 100).map((tanda) =>
      completas<MensajeDelChat>("los mensajes de quienes dejaron el formulario", TOPE_MENSAJES, (desde, hasta) =>
        (s.from("messages") as any)
          .select("conversation_id, direction, sender_type, origin, delivery_status, created_at, body, campana:metadata->>campaign_id")
          .in("conversation_id", tanda.map((x) => x.chat.id))
          .is("duplicate_of", null)
          .gte("created_at", desde30)
          .order("id", { ascending: true })
          .range(desde, hasta)
      )
    )
  );
  const mensajes = partes.flat();
  return conChat.map(({ o, chat }) => ({
    oportunidadId: o.id,
    contactId: o.contact_id,
    nombre: o.contacts.full_name,
    captado: o.capture_state === "captado",
    chat,
    ...loQuePaso(mensajes.filter((m) => m.conversation_id === chat.id), o.last_inbound_at),
  }));
}
