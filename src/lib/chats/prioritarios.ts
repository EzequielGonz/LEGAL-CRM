/**
 * Grupo Prioritarios (25/12, plano 04 · 3.1) y la lista «esperan» del filtro de Todas. Solo lectura, en el servidor.
 *
 * Prioritarios no son todos los que esperan: si el asistente vio el mensaje y calló a propósito, no es urgente y
 * queda en Todas. Se lee entero o da error: nunca se afirma que nadie contestó sin haberlo comprobado.
 */
import { TEXTO_SIN_RESPUESTA } from "@/lib/agentes/automaticos";
import { esMotivoAtencion, TRATAMIENTO_ATENCION } from "@/lib/captacion/reglas";
import { claveDePersona, etiquetaDeEspera, soloPidieronPersona, type PersonaQueEspera, type RespuestaHumana } from "@/lib/cifras/esperan";
import { enTandas, leerTodasLasPaginas, type PaginaLeida } from "@/lib/cifras/paginar";
import { leerQuienesEsperan } from "@/lib/cifras/servidor";
import { AREAS_DE_PERFIL } from "@/lib/cartera-servidor";
import { ultimosMensajesDe } from "@/lib/hoy/colas";
import type { TurnoDelBot } from "@/lib/hoy/sin-respuesta";
import { aplicarCondiciones, indicadorPorClave, type Condicion } from "@/lib/indicadores";
import type { SlugPerfil } from "@/lib/marca";
import { MARCA_PRESUPUESTO_AL_ESCRIBIR } from "@/lib/marketing/presupuestos";
import { RUBRO_IDS } from "@/lib/rubros";
import { createAdminClient } from "@/lib/supabase/admin";
import { atiendeChat, nombreDeFila, textoDeFila } from "./seguimiento";
import { columnasOportunidad, esPenal, type LecturaDeGrupo, type OportunidadLeida } from "./servidor-tipos";
import type { FilaGrupo } from "./tipos";

const DIA = 24 * 3600 * 1000;
/** Hasta cuándo se miran los del último nivel y los mensajes tuyos que no contestaron: después salen solos. */
export const DIAS_NIVEL_3 = 30;
/** Topes de seguridad: si se pasan, error. */
const TOPE = 5000;
const TOPE_POR_TANDA = 20_000;

/** Con estas etapas el presupuesto ya salió o la venta terminó: no le debés una respuesta por «Interesado». */
const ETAPAS_RESUELTAS: readonly string[] = ["presupuesto_enviado", "cerrado", "no_interesado"];

export interface OportunidadPrioritaria extends OportunidadLeida {
  attention_reason: string | null;
  last_inbound_at: string | null;
  posible_captacion_reason: string | null;
  interest_reason: string | null;
  interest_state_reason: string | null;
  interest_at: string | null;
}

export type TurnoConTexto = TurnoDelBot & { error: string | null };

/**
 * El asistente vio el último mensaje y no contestó a propósito: pidió silencio (`sin_texto`) o del otro lado había
 * un contestador automático (`bloqueado` con su texto). Pura. No es `estadoDeRespuesta`, que decide los cierres
 * automáticos y a propósito no cuenta el segundo caso.
 */
export function calloAProposito(desde: string | null, turnos: TurnoConTexto[]): boolean {
  const limite = desde ? Date.parse(desde) : NaN;
  if (!Number.isFinite(limite)) return false;
  let ultimo: TurnoConTexto | null = null;
  for (const t of turnos) {
    const cuando = Date.parse(t.created_at);
    if (cuando >= limite && (!ultimo || cuando > Date.parse(ultimo.created_at))) ultimo = t;
  }
  if (ultimo?.resultado === "bloqueado") return (Object.values(TEXTO_SIN_RESPUESTA) as (string | null)[]).includes(ultimo.error);
  return ultimo?.resultado === "sin_texto";
}

