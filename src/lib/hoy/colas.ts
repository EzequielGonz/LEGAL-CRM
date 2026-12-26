import { createAdminClient } from "@/lib/supabase/admin";
import { esFuncionFaltante } from "@/lib/base/falta-tabla";
import { cierreClaroDe, cierreDelUltimoMensajeDeLaPersona, descarteDe, type CierreClaro, type Descarte } from "@/lib/hoy/descartes";
import { aplicarCondiciones, indicadorPorClave } from "@/lib/indicadores";
import { enTandas, leerTodasLasPaginas } from "@/lib/cifras/paginar";
import { esperaAUnaPersona, estadoDeRespuesta, puedeCerrarseSolo, type EstadoDeRespuesta, type TurnoDelBot } from "@/lib/hoy/sin-respuesta";

/**
 * Colas de «Hoy» (12/11). Dos listas que antes no estaban a la vista:
 *  - «Esperan tu respuesta»: la persona escribió último y el chat está en manos
 *    de una persona (el bot no le va a contestar). Antes solo se veían en
 *    «Todos los chats».
 *  - «Captados para derivar»: pidieron o aceptaron la llamada y nadie los pasó.
 * Solo lectura.
 */

export interface ChatDeCola {
  id: string;
  contact_id: string | null;
  last_message_at: string | null;
}

export interface MensajeDeCola {
  conversation_id: string;
  direction: string;
  created_at: string;
  body?: string | null;
}

export interface FilaEspera {
  conversationId: string;
  contactId: string | null;
  desde: string;
  texto: string | null;
}

/**
 * De los chats tomados por una persona, cuáles tienen como último mensaje uno
 * de la persona de afuera. Pura: se prueba sola. Los más viejos primero (son
 * los que más esperaron). `excluidos` = chats detenidos o perdidos.
 */
export function chatsQueEsperan(chats: ChatDeCola[], mensajes: MensajeDeCola[], excluidos: Set<string> = new Set()): FilaEspera[] {
  const ultimo = new Map<string, MensajeDeCola>();
  for (const m of mensajes) {
    const previo = ultimo.get(m.conversation_id);
    if (!previo || Date.parse(m.created_at) > Date.parse(previo.created_at)) ultimo.set(m.conversation_id, m);
  }
  const filas: FilaEspera[] = [];
  for (const c of chats) {
    if (excluidos.has(c.id)) continue;
    const m = ultimo.get(c.id);
    if (!m || m.direction !== "entrante") continue;
    filas.push({ conversationId: c.id, contactId: c.contact_id, desde: m.created_at, texto: m.body ? String(m.body).slice(0, 90) : null });
  }
  return filas.sort((a, b) => Date.parse(a.desde) - Date.parse(b.desde));
}

const DIAS_VENTANA = 21;
/** Minutos que se le dan al bot para contestar antes de mostrar el chat como pendiente. */
export const GRACIA_BOT_MIN = 10;

export type FilaConNombre = FilaEspera & {
  nombre: string | null;
  oportunidadId: string | null;
  captado: boolean;
  /** 11/12 (QA B1): su último mensaje sonaba a descarte pero nadie le contestó (ni el bot): va arriba con el aviso. */
  sinRespuesta?: boolean;
};

export interface ColasHoy {
  /** Escribieron y hay que contestarles. */
  esperan: FilaConNombre[];
  /**
   * Escribieron algo que es un descarte claro (ya tiene abogado, lo resolvió…) y el bot lo vio y lo dejó en silencio
   * a propósito: no son trabajo. 11/12 (QA B1): los que esperan a una persona o quedaron sin respuesta no están acá:
   * siguen en `esperan`, con `sinRespuesta`.
   */
  descartes: (FilaConNombre & { descarte: Descarte; respuesta: EstadoDeRespuesta; cierre: CierreClaro | null })[];
  captadosSinDerivar: number | null;
}

/**
 * Último mensaje de cada chat (una fila por chat), con la función de la base `conversation_last_messages`.
 * 05/12: antes se traían hasta 1500 mensajes y la base corta en 1000: con chats largos, los más viejos quedaban sin
 * su último mensaje. Si la función todavía no existe, se vuelve a la lectura de antes (21 días). Ante cualquier otra falla, error.
 */
