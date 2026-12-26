/**
 * Quien entró por el formulario web, Instagram o Facebook y sigue por otro lado tiene dos chats, y su oportunidad puede
 * haber quedado en el primero (25/12). `ensureOpportunity` la pasa al otro cuando la persona escribe; para las que ya
 * quedaron, acá se mira qué pasó en el chat donde sigue la charla.
 */
import { salioSoloElPresupuesto } from "@/lib/ai-agent/espera";
import { crearMemoriaCorta } from "@/lib/cifras/memoria";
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
export const CHATS_DEL_CONTACTO = "chats:conversations!conversations_contact_id_fkey(id, ai_enabled, area, last_message_at, channels(type))";
/**
 * Lo mismo, solo si tiene más de uno. `el_suyo` son las oportunidades abiertas atadas a ese chat de red social: quien tiene
 * uno solo tiene justo ese, y pidiendo que no haya ninguna (`is null`) la base no devuelve a todos los activos de
 * Instagram (26/12: con más de 5.000, Captados y Prioritarios daban error). WhatsApp entra siempre: ahí no queda atrás.
 */
const OTROS_CHATS_DEL_CONTACTO =
  "chats:conversations!conversations_contact_id_fkey!inner(id, ai_enabled, area, last_message_at, channels!inner(type), el_suyo:opportunities!opportunities_conversation_id_fkey(conversations!opportunities_conversation_id_fkey!inner(channels!inner(type))))";

/** De qué chats puede haber quedado atada: el formulario, donde no se contesta, y las redes. */
const CANALES_QUE_QUEDAN_ATRAS = ["landing", "instagram", "facebook"];

/**
 * Si la oportunidad quedó en el chat del formulario, el chat donde se conversa: el de mensajería con lo último. Si
 * quedó en Instagram o Facebook hay que mirar los mensajes (`chatDondeSigue`). Pura.
 */
export function chatParaContestar(o: { conversations: { channels?: Canal } | null; contacts: { chats?: ChatDelContacto[] } | null }): ChatDelContacto | null {
  if (o.conversations?.channels?.type !== "landing") return null;
  const movimiento = (c: ChatDelContacto) => Date.parse(c.last_message_at ?? "") || 0;
  return (o.contacts?.chats ?? []).filter((c) => esDeMensajeria(c.channels?.type)).reduce<ChatDelContacto | null>((u, c) => (!u || movimiento(c) > movimiento(u) ? c : u), null);
}

/** Alguien con la oportunidad en un chat y la charla en otro. */
export interface SigueEnOtroChat {
  oportunidadId: string;
  contactId: string;
  nombre: string | null;
  captado: boolean;
  /** Pidió hablar con una persona (`attention_state`). */
  pidioPersona: boolean;
  /** Donde sigue. */
  chat: Pick<ChatDelContacto, "id" | "ai_enabled" | "area">;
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
  /** «true»: es el presupuesto que salió solo. */
  al_escribir?: string | null;
}

/** El chat donde la persona escribió después de lo último que se le conocía; el más nuevo si hay varios. Pura. */
export function chatDondeSigue(otros: ChatDelContacto[], mensajes: MensajeDelChat[], ultimoConocido: string | null): ChatDelContacto | null {
  let sigue: ChatDelContacto | null = null;
  let hasta = Date.parse(ultimoConocido ?? "") || 0;
  for (const m of mensajes) {
    const chat = m.direction === "entrante" && Date.parse(m.created_at) > hasta ? otros.find((c) => c.id === m.conversation_id) : undefined;
    if (!chat) continue;
    sigue = chat;
    hasta = Date.parse(m.created_at);
  }
  return sigue;
}