/** Por qué es prioritario alguien de la lista única. `null`: espera, pero no es urgente. Pura. */
function motivoDeLaListaUnica(p: PersonaQueEspera, o: OportunidadPrioritaria | undefined, turnos: TurnoConTexto[]): { nivel: number; motivo: string } | null {
  if (p.motivos.includes("pidio_persona")) {
    const razon = o?.attention_reason;
    if (razon === "mensaje_posterior_captado") return { nivel: 1, motivo: "Captado: volvió a escribir" };
    return { nivel: 1, motivo: TRATAMIENTO_ATENCION[esMotivoAtencion(razon) ? razon : "pide_persona"].label };
  }
  if (o?.conversations?.ai_enabled === false) return { nivel: 1, motivo: "Te contestó: lo atendés vos" };
  return calloAProposito(p.desde, turnos) ? null : { nivel: 2, motivo: "Nadie le contestó" };
}

/** Sigue interesado y nadie del equipo le escribió después. Un mensaje que no llegó no cuenta. Pura. */
export function interesadoSinAtender(o: OportunidadPrioritaria, respuestas: RespuestaHumana[], etapa: string | null | undefined): boolean {
  if (etapa && ETAPAS_RESUELTAS.includes(etapa)) return false;
  const desde = Date.parse(o.interest_at ?? "");
  return !respuestas.some((r) => r.conversation_id === o.conversation_id && r.delivery_status !== "fallido" && Date.parse(r.created_at) > desde);
}

/** Un mensaje de un chat que atendés vos, con lo justo para saber si le debés algo a la persona. */
export interface MensajeDeChatTuyo {
  conversation_id: string;
  direction: string;
  sender_type: string;
  origin: string | null;
  delivery_status: string | null;
  created_at: string;
  body: string | null;
  /** «true»: es el presupuesto que salió solo cuando la persona escribió. */
  al_escribir: string | null;
  campana: string | null;
}

/**
 * Chats que atendés vos donde lo último es tuyo y, aun así, la persona se quedó sin respuesta: tu mensaje no llegó,
 * o salió solo el presupuesto que esperaba y nadie contestó lo que escribió. La lista única no los ve, porque mira de
 * quién es el último mensaje. `null`: no le debés nada, o la persona volvió a escribir y ya la cuentan los otros. Pura.
 */
export function deudaEnTuChat(mensajes: MensajeDeChatTuyo[]): { motivo: string; desde: string; texto: string | null } | null {
  const ultimo = (que: (m: MensajeDeChatTuyo) => boolean) =>
    mensajes.reduce<MensajeDeChatTuyo | null>((u, m) => (que(m) && (!u || Date.parse(m.created_at) > Date.parse(u.created_at)) ? m : u), null);
  const persona = ultimo((m) => m.direction === "entrante");
  const despues = (m: MensajeDeChatTuyo | null) => !!m && (!persona || Date.parse(m.created_at) > Date.parse(persona.created_at));
  // Los envíos de campaña van con otro remitente (`agente_ia`) y, casi siempre, con su campaña anotada.
  const delEquipo = (m: MensajeDeChatTuyo) => m.sender_type === "admin" && !m.campana && m.origin !== "inicio_campana";

  const tuyo = ultimo(delEquipo);
  if (tuyo?.delivery_status === "fallido" && despues(tuyo)) return { motivo: "Tu mensaje no salió", desde: persona?.created_at ?? tuyo.created_at, texto: tuyo.body };

  const respuesta = ultimo((m) => m.delivery_status !== "fallido" && ((delEquipo(m) && !m.al_escribir) || (m.sender_type === "agente_ia" && m.origin === "respuesta_entrante")));
  if (persona && despues(ultimo((m) => !!m.al_escribir)) && !despues(respuesta)) {
    return { motivo: "Te escribió y salió el presupuesto: contestale vos", desde: persona.created_at, texto: persona.body };
  }
  return null;
}

/** Alguien a quien le debés algo en un chat tuyo (`deudaEnTuChat`). */
export interface DeudaTuya extends Omit<PersonaQueEspera, "motivos" | "sinRespuesta"> {
  motivo: string;
  chat: Pick<OportunidadLeida, "area" | "contacts" | "conversations">;
}