export async function ultimosMensajesDe(ids: string[]): Promise<MensajeDeCola[]> {
  // 25/12: la API devuelve 1.000 filas por vez como mucho y no avisa: con más chats juntos, al resto le faltaba su
  // último mensaje y la cifra salía mal.
  return (await Promise.all(enTandas([...new Set(ids)], 500).map(ultimosDeLaTanda))).flat();
}

async function ultimosDeLaTanda(ids: string[]): Promise<MensajeDeCola[]> {
  const s = createAdminClient();
  const r = await (s as any).rpc("conversation_last_messages", { p_ids: ids }).then(
    (x: any) => x,
    (e: unknown) => ({ error: e })
  );
  if (!r.error) return (r.data ?? []) as MensajeDeCola[];
  if (!esFuncionFaltante(r.error)) throw r.error;
  const desde = new Date(Date.now() - DIAS_VENTANA * 24 * 3600 * 1000).toISOString();
  // 10/12: de a tandas (la lista de ids puede ser larga) y con tope por tanda.
  const partes = await Promise.all(
    enTandas(ids).map(async (tanda) => {
      const { data, error } = await s.from("messages").select("conversation_id, direction, created_at, body").in("conversation_id", tanda).gte("created_at", desde).is("duplicate_of", null).order("created_at", { ascending: false }).limit(1000);
      if (error) throw error;
      return (data ?? []) as MensajeDeCola[];
    })
  );
  return partes.flat();
}

/** Tope de seguridad de chats candidatos a «Te escribió». Si se pasa, la cifra figura «—» (nunca recortada). */
export const TOPE_CANDIDATOS_TE_ESCRIBIO = 5000;

