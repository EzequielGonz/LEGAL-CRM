/**
 * Grupo Prioritarios (25/12, plano 04 · 3.1) y la lista «esperan» del filtro de Todas. Solo lectura, en el servidor.
 *
 * Prioritarios no son todos los que esperan: si el asistente vio el mensaje y calló a propósito, no es urgente y
 * queda en Todas. Se lee entero o da error: nunca se afirma que nadie contestó sin haberlo comprobado.
 */
import { TEXTO_SIN_RESPUESTA } from "@/lib/agentes/automaticos";
import { INCIDENCIAS_DE_UNA_PERSONA } from "@/lib/atencion/espera-persona";
import { reclamoEnMensaje } from "@/lib/atencion/reclamos";
import { esCrisis } from "@/lib/agentes/crisis-y-enojo";
import { esMotivoAtencion, TRATAMIENTO_ATENCION } from "@/lib/captacion/reglas";
import { claveDePersona, etiquetaDeEspera, soloPidieronPersona, type PersonaQueEspera, type RespuestaHumana } from "@/lib/cifras/esperan";
import { esperaEnElOtroChat, leerQuienesSiguenEnOtroChat } from "@/lib/cifras/formulario-web";
import { enTandas, leerTodasLasPaginas, type PaginaLeida } from "@/lib/cifras/paginar";
import { leerQuienesEsperan } from "@/lib/cifras/servidor";
import { AREAS_DE_PERFIL } from "@/lib/cartera-servidor";
import { GRACIA_BOT_MIN, ultimosMensajesDe } from "@/lib/hoy/colas";
import type { TurnoDelBot } from "@/lib/hoy/sin-respuesta";
import { aplicarCondiciones, indicadorPorClave, type Condicion } from "@/lib/indicadores";
import type { SlugPerfil } from "@/lib/marca";
import { MARCA_PRESUPUESTO_AL_ESCRIBIR, TEXTO_EN_DUDA } from "@/lib/marketing/presupuestos";
import { INCIDENCE_LABEL } from "@/lib/revision";
import { RUBRO_IDS } from "@/lib/rubros";
import { createAdminClient } from "@/lib/supabase/admin";
import { frenoDe, soloFrenos, type Freno } from "./freno";
import { atiendeChat, conVueltaAlGrupo, nombreDeFila, soloDelNegocio, textoDeFila } from "./seguimiento";
import { columnasOportunidad, conSuChat, esPenal, type LecturaDeGrupo, type OportunidadLeida } from "./servidor-tipos";
import type { FilaGrupo } from "./tipos";

const DIA = 24 * 3600 * 1000;
/** Hasta acá los tiene la lista única (`te_escribio`); después, si atendés vos, pasan al último nivel. */
const DIAS_LISTA_UNICA = 7;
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

/** Crisis, amenaza o queja de un captado, de lo más grave a lo menos. */
const GRAVEDAD = ["crisis", "amenaza_legal", "queja_cliente_captado"];

/**
 * Lo más grave que le pasa a la persona: sus incidencias abiertas y lo último que escribió, porque la recepción tarda
 * unos segundos en anotarlo. Gana a cualquier otro motivo. Pura.
 */
export function motivoGrave(abiertas: string[], escribio: string | null, captado: boolean, juridico = false): string | null {
  const tipos = [...abiertas, esCrisis(escribio) ? "crisis" : null, reclamoEnMensaje(escribio, { captado, juridico })?.tipo];
  const tipo = GRAVEDAD.find((g) => tipos.includes(g));
  return tipo ? INCIDENCE_LABEL[tipo] : null;
}

const CAPTADO_QUE_ESCRIBIO: Record<Freno | "nada", string> = { baja: "Captado: pidió que no le escriban", llamada: "Captado: no quiere la llamada", nada: "Captado: volvió a escribir" };