export interface FuentesDePrioritarios {
  /** La lista única de quienes esperan. */
  lista: PersonaQueEspera[];
  /** Las oportunidades de esa lista, por id. */
  oportunidades: Map<string, OportunidadPrioritaria>;
  /** Turnos del asistente, por chat. */
  turnos: Map<string, TurnoConTexto[]>;
  deudas: DeudaTuya[];
  posibles: OportunidadPrioritaria[];
  /** Ya filtrados con `interesadoSinAtender`. */
  interesados: OportunidadPrioritaria[];
  /** Escribieron hace más de 7 días en un chat que atendés vos. */
  sinContestar: OportunidadPrioritaria[];
  /** Último mensaje de los `sinContestar`, por chat. */
  ultimos: Map<string, string | null | undefined>;
}

function filaDePersona(p: Omit<PersonaQueEspera, "motivos" | "sinRespuesta">, o: DeudaTuya["chat"] | undefined, motivo: string): FilaGrupo {
  return {
    clave: p.clave,
    contactId: p.contactId,
    conversationId: p.conversationId,
    oportunidadId: p.oportunidadId,
    nombre: nombreDeFila(p.nombre),
    detalle: textoDeFila(p.texto),
    motivo,
    tramo: null,
    desde: p.desde,
    vence: null,
    responsable: null,
    atiende: p.conversationId ? atiendeChat(o?.conversations?.ai_enabled) : null,
    penal: esPenal(o),
    cantidad: null,
    accion: null,
    recordatorioId: null,
  };
}

const espera = (f: FilaGrupo) => (f.desde ? Date.parse(f.desde) : Number.POSITIVE_INFINITY);
/** Quien más esperó, primero; sin fecha, al final. */
const porEspera = (a: FilaGrupo, b: FilaGrupo) => (espera(a) === espera(b) ? a.clave.localeCompare(b.clave) : espera(a) < espera(b) ? -1 : 1);

/** La tabla de 3.1, sin repetir personas: gana el motivo de menor nivel. Pura. */
export function filasPrioritarias(e: FuentesDePrioritarios, ahora = new Date()): FilaGrupo[] {
  const porClave = new Map<string, { nivel: number; fila: FilaGrupo }>();
  for (const p of e.lista) {
    const o = p.oportunidadId ? e.oportunidades.get(p.oportunidadId) : undefined;
    const m = motivoDeLaListaUnica(p, o, (p.conversationId && e.turnos.get(p.conversationId)) || []);
    if (m) porClave.set(p.clave, { nivel: m.nivel, fila: filaDePersona(p, o, m.motivo) });
  }
  for (const d of e.deudas) if (porClave.get(d.clave)?.nivel !== 1) porClave.set(d.clave, { nivel: 1, fila: filaDePersona(d, d.chat, d.motivo) });
  const sumar = (o: OportunidadPrioritaria, motivo: string, desde: string | null, texto: string | null) => {
    const clave = claveDePersona({ contactId: o.contact_id, conversationId: o.conversation_id });
    if (!clave || porClave.has(clave)) return;
    const persona = { clave, contactId: o.contact_id, conversationId: o.conversation_id, nombre: o.contacts?.full_name ?? null, desde, texto, oportunidadId: o.id };
    porClave.set(clave, { nivel: 3, fila: filaDePersona(persona, o, motivo) });
  };
  for (const o of e.posibles) sumar(o, "¿Quedó captado? Decidilo vos", o.last_inbound_at, o.posible_captacion_reason);
  for (const o of e.interesados) sumar(o, o.interest_state_reason === "operador" ? "Interesado: lo marcaste vos" : "Interesado: pidió presupuesto", o.interest_at, o.interest_reason);
  for (const o of e.sinContestar) {
    const dias = Math.floor((ahora.getTime() - Date.parse(o.last_inbound_at ?? "")) / DIA);
    const texto = o.conversation_id ? e.ultimos.get(o.conversation_id) : null;
    sumar(o, `Te contestó hace ${dias} días`, o.last_inbound_at, texto ? `«${texto.slice(0, 90)}»` : null);
  }
  return [...porClave.values()].sort((a, b) => a.nivel - b.nivel || porEspera(a.fila, b.fila)).map((x) => x.fila);
}

/** La lista única completa, con quienes no tienen chat, para el filtro «Espera respuesta» de Todas. Pura. */
export function filasDeEsperan(lista: PersonaQueEspera[], oportunidades: Map<string, OportunidadPrioritaria>): FilaGrupo[] {
  return lista.map((p) => filaDePersona(p, p.oportunidadId ? oportunidades.get(p.oportunidadId) : undefined, etiquetaDeEspera(p))).sort(porEspera);
}