export async function colasDeHoy(rubroId: string, areas: string[]): Promise<ColasHoy> {
  const s = createAdminClient();
  // 13/11 · una sola definición de «Te escribieron» (indicador `te_escribio`): la última
  // palabra es de la persona y nadie le contestó. Antes Hoy miraba solo los chats sin bot
  // y el filtro de chats usaba otra cuenta: no coincidían.
  const ind = indicadorPorClave("te_escribio")!;
  // 10/12 (revisión de Ingeniería): antes se cortaba en 150 (los más nuevos) y la cifra quedaba corta justo en los
  // que más esperan. Ahora se lee completo, de a páginas y del más viejo al más nuevo; si pasa el tope, error («—»).
  const [lectura, { count: captados, error: errorCaptados }] = await Promise.all([
    leerTodasLasPaginas<any>(
      (desde, hasta) =>
        (aplicarCondiciones((s.from("opportunities") as any).select("id, conversation_id, contact_id, last_inbound_at, attention_category, capture_state, contacts(full_name)").eq("rubro_id", rubroId), ind.conds) as any)
          .not("conversation_id", "is", null)
          .order("last_inbound_at", { ascending: true, nullsFirst: false })
          .order("id", { ascending: true })
          .range(desde, hasta),
      { pagina: 1000, tope: TOPE_CANDIDATOS_TE_ESCRIBIO }
    ),
    s.from("opportunities").select("id", { count: "exact", head: true }).eq("rubro_id", rubroId).eq("capture_state", "captado").eq("derivation_state", "no_derivado"),
  ]);
  // 06/12 (revisión): si la lectura principal falla, la cola no se puede armar. Antes quedaba vacía y la cifra
  // decía 0 («nadie espera»); ahora el error sube y la cifra figura «—». Lo mismo si no se pudo leer completa.
  if (!lectura.completa) throw new Error(`Más de ${TOPE_CANDIDATOS_TE_ESCRIBIO} chats para revisar: la cifra no se puede contar completa.`);
  const opps0 = lectura.filas;
  const captadosSinDerivar = errorCaptados ? null : captados ?? 0;
  const candidatos = ((opps0 ?? []) as any[]).map((o) => ({ id: o.conversation_id as string, contact_id: (o.contact_id as string | null) ?? null, last_message_at: (o.last_inbound_at as string | null) ?? null }));
  if (!candidatos.length) return { esperan: [], descartes: [], captadosSinDerivar };

  const ids = candidatos.map((c) => c.id);
  // 06/12 (velocidad, revisión de Ingeniería): antes eran cuatro idas a la base una detrás de otra
  // (oportunidades → chats → último mensaje + oportunidades → nombres). Ahora los nombres vienen con la primera
  // lectura y el bot de cada chat, el último mensaje y las oportunidades del chat se piden juntos: dos idas.
  // 10/12: los `.in()` van de a tandas (con miles de ids la dirección del pedido se pasa de largo).
  const enTandasDe = async (leer: (tanda: string[]) => PromiseLike<{ data: unknown[] | null; error: unknown }>) =>
    (
      await Promise.all(
        enTandas(ids).map(async (t) => {
          const r = await leer(t);
          if (r.error) throw r.error;
          return (r.data ?? []) as any[];
        })
      )
    ).flat();
  const [convs, mensajes, opps] = await Promise.all([
    enTandasDe((t) => s.from("conversations").select("id, ai_enabled, status").in("id", t)),
    ultimosMensajesDe(ids),
    enTandasDe((t) => s.from("opportunities").select("id, conversation_id, attention_category, attention_state, capture_state").in("conversation_id", t)),
  ]);
  // Si el bot atiende el chat, se le dan diez minutos para contestar antes de mostrarlo como pendiente.
  const conBot = new Set(((convs ?? []) as any[]).filter((c) => c.ai_enabled).map((c) => c.id as string));
  const margen = Date.now() - GRACIA_BOT_MIN * 60_000;
  const lista: ChatDeCola[] = candidatos.filter((c) => !(conBot.has(c.id) && c.last_message_at && Date.parse(c.last_message_at) > margen));
  // 25/12: los candidatos ya vienen sin perdidas; si el chat tiene otra oportunidad perdida, no tapa a la abierta.
  const excluidos = new Set<string>(((opps ?? []) as any[]).filter((o) => o.attention_category === "detencion").map((o) => o.conversation_id as string));
  const oppDe = new Map<string, any>();
  for (const o of (opps ?? []) as any[]) if (o.capture_state !== "perdido" && oppDe.get(o.conversation_id)?.capture_state !== "captado") oppDe.set(o.conversation_id as string, o);
  const nombreDe = new Map<string, string | null>();
  for (const o of (opps0 ?? []) as any[]) if (o.contact_id) nombreDe.set(o.contact_id as string, (o.contacts?.full_name as string | null) ?? null);
  // 05/12: sin el recorte a 60: la cifra «Esperan respuesta» es el largo de esta lista y tiene que ser completa.
  const filas = chatsQueEsperan(lista, mensajes, excluidos);
  const completas: FilaConNombre[] = filas.map((f) => ({
    ...f,
    nombre: f.contactId ? nombreDe.get(f.contactId) ?? null : null,
    oportunidadId: (oppDe.get(f.conversationId)?.id as string | undefined) ?? null,
    captado: oppDe.get(f.conversationId)?.capture_state === "captado",
  }));
  // Un captado nunca se descarta solo por una frase: lo mira una persona.
  const candidatosDescarte = completas.flatMap((f) => {
    const d = f.captado ? null : descarteDe(f.texto);
    return d ? [{ ...f, descarte: d }] : [];
  });
  // 11/12 (QA B1): un descarte solo sale de la cola si el bot vio su último mensaje y lo dejó en silencio a propósito.
  // Si el chat espera a una persona o nadie le contestó (Gemini sin crédito, por ejemplo), sigue en la cola humana.
  const convDe = new Map(((convs ?? []) as any[]).map((c) => [c.id as string, c]));
  const turnos = await turnosDelBotDesde(candidatosDescarte.map((d) => d.conversationId), candidatosDescarte.map((d) => d.desde));
  const conRespuesta = candidatosDescarte.map((d) => {
    const opp = oppDe.get(d.conversationId);
    const conv = convDe.get(d.conversationId);
    const respuesta = estadoDeRespuesta({
      desde: d.desde,
      esperaPersona: esperaAUnaPersona({ attentionState: opp?.attention_state ?? null, convStatus: conv?.status ?? null, aiEnabled: conv ? !!conv.ai_enabled : null }),
      // Si no se pudieron leer los turnos, ninguno: queda «sin respuesta» y no se cierra.
      turnosBot: turnos?.get(d.conversationId) ?? [],
    });
    // 11/12 (pedido del dueño): un cierre claro («ya lo resolví», «no me escriban más») no espera respuesta de nadie.
    return { ...d, respuesta, cierre: cierreClaroDe(d.texto) };
  });
  const cerrable = (d: { respuesta: EstadoDeRespuesta; cierre: CierreClaro | null }) => !!d.cierre || puedeCerrarseSolo(d.respuesta);
  const descartes = conRespuesta.filter(cerrable);
  const sinRespuesta = new Set(conRespuesta.filter((d) => !cerrable(d)).map((d) => d.conversationId));
  const claves = new Set(descartes.map((d) => d.conversationId));
  const esperan = completas.filter((f) => !claves.has(f.conversationId)).map((f) => (sinRespuesta.has(f.conversationId) ? { ...f, sinRespuesta: true } : f));
  return { esperan, descartes, captadosSinDerivar };
}