/** Qué pasó en el chat. Lo que no llegó, una campaña, la plantilla automática del formulario o el presupuesto que salió solo no son una respuesta. Pura. */
export function loQuePaso(mensajes: MensajeDelChat[], ultimoConocido: string | null): Pick<SigueEnOtroChat, "desde" | "escribio" | "texto" | "contestado" | "contestoElEquipo"> {
  const suyo = mensajes.filter((m) => m.direction === "entrante").reduce<MensajeDelChat | null>((u, m) => (!u || Date.parse(m.created_at) > Date.parse(u.created_at) ? m : u), null);
  const conocido = Date.parse(ultimoConocido ?? "") || 0;
  const desde = suyo && Date.parse(suyo.created_at) >= conocido ? suyo.created_at : ultimoConocido;
  const respuestas = mensajes.filter(
    (m) => m.direction === "saliente" && m.delivery_status !== "fallido" && m.origin !== "inicio_campana" && !m.campana && !salioSoloElPresupuesto(m) && Date.parse(m.created_at) > (Date.parse(desde ?? "") || 0)
  );
  return { desde, escribio: !!suyo, texto: suyo?.body ?? null, contestado: respuestas.length > 0, contestoElEquipo: respuestas.some((m) => m.sender_type === "admin") };
}

/** Escribió en el otro chat y nadie le contestó. Pura. */
export const esperaEnElOtroChat = (f: SigueEnOtroChat) => f.escribio && !f.contestado;

/** Las dos fuentes de «Esperan respuesta», corregidas con lo que pasó en el chat donde se conversa. Pura. */
export function corregirConElOtroChat(e: { escribieron: EntradaEspera[]; pidieron: EntradaEspera[] }, enOtroChat: SigueEnOtroChat[], ahora = new Date()): { escribieron: EntradaEspera[]; pidieron: EntradaEspera[] } {
  if (!enOtroChat.length) return e;
  const deLaOportunidad = new Map(enOtroChat.map((f) => [f.oportunidadId, f]));
  const hace = (f: SigueEnOtroChat) => ahora.getTime() - (Date.parse(f.desde ?? "") || 0);
  // Como en `colasDeHoy`: al asistente se le dan unos minutos para contestar.
  const enGracia = (f: SigueEnOtroChat) => f.escribio && f.chat.ai_enabled && hace(f) < GRACIA_BOT_MIN * 60_000;
  const texto = (f: SigueEnOtroChat) => (f.texto ? `«${f.texto.slice(0, 90)}»` : null);
  const corregir = (entradas: EntradaEspera[], sale: (f: SigueEnOtroChat) => boolean, conSuTexto: boolean) =>
    entradas.flatMap((x) => {
      const f = x.oportunidadId ? deLaOportunidad.get(x.oportunidadId) : undefined;
      if (!f) return [x];
      return sale(f) ? [] : [{ ...x, conversationId: f.chat.id, desde: f.desde, texto: (conSuTexto && texto(f)) || x.texto }];
    });
  const yaEstan = new Set(e.escribieron.map((x) => x.oportunidadId));
  const entrada = (f: SigueEnOtroChat): EntradaEspera => ({ contactId: f.contactId, conversationId: f.chat.id, nombre: f.nombre, desde: f.desde, texto: texto(f), oportunidadId: f.oportunidadId });
  const faltan = enOtroChat
    .filter((f) => !yaEstan.has(f.oportunidadId) && esperaEnElOtroChat(f) && !enGracia(f) && hace(f) <= DIAS_TE_ESCRIBIO * DIA && (f.captado || !cierreClaroDe(f.texto)))
    .map(entrada);
  // Lo que le contestaste en el chat que quedó atrás es de antes: si pidió una persona en el otro, sigue esperando.
  const yaPidieron = new Set(e.pidieron.map((x) => x.oportunidadId));
  const pidenEnElOtro = enOtroChat.filter((f) => f.pidioPersona && f.escribio && !f.contestoElEquipo && !yaPidieron.has(f.oportunidadId)).map(entrada);
  return {
    escribieron: [...corregir(e.escribieron, (f) => f.contestado || enGracia(f), true), ...faltan],
    pidieron: [...corregir(e.pidieron, (f) => f.contestoElEquipo, false), ...pidenEnElOtro],
  };
}

async function completas<T>(que: string, tope: number, pedir: (desde: number, hasta: number) => PromiseLike<PaginaLeida<T>>): Promise<T[]> {
  const r = await leerTodasLasPaginas<T>(pedir, { tope });
  if (!r.completa) throw new Error(`Más de ${tope} filas al leer ${que}: no se puede afirmar quiénes esperan.`);
  return r.filas;
}