/* ───────────── Lecturas ───────────── */

const PROPIAS = "attention_reason, last_inbound_at, posible_captacion_reason, interest_reason, interest_state_reason, interest_at";

async function completas<T>(que: string, pedir: (desde: number, hasta: number) => PromiseLike<PaginaLeida<T>>, tope = TOPE): Promise<T[]> {
  const r = await leerTodasLasPaginas<T>(pedir, { tope });
  if (!r.completa) throw new Error(`Más de ${tope} filas al leer ${que}: no se puede afirmar quiénes son.`);
  return r.filas;
}

function oportunidadesDe(perfil: SlugPerfil, que: string, filtrar: (q: any) => any, chat: "" | "!inner" = ""): Promise<OportunidadPrioritaria[]> {
  const s = createAdminClient();
  return completas(que, (desde, hasta) =>
    filtrar((s.from("opportunities") as any).select(`${columnasOportunidad(chat)}, ${PROPIAS}`).eq("rubro_id", RUBRO_IDS[perfil])).order("id", { ascending: true }).range(desde, hasta)
  );
}

const condiciones = (clave: string): Condicion[] => indicadorPorClave(clave)!.conds;

async function listaUnica(perfil: SlugPerfil): Promise<PersonaQueEspera[]> {
  const { lista } = await leerQuienesEsperan(RUBRO_IDS[perfil], AREAS_DE_PERFIL[perfil]);
  if (!lista) throw new Error("No se pudo leer quiénes esperan respuesta.");
  return lista;
}

async function oportunidadesDeLaLista(perfil: SlugPerfil, lista: PersonaQueEspera[]): Promise<Map<string, OportunidadPrioritaria>> {
  const ids = [...new Set(lista.flatMap((p) => p.oportunidadId ?? []))];
  const partes = await Promise.all(enTandas(ids).map((tanda) => oportunidadesDe(perfil, "quienes esperan", (q) => q.in("id", tanda))));
  return new Map(partes.flat().map((o) => [o.id, o]));
}

/**
 * Turnos del asistente posteriores al mensaje sin contestar. `turnosDelBotDesde` (Hoy) no alcanza: no trae el texto,
 * que es lo que distingue al contestador automático de otro bloqueo.
 */
async function turnosDe(personas: PersonaQueEspera[]): Promise<Map<string, TurnoConTexto[]>> {
  const s = createAdminClient();
  const porChat = new Map<string, TurnoConTexto[]>();
  const conChat = personas.filter((p) => p.conversationId && p.desde);
  const partes = await Promise.all(
    enTandas(conChat, 100).map((tanda) =>
      completas<TurnoConTexto & { conversation_id: string }>(
        "los turnos del asistente",
        (desde, hasta) =>
          (s.from("agent_turn_logs" as any) as any)
            .select("conversation_id, resultado, error, created_at")
            .in("conversation_id", tanda.map((p) => p.conversationId))
            .gte("created_at", masVieja(tanda.map((p) => p.desde)))
            .order("id", { ascending: true })
            .range(desde, hasta),
        TOPE_POR_TANDA
      )
    )
  );
  for (const t of partes.flat()) porChat.set(t.conversation_id, [...(porChat.get(t.conversation_id) ?? []), t]);
  return porChat;
}

const masVieja = (fechas: (string | null)[]): string => new Date(Math.min(...fechas.map((f) => Date.parse(f ?? "")).filter(Number.isFinite))).toISOString();