/**
 * Turnos del bot de esos chats desde el mensaje más viejo (11/12, QA B1). Solo para los candidatos a descarte (pocos).
 * null si no se pudo leer: entonces ningún descarte se cierra y todos quedan en la cola humana.
 */
async function turnosDelBotDesde(ids: string[], desdes: string[]): Promise<Map<string, TurnoDelBot[]> | null> {
  if (!ids.length) return new Map();
  const fechas = desdes.map((d) => Date.parse(d)).filter(Number.isFinite);
  if (!fechas.length) return null;
  const desde = new Date(Math.min(...fechas)).toISOString();
  try {
    const s = createAdminClient();
    const partes = await Promise.all(
      enTandas(ids).map(async (tanda) => {
        const { data, error } = await (s.from("agent_turn_logs" as any) as any).select("conversation_id, resultado, created_at").in("conversation_id", tanda).gte("created_at", desde).order("created_at", { ascending: false }).limit(1000);
        if (error) throw error;
        return (data ?? []) as (TurnoDelBot & { conversation_id: string })[];
      })
    );
    const porChat = new Map<string, TurnoDelBot[]>();
    for (const t of partes.flat()) porChat.set(t.conversation_id, [...(porChat.get(t.conversation_id) ?? []), { resultado: t.resultado, created_at: t.created_at }]);
    return porChat;
  } catch (err: any) {
    console.error("[hoy/colas] no se pudieron leer los turnos del bot:", err?.message ?? err);
    return null;
  }
}

/**
 * Cola única de «Hoy» (12/11, reorganización). Antes la misma persona aparecía
 * en tres listas distintas (esperan respuesta, por cerrar y captados para
 * derivar), cada una con otro botón. Ahora cada persona aparece una sola vez,
 * con lo primero que hay que hacer con ella y, si corresponde, lo segundo.
 */
export interface ItemCola {
  clave: string;
  contactId: string | null;
  conversationId: string | null;
  nombre: string | null;
  /** Lo primero que hay que hacer. */
  accion: "responder" | "derivar";
  /** Además de responder, está captado y falta derivarlo. */
  tambienDerivar: boolean;
  detalle: string | null;
  etiqueta: string | null;
  at: string | null;
}

export interface EntradaCola {
  contactId: string | null;
  conversationId: string | null;
  nombre: string | null;
  detalle?: string | null;
  etiqueta?: string | null;
  at: string | null;
}

/** Une las tres fuentes sin repetir personas. Pura: se prueba sola. */
export function unificarCola(d: { esperan: EntradaCola[]; porCerrar: EntradaCola[]; captados: EntradaCola[] }): ItemCola[] {
  const porClave = new Map<string, ItemCola>();
  const claveDe = (e: EntradaCola) => (e.contactId ? `c:${e.contactId}` : e.conversationId ? `v:${e.conversationId}` : null);
  const sumar = (e: EntradaCola, accion: ItemCola["accion"]) => {
    const clave = claveDe(e);
    if (!clave) return;
    const previo = porClave.get(clave);
    if (!previo) {
      porClave.set(clave, { clave, contactId: e.contactId, conversationId: e.conversationId, nombre: e.nombre, accion, tambienDerivar: false, detalle: e.detalle ?? null, etiqueta: e.etiqueta ?? null, at: e.at });
      return;
    }
    // Ya estaba: se completa lo que falte, sin duplicar la fila.
    if (accion === "derivar") previo.tambienDerivar = previo.accion === "responder";
    previo.conversationId ??= e.conversationId;
    previo.nombre ??= e.nombre;
    previo.detalle ??= e.detalle ?? null;
    previo.etiqueta ??= e.etiqueta ?? null;
  };
  for (const e of d.esperan) sumar(e, "responder");
  for (const e of d.porCerrar) sumar(e, "responder");
  for (const e of d.captados) sumar(e, "derivar");
  const tiempo = (i: ItemCola) => (i.at ? Date.parse(i.at) : 0);
  const items = [...porClave.values()];
  // Primero quienes esperan una respuesta (el que más esperó arriba); después los que falta derivar (el más reciente arriba).
  return [
    ...items.filter((i) => i.accion === "responder").sort((a, b) => tiempo(a) - tiempo(b)),
    ...items.filter((i) => i.accion === "derivar").sort((a, b) => tiempo(b) - tiempo(a)),
  ];
}