/** Por qué es prioritario alguien de la lista única. `null`: espera, pero no es urgente. Pura. */
function motivoDeLaListaUnica(p: PersonaQueEspera, o: OportunidadPrioritaria | undefined, turnos: TurnoConTexto[], graves: string[]): { nivel: number; motivo: string } | null {
  const grave = motivoGrave(graves, null, false);
  if (grave) return { nivel: 1, motivo: grave };
  if (p.motivos.includes("pidio_persona")) {
    const razon = o?.attention_reason;
    if (o && razon === "mensaje_posterior_captado") return { nivel: 1, motivo: CAPTADO_QUE_ESCRIBIO[frenoDe(o) ?? "nada"] };
    return { nivel: 1, motivo: TRATAMIENTO_ATENCION[esMotivoAtencion(razon) ? razon : "pide_persona"].label };
  }
  if (o?.conversations?.ai_enabled === false) return { nivel: 1, motivo: "Te contestó: lo atendés vos" };
  return calloAProposito(p.desde, turnos) ? null : { nivel: 2, motivo: "Nadie le contestó" };
}

/** Sigue interesado y nadie del equipo le escribió después. Un mensaje que no llegó no cuenta. Pura. */
export function interesadoSinAtender(o: OportunidadPrioritaria, respuestas: RespuestaHumana[], etapa: string | null | undefined): boolean {
  if (etapa && ETAPAS_RESUELTAS.includes(etapa)) return false;
  const desde = Date.parse(o.interest_at ?? "");
  return !respuestas.some((r) => [o.conversation_id, o.chat_atras].includes(r.conversation_id) && r.delivery_status !== "fallido" && Date.parse(r.created_at) > desde);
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
 * quién es el último mensaje. `null`: no le debés nada, o la persona volvió a escribir y ya la cuentan los otros.
 * `grave`: está en crisis o amenazó; ahí la disculpa automática no es una respuesta, tiene que contestar el equipo. Pura.
 */
export function deudaEnTuChat(mensajes: MensajeDeChatTuyo[], grave = false): { motivo: string; desde: string; texto: string | null } | null {
  const ultimo = (que: (m: MensajeDeChatTuyo) => boolean) =>
    mensajes.reduce<MensajeDeChatTuyo | null>((u, m) => (que(m) && (!u || Date.parse(m.created_at) > Date.parse(u.created_at)) ? m : u), null);
  const persona = ultimo((m) => m.direction === "entrante");
  const despues = (m: MensajeDeChatTuyo | null) => !!m && (!persona || Date.parse(m.created_at) > Date.parse(persona.created_at));
  // Los envíos de campaña van con otro remitente (`agente_ia`) y, casi siempre, con su campaña anotada.
  const delEquipo = (m: MensajeDeChatTuyo) => m.sender_type === "admin" && !m.campana && m.origin !== "inicio_campana";

  const tuyo = ultimo(delEquipo);
  if (tuyo?.delivery_status === "fallido" && despues(tuyo)) return { motivo: "Tu mensaje no salió", desde: persona?.created_at ?? tuyo.created_at, texto: tuyo.body };

  const respuesta = ultimo((m) => m.delivery_status !== "fallido" && ((delEquipo(m) && !m.al_escribir) || (!grave && m.sender_type === "agente_ia" && m.origin === "respuesta_entrante")));
  if (persona && despues(ultimo((m) => !!m.al_escribir)) && !despues(respuesta)) {
    return { motivo: "Te escribió y salió el presupuesto: contestale vos", desde: persona.created_at, texto: persona.body };
  }
  return null;
}

/** Lo que le debés en un chat tuyo, con lo grave adelante (`motivoGrave`). La usan Prioritarios y Caídos. Pura. */
export function deudaConLaPersona(mensajes: MensajeDeChatTuyo[], p: { abiertas: string[]; captado: boolean; juridico: boolean }): ReturnType<typeof deudaEnTuChat> {
  const escribio = mensajes.filter((m) => m.direction === "entrante").reduce<MensajeDeChatTuyo | null>((u, m) => (!u || Date.parse(m.created_at) > Date.parse(u.created_at) ? m : u), null);
  const grave = motivoGrave(p.abiertas, escribio?.body ?? null, p.captado, p.juridico);
  const deuda = deudaEnTuChat(mensajes, !!grave);
  return deuda && { ...deuda, motivo: grave ?? deuda.motivo };
}

/**
 * 26/12: el chat es del asistente, salió solo el presupuesto y nadie contestó lo que la persona escribió (pausa general,
 * fuera de hora o una falla). Cuenta pasada la espera de siempre y si el asistente no calló a propósito. Pura.
 */
export function deudaDelAsistente(mensajes: MensajeDeChatTuyo[], turnos: TurnoConTexto[], ahora: Date): ReturnType<typeof deudaEnTuChat> {
  const deuda = deudaEnTuChat(mensajes.filter((m) => m.delivery_status !== "fallido"));
  if (!deuda || ahora.getTime() - Date.parse(deuda.desde) < GRACIA_BOT_MIN * 60_000 || calloAProposito(deuda.desde, turnos)) return null;
  return { ...deuda, motivo: "Nadie le contestó: solo salió el presupuesto" };
}

/** Alguien a quien le debés algo que la lista única no ve: `deudaEnTuChat`, `deudaDelAsistente` o un presupuesto en duda. */
export interface DeudaTuya extends Omit<PersonaQueEspera, "motivos" | "sinRespuesta"> {
  motivo: string;
  /** Sin decir, 1. Con 2 espera como cualquiera a quien nadie le contestó. */
  nivel?: 2;
  accion?: FilaGrupo["accion"];
  chat: Pick<OportunidadLeida, "area" | "contacts" | "conversations">;
}

export interface FuentesDePrioritarios {
  /** La lista única de quienes esperan. */
  lista: PersonaQueEspera[];
  /** Las oportunidades de esa lista, por id. */
  oportunidades: Map<string, OportunidadPrioritaria>;
  /** Turnos del asistente, por chat. */
  turnos: Map<string, TurnoConTexto[]>;
  /** Tipos de incidencia grave abierta, por contacto. */
  graves: Map<string, string[]>;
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
    const m = motivoDeLaListaUnica(p, o, (p.conversationId && e.turnos.get(p.conversationId)) || [], e.graves.get(p.contactId ?? "") ?? []);
    if (m) porClave.set(p.clave, { nivel: m.nivel, fila: filaDePersona(p, o, m.motivo) });
  }
  for (const d of e.deudas) {
    const previa = porClave.get(d.clave);
    // Si ya está por algo igual de urgente, queda ese motivo; lo que hay que resolver en otra pantalla no se pierde.
    const nivel = d.nivel ?? 1;
    if (previa && previa.nivel <= nivel) previa.fila.accion ??= d.accion ?? null;
    else porClave.set(d.clave, { nivel, fila: { ...filaDePersona(d, d.chat, d.motivo), accion: d.accion ?? null } });
  }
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

async function oportunidadesDe(perfil: SlugPerfil, que: string, filtrar: (q: any) => any, chat: "" | "!inner" = ""): Promise<OportunidadPrioritaria[]> {
  const s = createAdminClient();
  const [filas, enOtroChat] = await Promise.all([
    completas<OportunidadPrioritaria>(que, (desde, hasta) =>
      filtrar(soloFrenos((s.from("opportunities") as any).select(`${columnasOportunidad(chat)}, ${PROPIAS}`)).eq("rubro_id", RUBRO_IDS[perfil])).order("id", { ascending: true }).range(desde, hasta)
    ),
    leerQuienesSiguenEnOtroChat(RUBRO_IDS[perfil]),
  ]);
  return conSuChat(soloDelNegocio(perfil, que, filas), enOtroChat);
}

const condiciones = (clave: string): Condicion[] => indicadorPorClave(clave)!.conds;

/** La lista única y sus oportunidades. Quien tiene la suya en otro negocio (`oportunidadesDe` la saca) no va. */
async function listaUnica(perfil: SlugPerfil): Promise<Pick<FuentesDePrioritarios, "lista" | "oportunidades">> {
  const { lista } = await leerQuienesEsperan(RUBRO_IDS[perfil], AREAS_DE_PERFIL[perfil]);
  if (!lista) throw new Error("No se pudo leer quiénes esperan respuesta.");
  const ids = [...new Set(lista.flatMap((p) => p.oportunidadId ?? []))];
  const partes = await Promise.all(enTandas(ids).map((tanda) => oportunidadesDe(perfil, "quienes esperan", (q) => q.in("id", tanda))));
  const oportunidades = new Map(partes.flat().map((o) => [o.id, o]));
  // Quien espera desde el formulario y tiene otro chat sin movimiento reciente: se abre ese, donde se le puede contestar.
  const enSuChat = (p: PersonaQueEspera) => {
    const o = p.oportunidadId ? oportunidades.get(p.oportunidadId) : undefined;
    return o?.chat_atras && o.chat_atras === p.conversationId ? { ...p, conversationId: o.conversation_id } : p;
  };
  return { lista: lista.filter((p) => !p.oportunidadId || oportunidades.has(p.oportunidadId)).map(enSuChat), oportunidades };
}

/**
 * Turnos del asistente posteriores al mensaje sin contestar. `turnosDelBotDesde` (Hoy) no alcanza: no trae el texto,
 * que es lo que distingue al contestador automático de otro bloqueo.
 */
async function turnosDe(personas: Pick<PersonaQueEspera, "conversationId" | "desde">[]): Promise<Map<string, TurnoConTexto[]>> {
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
              .in("conversation_id", tanda.flatMap((o) => [o.conversation_id, o.chat_atras].filter(Boolean)))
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

/**
 * Te escribieron en un chat que atendés vos y pasaron los 7 días de la lista única. Las condiciones son las de
 * `te_escribio` con otro plazo: así nadie se cae en el medio, tampoco un captado. El indicador
 * `quedaron_sin_respuesta` no sirve acá: deja afuera a los captados a propósito.
 */
async function sinContestarHaceDias(perfil: SlugPerfil, desde30: string, ahora: Date) {
  const hace7 = new Date(ahora.getTime() - DIAS_LISTA_UNICA * DIA).toISOString();
  const [enSuChat, enOtroChat] = await Promise.all([
    oportunidadesDe(
      perfil,
      "quienes quedaron sin respuesta",
      (q) => aplicarCondiciones(q, condiciones("te_escribio").filter((c) => c.col !== "last_inbound_at")).gte("last_inbound_at", desde30).lt("last_inbound_at", hace7).eq("conversations.ai_enabled", false),
      "!inner"
    ),
    leerQuienesSiguenEnOtroChat(RUBRO_IDS[perfil]),
  ]);
  // Quien siguió por otro chat se mira en ese: la fecha de la oportunidad es la del chat que quedó atrás.
  const enElOtro = new Map(enOtroChat.map((f) => [f.oportunidadId, f]));
  const viejos = enOtroChat.filter((f) => esperaEnElOtroChat(f) && !f.chat.ai_enabled && !!f.desde && Date.parse(f.desde) < Date.parse(hace7) && Date.parse(f.desde) >= Date.parse(desde30));
  const [suyas, mensajes] = await Promise.all([
    Promise.all(enTandas(viejos.map((f) => f.oportunidadId)).map((ids) => oportunidadesDe(perfil, "quienes siguen en otro chat", (q) => q.in("id", ids)))),
    Promise.all(enTandas(enSuChat.flatMap((o) => o.conversation_id ?? [])).map((ids) => ultimosMensajesDe(ids))),
  ]);
  return {
    sinContestar: [...enSuChat.filter((o) => !enElOtro.has(o.id)), ...suyas.flat().map((o) => ({ ...o, last_inbound_at: enElOtro.get(o.id)!.desde }))],
    ultimos: new Map([...mensajes.flat().map((m) => [m.conversation_id, m.body] as const), ...viejos.map((f) => [f.chat.id, f.texto] as const)]),
  };
}

type ChatTuyo = { conversation_id: string; conversations: { contact_id: string | null; ai_enabled: boolean; area: string | null; contacts: OportunidadLeida["contacts"] } };
type OportunidadDeUnChat = Pick<OportunidadPrioritaria, "id" | "contact_id" | "conversation_id" | "area" | "last_inbound_at"> & { capture_state: string; attention_category: string | null };

/** Los mensajes de esos chats para `deudaConLaPersona`, solo de los que atendés vos (o de todos, con `conAsistente`). Lanza si no se pueden leer enteros. */
export async function leerMensajesDeTusChats(chats: string[], desde30: string, { conAsistente = false } = {}): Promise<MensajeDeChatTuyo[]> {
  const s = createAdminClient();
  const partes = await Promise.all(
    enTandas(chats, 100).map((tanda) =>
      completas<MensajeDeChatTuyo>(
        "los mensajes de tus chats",
        (desde, hasta) => {
          const q = (s.from("messages") as any)
            .select(`conversation_id, direction, sender_type, origin, delivery_status, created_at, body, al_escribir:metadata->>${MARCA_PRESUPUESTO_AL_ESCRIBIR}, campana:metadata->>campaign_id, conversations!inner(ai_enabled)`)
            .in("conversation_id", tanda);
          return (conAsistente ? q : q.eq("conversations.ai_enabled", false))
            .is("duplicate_of", null)
            // Un presupuesto sale con la ventana de 24 h abierta: con un día y pico más entra lo que escribió la persona.
            .gte("created_at", new Date(Date.parse(desde30) - 1.5 * DIA).toISOString())
            .order("id", { ascending: true })
            .range(desde, hasta);
        },
        TOPE_POR_TANDA
      )
    )
  );
  return partes.flat();
}

/**
 * Las deudas de los chats que atendés vos (`deudaEnTuChat`). Primero los chats con un mensaje tuyo fallido y, solo en
 * Marketing, con un presupuesto que salió al escribir (también si es del asistente: `deudaDelAsistente`); si no hay
 * ninguno, no se lee nada más.
 */
async function deudasEnTusChats(perfil: SlugPerfil, desde30: string, graves: Map<string, string[]>, ahora: Date): Promise<DeudaTuya[]> {
  const s = createAdminClient();
  const chatsCon = (que: string, filtrar: (q: any) => any) =>
    completas<ChatTuyo>(que, (desde, hasta) =>
      filtrar(
        (s.from("messages") as any)
          .select("conversation_id, conversations!inner(contact_id, ai_enabled, area, contacts(full_name, qualification_data, area))")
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
    chatsCon("tus mensajes que no salieron", (q) => q.eq("conversations.ai_enabled", false).eq("delivery_status", "fallido").is("metadata->>campaign_id", null)),
    perfil === "marketing" ? chatsCon("los presupuestos que salieron al escribir", (q) => q.eq(`metadata->>${MARCA_PRESUPUESTO_AL_ESCRIBIR}`, "true")) : [],
  ]);
  const chats = soloDelNegocio(perfil, "tus chats", [...new Map(partes.flat().map((c) => [c.conversation_id, c])).values()]);
  if (!chats.length) return [];

  const contactos = [...new Set(chats.flatMap((c) => c.conversations.contact_id ?? []))];
  const delAsistente = chats.filter((c) => c.conversations.ai_enabled).map((c) => ({ conversationId: c.conversation_id, desde: desde30 }));
  const [mensajes, turnos, oportunidades] = await Promise.all([
    leerMensajesDeTusChats(chats.map((c) => c.conversation_id), desde30, { conAsistente: true }),
    turnosDe(delAsistente),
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
    const suyos = mensajes.filter((m) => m.conversation_id === c.conversation_id);
    const clave = claveDePersona({ contactId, conversationId: c.conversation_id });
    const suyas = oportunidades.flat().filter((o) => o.contact_id === contactId);
    const abiertas = suyas.filter((x) => x.capture_state !== "perdido");
    const o = abiertas.find((x) => x.conversation_id === c.conversation_id) ?? abiertas[0];
    const deuda = chat.ai_enabled ? deudaDelAsistente(suyos, turnos.get(c.conversation_id) ?? [], ahora) : deudaConLaPersona(suyos, { abiertas: graves.get(contactId ?? "") ?? [], captado: o?.capture_state === "captado", juridico: perfil === "juridico" });
    // Como en la lista única: a quien diste por perdido o pidió que no le escriban no le debés nada.
    if (!deuda || !clave || (suyas.length > 0 && !o) || o?.attention_category === "detencion") return [];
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
      ...(chat.ai_enabled ? { nivel: 2 as const } : {}),
      chat: { area: o?.area ?? null, contacts: chat.contacts, conversations: { ai_enabled: chat.ai_enabled, area: chat.area } },
    }];
  });
}