interface OportunidadConOtroChat {
  id: string;
  contact_id: string;
  conversation_id: string;
  capture_state: string;
  attention_state: string;
  last_inbound_at: string | null;
  contacts: { full_name: string | null; chats: ChatDelContacto[] };
  conversations: { channels: Canal };
}

/** Un mismo pedido la necesita varias veces (lista única, Prioritarios, Captados): se lee una. */
const memoria = crearMemoriaCorta<SigueEnOtroChat[]>(5_000, Date.now, { deCifras: true });

/** Lanza si no se puede leer entero. Son pocos: solo quien entró por el formulario o las redes y tiene otro chat. */
export const leerQuienesSiguenEnOtroChat = (rubroId: string): Promise<SigueEnOtroChat[]> => memoria.leer(rubroId, () => leerSinMemoria(rubroId));

async function leerSinMemoria(rubroId: string): Promise<SigueEnOtroChat[]> {
  const s = createAdminClient();
  const desde30 = new Date(Date.now() - DIAS_CON_MOVIMIENTO * DIA).toISOString();
  const oportunidades = await completas<OportunidadConOtroChat>("quienes tienen más de un chat", TOPE, (desde, hasta) =>
    (s.from("opportunities") as any)
      .select(`id, contact_id, conversation_id, capture_state, attention_state, last_inbound_at, contacts!inner(full_name, ${OTROS_CHATS_DEL_CONTACTO}), conversations!opportunities_conversation_id_fkey!inner(channels!inner(type))`)
      .eq("rubro_id", rubroId)
      .neq("capture_state", "perdido")
      .or("attention_category.is.null,attention_category.neq.detencion")
      .in("conversations.channels.type", CANALES_QUE_QUEDAN_ATRAS)
      .in("contacts.chats.channels.type", CANALES_DE_MENSAJERIA)
      .gte("contacts.chats.last_message_at", desde30)
      .neq("contacts.chats.el_suyo.capture_state", "perdido")
      .in("contacts.chats.el_suyo.conversations.channels.type", ["instagram", "facebook"])
      .is("contacts.chats.el_suyo", null)
      .order("id", { ascending: true })
      .range(desde, hasta)
  );
  const candidatas = oportunidades.flatMap((o) => {
    const delFormulario = chatParaContestar(o);
    const otros = delFormulario ? [delFormulario] : o.contacts.chats.filter((c) => c.id !== o.conversation_id);
    return otros.length ? [{ o, delFormulario, otros }] : [];
  });
  // En las redes también se contesta: además del chat donde sigue, cuenta lo que le respondieron en el que quedó atrás.
  const ids = candidatas.flatMap(({ o, delFormulario, otros }) => [...otros.map((c) => c.id), ...(delFormulario ? [] : [o.conversation_id])]);
  const partes = await Promise.all(
    enTandas([...new Set(ids)], 100).map((tanda) =>
      completas<MensajeDelChat>("los mensajes de quienes tienen más de un chat", TOPE_MENSAJES, (desde, hasta) =>
        (s.from("messages") as any)
          .select("conversation_id, direction, sender_type, origin, delivery_status, created_at, body, campana:metadata->>campaign_id, al_escribir:metadata->>presupuesto_al_escribir")
          .in("conversation_id", tanda)
          .is("duplicate_of", null)
          .gte("created_at", desde30)
          .order("id", { ascending: true })
          .range(desde, hasta)
      )
    )
  );
  const porChat = new Map<string, MensajeDelChat[]>();
  for (const m of partes.flat()) porChat.set(m.conversation_id, [...(porChat.get(m.conversation_id) ?? []), m]);
  const de = (...chats: string[]) => chats.flatMap((id) => porChat.get(id) ?? []);
  return candidatas.flatMap(({ o, delFormulario, otros }): SigueEnOtroChat[] => {
    const chat = delFormulario ?? chatDondeSigue(otros, de(...otros.map((c) => c.id)), o.last_inbound_at);
    if (!chat) return [];
    const mensajes = delFormulario ? de(chat.id) : de(chat.id, o.conversation_id);
    return [{ oportunidadId: o.id, contactId: o.contact_id, nombre: o.contacts.full_name, captado: o.capture_state === "captado", pidioPersona: o.attention_state === "requiere_humano", chat, ...loQuePaso(mensajes, o.last_inbound_at) }];
  });
}