async function interesadosSinAtender(perfil: SlugPerfil, desde30: string): Promise<OportunidadPrioritaria[]> {
  const s = createAdminClient();
  const interesados = await oportunidadesDe(perfil, "los interesados", (q) =>
    q.eq("interest_state", "interesado").in("interest_state_reason", ["pidio_presupuesto", "operador"]).not("capture_state", "in", "(captado,perdido)").gte("interest_at", desde30)
  );
  const [respuestas, etapas] = await Promise.all([
    Promise.all(
      enTandas(interesados.filter((o) => o.conversation_id), 100).map((tanda) =>
        completas<RespuestaHumana>(
          "los mensajes del equipo",
          (desde, hasta) =>
            (s.from("messages") as any)
              .select("conversation_id, created_at, delivery_status")
              .in("conversation_id", tanda.map((o) => o.conversation_id))
              .eq("sender_type", "admin")
              .is("duplicate_of", null)
              .gte("created_at", masVieja(tanda.map((o) => o.interest_at)))
              .order("id", { ascending: true })
              .range(desde, hasta),
          TOPE_POR_TANDA
        )
      )
    ),
    Promise.all(
      (perfil === "marketing" ? enTandas(interesados) : []).map((tanda) =>
        completas<{ contact_id: string; sale_stage: string | null }>("la etapa de venta", (desde, hasta) =>
          (s.from("marketing_leads") as any).select("contact_id, sale_stage").in("contact_id", tanda.map((o) => o.contact_id)).order("contact_id", { ascending: true }).range(desde, hasta)
        )
      )
    ),
  ]);
  const etapaDe = new Map(etapas.flat().map((e) => [e.contact_id, e.sale_stage]));
  return interesados.filter((o) => interesadoSinAtender(o, respuestas.flat(), etapaDe.get(o.contact_id ?? "")));
}

async function sinContestarHaceDias(perfil: SlugPerfil, desde30: string) {
  const sinContestar = await oportunidadesDe(
    perfil,
    "quienes quedaron sin respuesta",
    (q) => aplicarCondiciones(q, condiciones("quedaron_sin_respuesta")).gte("last_inbound_at", desde30).eq("conversations.ai_enabled", false),
    "!inner"
  );
  const partes = await Promise.all(enTandas(sinContestar.flatMap((o) => o.conversation_id ?? [])).map((ids) => ultimosMensajesDe(ids)));
  return { sinContestar, ultimos: new Map(partes.flat().map((m) => [m.conversation_id, m.body])) };
}

type ChatTuyo = { conversation_id: string; conversations: { contact_id: string | null; ai_enabled: boolean; area: string | null; contacts: OportunidadLeida["contacts"] } };
type OportunidadDeUnChat = Pick<OportunidadPrioritaria, "id" | "contact_id" | "conversation_id" | "area" | "last_inbound_at"> & { capture_state: string; attention_category: string | null };

/**
 * Las deudas de los chats que atendés vos (`deudaEnTuChat`). Primero los chats con un mensaje tuyo fallido y, solo en
 * Marketing, con un presupuesto que salió al escribir; si no hay ninguno, no se lee nada más.
 */