/** Las incidencias abiertas que dejan a la persona en manos del equipo, por contacto: de un negocio o de esas personas. */
export async function incidenciasGraves(de: { rubroId: string } | { contactos: string[] }): Promise<Map<string, string[]>> {
  const s = createAdminClient();
  const delAlcance = (q: any) => ("rubroId" in de ? q.eq("rubro_id", de.rubroId) : q.in("contact_id", de.contactos));
  const filas = await completas<{ contact_id: string; kind: string }>("los reclamos abiertos", (desde, hasta) =>
    delAlcance((s.from("incidences") as any).select("contact_id, kind"))
      .eq("status", "abierta")
      .in("kind", INCIDENCIAS_DE_UNA_PERSONA)
      .not("contact_id", "is", null)
      .order("id", { ascending: true })
      .range(desde, hasta)
  );
  const porContacto = new Map<string, string[]>();
  for (const f of filas) porContacto.set(f.contact_id, [...(porContacto.get(f.contact_id) ?? []), f.kind]);
  return porContacto;
}

/** Presupuestos de Marketing que no se sabe si salieron (`estaEnDuda`): no se reenvían solos, se resuelven en Presupuestos. */
async function presupuestosEnDuda(perfil: SlugPerfil): Promise<DeudaTuya[]> {
  if (perfil !== "marketing") return [];
  const s = createAdminClient();
  const enDuda = await completas<{ contact_id: string; envio_reservado_at: string }>("los presupuestos en duda", (desde, hasta) =>
    (s.from("marketing_budgets") as any)
      .select("contact_id, envio_reservado_at")
      .eq("estado", "listo")
      .not("envio_reservado_at", "is", null)
      .eq("programado_error", TEXTO_EN_DUDA)
      .order("envio_reservado_at", { ascending: false })
      .order("id", { ascending: true })
      .range(desde, hasta)
  );
  // Vienen del más nuevo al más viejo: con dos, queda la fecha del que más espera.
  const desdeCuando = new Map(enDuda.map((b) => [b.contact_id, b.envio_reservado_at]));
  const abiertas = await Promise.all(
    enTandas([...desdeCuando.keys()]).map((ids) =>
      oportunidadesDe(perfil, "de quién son los presupuestos en duda", (q) => q.in("contact_id", ids).neq("capture_state", "perdido").or("attention_category.is.null,attention_category.neq.detencion"))
    )
  );
  const accion = { texto: "Ver en Presupuestos", href: conVueltaAlGrupo("/panel/marketing/presupuestos", perfil, "prioritarios") };
  return abiertas.flat().flatMap((o): DeudaTuya[] => {
    const persona = { contactId: o.contact_id, conversationId: o.conversation_id };
    const clave = claveDePersona(persona);
    if (!clave) return [];
    return [{ clave, ...persona, oportunidadId: o.id, nombre: o.contacts?.full_name ?? null, desde: desdeCuando.get(o.contact_id ?? "") ?? null, texto: null, motivo: "No se sabe si le llegó el presupuesto", accion, chat: o }];
  });
}