/**
 * 15/11 (auditoría, negocio): un captado que espera el llamado más de 24 horas
 * se marca en Hoy (el interés se enfría rápido). Pura.
 */
export const ESPERA_CAPTADO_HORAS = 24;
export function captadoEsperaDeMas(capturadoEn: string | null | undefined, ahora = new Date()): boolean {
  if (!capturadoEn) return false;
  const t = Date.parse(capturadoEn);
  return Number.isFinite(t) && ahora.getTime() - t > ESPERA_CAPTADO_HORAS * 3_600_000;
}


/** Días hacia atrás en que se buscan cierres con respuesta posterior del bot. */
export const DIAS_CIERRES_CON_BOT = 60;

/**
 * 11/12 (decisión del coordinador): oportunidades abiertas cuyo último mensaje de la persona es un cierre claro o una
 * baja, aunque después le haya escrito el bot (por eso no aparecen en «Esperan tu respuesta»). Solo lectura: las cierra
 * el motor de descartes en su vuelta normal. Si una tanda de mensajes no se puede leer completa, esas charlas no se
 * cierran (mejor de menos que de más).
 */
export async function cierresConRespuestaPosterior(rubroId: string): Promise<
  { conversationId: string; contactId: string | null; desde: string; texto: string | null; nombre: string | null; oportunidadId: string; captado: false; respuesta: null; descarte: Descarte; cierre: CierreClaro }[]
> {
  const s = createAdminClient();
  const limite = new Date(Date.now() - DIAS_CIERRES_CON_BOT * 24 * 3600 * 1000).toISOString();
  const lectura = await leerTodasLasPaginas<any>(
    (desde, hasta) =>
      (s.from("opportunities") as any)
        .select("id, conversation_id, contact_id, last_inbound_at, attention_category, capture_state")
        .eq("rubro_id", rubroId)
        .not("conversation_id", "is", null)
        .not("capture_state", "in", "(captado,perdido)")
        .gte("last_inbound_at", limite)
        .order("id", { ascending: true })
        .range(desde, hasta),
    { pagina: 1000, tope: TOPE_CANDIDATOS_TE_ESCRIBIO }
  );
  if (!lectura.completa) throw new Error(`Más de ${TOPE_CANDIDATOS_TE_ESCRIBIO} oportunidades abiertas: no se buscan cierres.`);
  const opps = (lectura.filas as any[]).filter((o) => o.attention_category !== "detencion");
  if (!opps.length) return [];
  const oppDe = new Map(opps.map((o) => [o.conversation_id as string, o]));
  const salida: Awaited<ReturnType<typeof cierresConRespuestaPosterior>> = [];
  for (const tanda of enTandas([...oppDe.keys()], 100)) {
    const desdeTanda = tanda.map((id) => oppDe.get(id)!.last_inbound_at as string).sort()[0];
    const { data, error } = await s
      .from("messages")
      .select("conversation_id, direction, created_at, body, message_type")
      .in("conversation_id", tanda)
      .eq("direction", "entrante")
      .is("duplicate_of", null)
      .gte("created_at", desdeTanda)
      .order("created_at", { ascending: false })
      .limit(1000);
    if (error) throw error;
    const porChat = new Map<string, MensajeDeCola[]>();
    for (const m of (data ?? []) as MensajeDeCola[]) porChat.set(m.conversation_id, [...(porChat.get(m.conversation_id) ?? []), m]);
    for (const [conversationId, mensajes] of porChat) {
      const c = cierreDelUltimoMensajeDeLaPersona(mensajes);
      const o = oppDe.get(conversationId);
      if (!c || !o) continue;
      salida.push({ conversationId, contactId: (o.contact_id as string | null) ?? null, desde: c.desde, texto: null, nombre: null, oportunidadId: o.id as string, captado: false, respuesta: null, descarte: c.cierre.descarte, cierre: c.cierre });
    }
  }
  return salida;
}