async function deudasEnTusChats(perfil: SlugPerfil, desde30: string): Promise<DeudaTuya[]> {
  const s = createAdminClient();
  const chatsCon = (que: string, filtrar: (q: any) => any) =>
    completas<ChatTuyo>(que, (desde, hasta) =>
      filtrar(
        (s.from("messages") as any)
          .select("conversation_id, conversations!inner(contact_id, ai_enabled, area, contacts(full_name, qualification_data))")
          .eq("conversations.ai_enabled", false)
          .in("conversations.area", AREAS_DE_PERFIL[perfil])
          .eq("direction", "saliente")
          .eq("sender_type", "admin")
          .is("duplicate_of", null)
          .gte("created_at", desde30)
      )
        .order("id", { ascending: true })
        .range(desde, hasta)
    );
  const partes = await Promise.all([
    chatsCon("tus mensajes que no salieron", (q) => q.eq("delivery_status", "fallido").is("metadata->>campaign_id", null)),
    perfil === "marketing" ? chatsCon("los presupuestos que salieron al escribir", (q) => q.eq(`metadata->>${MARCA_PRESUPUESTO_AL_ESCRIBIR}`, "true")) : [],
  ]);
  const chats = [...new Map(partes.flat().map((c) => [c.conversation_id, c])).values()];
  if (!chats.length) return [];

  const contactos = [...new Set(chats.flatMap((c) => c.conversations.contact_id ?? []))];
  const [mensajes, oportunidades] = await Promise.all([
    Promise.all(
      enTandas(chats, 100).map((tanda) =>
        completas<MensajeDeChatTuyo>(
          "los mensajes de tus chats",
          (desde, hasta) =>
            (s.from("messages") as any)
              .select(`conversation_id, direction, sender_type, origin, delivery_status, created_at, body, al_escribir:metadata->>${MARCA_PRESUPUESTO_AL_ESCRIBIR}, campana:metadata->>campaign_id`)
              .in("conversation_id", tanda.map((c) => c.conversation_id))
              .is("duplicate_of", null)
              // Un presupuesto sale con la ventana de 24 h abierta: con un día y pico más entra lo que escribió la persona.
              .gte("created_at", new Date(Date.parse(desde30) - 1.5 * DIA).toISOString())
              .order("id", { ascending: true })
              .range(desde, hasta),
          TOPE_POR_TANDA
        )
      )
    ),
    Promise.all(
      enTandas(contactos).map((tanda) =>
        completas<OportunidadDeUnChat>("de quién son tus chats", (desde, hasta) =>
          (s.from("opportunities") as any)
            .select("id, contact_id, conversation_id, area, last_inbound_at, capture_state, attention_category")
            .eq("rubro_id", RUBRO_IDS[perfil])
            .in("contact_id", tanda)
            .order("id", { ascending: true })
            .range(desde, hasta)
        )
      )
    ),
  ]);

  return chats.flatMap((c): DeudaTuya[] => {
    const { contact_id: contactId, ...chat } = c.conversations;
    const deuda = deudaEnTuChat(mensajes.flat().filter((m) => m.conversation_id === c.conversation_id));
    const clave = claveDePersona({ contactId, conversationId: c.conversation_id });
    const suyas = oportunidades.flat().filter((o) => o.contact_id === contactId);
    const o = suyas.find((x) => x.conversation_id === c.conversation_id) ?? suyas[0];
    // Como en la lista única: a quien diste por perdido o pidió que no le escriban no le debés nada.
    if (!deuda || !clave || o?.capture_state === "perdido" || o?.attention_category === "detencion") return [];
    // Si escribió antes de lo que se leyó, la hora la tiene la oportunidad.
    const antes = o?.conversation_id === c.conversation_id ? o.last_inbound_at : null;
    const desde = antes && Date.parse(antes) < Date.parse(deuda.desde) ? antes : deuda.desde;
    return [{
      clave,
      contactId,
      conversationId: c.conversation_id,
      oportunidadId: o?.id ?? null,
      nombre: chat.contacts?.full_name ?? null,
      desde,
      texto: deuda.texto ? `«${deuda.texto.slice(0, 90)}»` : null,
      motivo: deuda.motivo,
      chat: { area: o?.area ?? null, contacts: chat.contacts, conversations: { ai_enabled: chat.ai_enabled, area: chat.area } },
    }];
  });
}

/** `pidieronPersona`: las claves de quienes pidieron hablar con alguien, los mismos que cuenta el aviso de Hoy. */
export async function leerPrioritarios(perfil: SlugPerfil, ahora = new Date()): Promise<LecturaDeGrupo & { pidieronPersona: string[] }> {
  const desde30 = new Date(ahora.getTime() - DIAS_NIVEL_3 * DIA).toISOString();
  const [deLaLista, deudas, posibles, interesados, viejos] = await Promise.all([
    listaUnica(perfil).then(async (lista) => {
      const [oportunidades, turnos] = await Promise.all([oportunidadesDeLaLista(perfil, lista), turnosDe(lista.filter((p) => !p.motivos.includes("pidio_persona")))]);
      return { lista, oportunidades, turnos };
    }),
    deudasEnTusChats(perfil, desde30),
    oportunidadesDe(perfil, "las posibles captaciones", (q) => aplicarCondiciones(q, condiciones("posible_captacion"))),
    interesadosSinAtender(perfil, desde30),
    sinContestarHaceDias(perfil, desde30),
  ]);
  return {
    filas: filasPrioritarias({ ...deLaLista, deudas, posibles, interesados, ...viejos }, ahora),
    sinLeer: [],
    pidieronPersona: (soloPidieronPersona(deLaLista.lista) ?? []).map((p) => p.clave),
  };
}

export async function leerEsperan(perfil: SlugPerfil): Promise<LecturaDeGrupo> {
  const lista = await listaUnica(perfil);
  return { filas: filasDeEsperan(lista, await oportunidadesDeLaLista(perfil, lista)), sinLeer: [] };
}