/** `pidieronPersona`: las claves de quienes pidieron hablar con alguien, los mismos que cuenta el aviso de Hoy. */
export async function leerPrioritarios(perfil: SlugPerfil, ahora = new Date()): Promise<LecturaDeGrupo & { pidieronPersona: string[] }> {
  const desde30 = new Date(ahora.getTime() - DIAS_NIVEL_3 * DIA).toISOString();
  const graves = incidenciasGraves({ rubroId: RUBRO_IDS[perfil] });
  const [deLaLista, conIncidencia, deudas, enDuda, posibles, interesados, viejos] = await Promise.all([
    listaUnica(perfil).then(async (l) => ({ ...l, turnos: await turnosDe(l.lista.filter((p) => !p.motivos.includes("pidio_persona"))) })),
    graves,
    graves.then((g) => deudasEnTusChats(perfil, desde30, g, ahora)),
    presupuestosEnDuda(perfil),
    oportunidadesDe(perfil, "las posibles captaciones", (q) => aplicarCondiciones(q, condiciones("posible_captacion"))),
    interesadosSinAtender(perfil, desde30),
    sinContestarHaceDias(perfil, desde30, ahora),
  ]);
  return {
    filas: filasPrioritarias({ ...deLaLista, graves: conIncidencia, deudas: [...deudas, ...enDuda], posibles, interesados, ...viejos }, ahora),
    sinLeer: [],
    pidieronPersona: (soloPidieronPersona(deLaLista.lista) ?? []).map((p) => p.clave),
  };
}

export async function leerEsperan(perfil: SlugPerfil): Promise<LecturaDeGrupo> {
  const { lista, oportunidades } = await listaUnica(perfil);
  return { filas: filasDeEsperan(lista, oportunidades), sinLeer: [] };
}
