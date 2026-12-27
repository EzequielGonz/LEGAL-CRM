import { randomUUID } from "node:crypto";
import { conEvaluacion } from "@/lib/ai-agent/notas";
import { sumarMetadataMensaje } from "@/lib/mensajes-metadata";
import { destinoSinTexto, ERROR_RESPUESTA_VACIA } from "@/lib/ai-agent/respuesta-vacia";
import { calloPorDecision, errorRespuestaVacia, esRespuestaVacia, motivoSinTexto } from "@/lib/webhooks/motivo-vacio";
import { bloqueHorarioAtencion } from "@/lib/horario-atencion";
import { GoogleGenAI, type Content, type Part } from "@google/genai";
import { createAdminClient } from "@/lib/supabase/admin";
import { exigir } from "@/lib/base/resultado";
import { anotarAlTerminar } from "@/lib/cerebro/nucleo/bitacora-servidor";
import { perfilDeArea } from "@/lib/navegacion";
import { AutomaticSendBlockedError, bloqueoReintentable, sendOutboundMessage } from "@/lib/messaging";
import { getAvailableSlots, createAppointment, horarioOfrecido, ocupaTurno } from "@/lib/agenda";
import { notifyAdminOfClosedAppointment, notifyAdminOfQualifiedIntake } from "@/lib/notify";
import { notifyMarketingHandoff } from "@/lib/notify-marketing";
import { toolsForArea } from "./tools";
import {
  buildMarketingBrief,
  ensureLead,
  getLeadByContact,
  logMarketingEvent,
  setMarketingOutcome,
  sourceDetailFor,
  type MarketingOutcome,
} from "@/lib/marketing/leads";
import { analyzeLead } from "@/lib/marketing/analysis";
import { aprobarPresupuesto, briefVenta, marcarAceptacion, pedirPresupuesto, registrarVenta } from "@/lib/marketing/presupuestos";
import { esAceptacion } from "@/lib/marketing/venta";
import { getAutomationPause } from "@/lib/automation-pause";
import { atenderLineaSinAgente, detencionPorBaja } from "@/lib/atencion/linea-sin-agente";
import { agentReadiness, getProfile, profileIdForArea } from "@/lib/profiles";
import type { Area } from "@/lib/supabase/database.types";
import { ensureOpportunity } from "@/lib/opportunities";
import {
  elegirRutaJuridica,
  marcarInteresado,
  registrarCaptacion,
  registrarDetencion,
  registrarZona,
  rubroSlugDe,
  solicitarAtencion,
} from "@/lib/captacion";
import { clasificarAtencion, type MotivoAtencion } from "@/lib/captacion/reglas";
import { crearCitaIa } from "@/lib/citas";
import { contactBlockReason, detencionSinVerificar, type DetentionMotive } from "@/lib/detention";
import { instruccionReparacion, validarTextoSalida } from "@/lib/agentes/contrato";
import { cierreDeReserva, esCierreValido, instruccionCierre, pedidoDeCierre } from "@/lib/agentes/cierre-captacion";
import { armarContexto, armarResumen } from "@/lib/agentes/contexto";
import { asignacionActiva, contenidoAsignado } from "@/lib/agentes/servicio";
import { identificadorModelo } from "@/lib/agentes/modelo";
import { textoDeEvidencia, type MensajeParaEvidencia } from "@/lib/captacion/evidencia";
import { buscarPruebaEnHistorial, notaSinPrueba, validarPruebaDeCaptacion, type PruebaDeCaptacion } from "@/lib/captacion/prueba";
import type { RubroSlug } from "@/lib/captacion/reglas";
import { registrarTurno } from "@/lib/experimento/servicio";
import { chequearTopeGemini, chequearTopeClaude } from "@/lib/presupuesto/servidor";
import { anotarGastoClaude } from "@/lib/presupuesto/llamada";
import { MARCA_TOPE_GASTO } from "@/lib/presupuesto/reglas";
import { claude, hayClaveClaude, mensajeErrorClaude, resolverModeloClaude } from "@/lib/claude/cliente";
import { parametrosDeModelo } from "@/lib/claude/modelos";
import { contenidosGeminiAClaude, declaracionesAHerramientas, partesGeminiDeClaude } from "@/lib/claude/mensajes";
import { usoDeRespuesta } from "@/lib/claude/precios";
import { instruccionesDeRol } from "@/lib/agentes/roles";
import { buildSystemPrompt, criterioDelRubro, REGLAS_ESTRICTAS } from "./prompt";
import { GUIA_CAPTACION_Y_CIERRE } from "@/lib/agentes/guia-cierre";
import { conTiempoYReintento, debeProbarClaude, esFallaTransitoria, MARCA_FALLA_MODELO, MARCA_OTRO_ENTRANTE } from "@/lib/ai-agent/reintento";
import { COLUMNAS_DE_ESPERA, MIRAR_ATRAS, noCambiaLaEspera, rescatable, salioSoloElPresupuesto, tandaDeLaPersona, ultimoQueCuenta, type MensajeDelChat } from "@/lib/ai-agent/espera";
import { marcaDeTiempo } from "@/lib/agentes/tiempo-historial";
import { modoDelContacto } from "@/lib/agentes/entrante";
import { historialConPlantillas } from "@/lib/agentes/historial-servidor";
import { respuestaAnteCierre } from "@/lib/agentes/ante-cierre";
import { suenaARechazo } from "@/lib/hoy/baja";
import { cierreDeTanda, ultimoDicho } from "@/lib/hoy/descartes";
import { esPostergaFirme, instruccionUltimaRespuesta } from "@/lib/agentes/plantillas-en-historial";
import { motivoParaNoResponder, pareceContestador, TEXTO_SILENCIO_ANTE_CONTESTADOR, TEXTO_SIN_RESPUESTA } from "@/lib/agentes/automaticos";
import { bloqueFichaNegocio, leerFichaNegocio } from "@/lib/agentes/ficha-negocio";
import { INSTRUCCION_DATOS_EXCEL, datosExcelParaBot, filasDelRubro, type FilaDeBase } from "@/lib/bases/datos-excel";
import { leerFilasDeBase } from "@/lib/bases/filas-del-contacto";
import { conocimientoParaTurno, rubroDeConocimiento } from "@/lib/conocimiento/servicio";
import { estadoLaboratorio, registrarVariante } from "@/lib/laboratorio/en-vivo";
import { ajustesDeVersion, bloqueRolLaboratorio, componerInstrucciones, esModeloNoEncontrado, pedidoConModelo, planDelTurno, varianteRegistrable } from "@/lib/laboratorio/reglas";
import { NOTA_AUDIO_PARA_AGENTE, cuerpoParaAgente, hayAudioSinContestar } from "@/lib/audios/reglas";
import { marcarCreditoIAOk, marcarSinCreditoIA } from "@/lib/ia/credito-servidor";
import { datosConMarcaPenal, estaMarcadaPenal, notasConMarcaPenal, ramaDeConsulta, ULTIMOS_ENTRANTES_PARA_MARCA, urgenciaPenal, type DatosMarcaPenal } from "@/lib/juridico/rama-penal";

const MAX_TOOL_ITERATIONS = 6;

/** 21/10: guía común de captación y cierre (todo mensaje se responde, venga de donde venga). */
export const BLOQUE_RESPONDER_SIEMPRE = GUIA_CAPTACION_Y_CIERRE;
const HISTORY_LIMIT = 30;

// Agente IA basado en Google Gemini (antes usaba la API de Anthropic/Claude;
// se migró por un problema de facturación con la tarjeta en Anthropic
// Console — Gemini tiene un nivel gratuito para arrancar sin cargar tarjeta).
let _client: GoogleGenAI | null = null;
function gemini() {
  if (!_client) _client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  return _client;
}

/**
 * Modelo del agente, separado de las decisiones para poder probar el flujo
 * completo sin llamar a la IA real. Por defecto, Gemini.
 */
export type ModeloAgente = (req: {
  contents: Content[];
  systemInstruction: string;
  tools: unknown[];
  /** Modelo pedido; sin dato, el vigente (Gemini 3.8 Flash o GEMINI_MODEL). */
  modelo?: string;
}) => Promise<{ parts: Part[]; tokensEntrada?: number; tokensSalida?: number; tokensRazonamiento?: number; modeloRespuesta?: string | null; motivoVacio?: string | null }>;

/**
 * En qué terminó el turno: «enviado» si salió una respuesta. Si quedó sin salir por una falla pasajera (la base no dejó
 * leer el chat, la línea no respondió), «derivado» si el chat pasó a una persona o «sin_salir» si tampoco se pudo. Sin
 * valor: no correspondía responder.
 */
export type ResultadoTurno = "enviado" | "derivado" | "sin_salir" | void;

/**
 * - `desdeRescate`: es el único reintento de ese mensaje. Si también falla, el chat pasa a una persona en ese momento.
 * - `sinAviso`: si falla, no se le manda «te contacta un asesor» (hay una persona del equipo mirando el chat).
 */
export interface OpcionesDeTurno {
  desdeRescate?: boolean;
  sinAviso?: boolean;
  /** 26/12: id del mensaje que abrió este turno, si antes salió algo que tarda. Si ya llegó otro después, contesta el turno de ese. */
  entrante?: string;
}

/**
 * 12/12 (orden 19, tarea 1 del traspaso): Claude de respaldo cuando Gemini no
 * puede responder (402 sin crédito, 429, 5xx o tiempo agotado). Una sola
 * llamada, con el mismo historial y las mismas herramientas (convertidas al
 * formato de Anthropic con las funciones de ./mensajes) y devuelta en partes
 * al estilo de Gemini para que el resto del turno (el bucle de herramientas de
 * runAgentTurnCon) siga igual sea cual sea el proveedor que respondió. Pasa
 * por el tope de gasto de Claude (el mismo de toda la cuenta) y anota el gasto
 * con origen «bots». Lanza si no hay clave, si el tope está alcanzado o si
 * Claude tampoco responde: quien llama decide qué hacer (modeloGemini sigue
 * con el error original de Gemini).
 */
const TIEMPO_CLAUDE_RESPALDO_MS = 20_000;

const modeloClaude = async (req: { contents: Content[]; systemInstruction: string; tools: unknown[] }): Promise<Awaited<ReturnType<ModeloAgente>>> => {
  if (!hayClaveClaude()) throw new Error("Claude de respaldo: falta la clave de Claude en Vercel.");
  const tope = await chequearTopeClaude();
  if (tope.bloquea) throw new Error(`Claude de respaldo: ${tope.motivo}`);
  const opcion = await resolverModeloClaude();
  if (!opcion) throw new Error("Claude de respaldo: la cuenta no tiene modelos disponibles.");
  const params = parametrosDeModelo(opcion, null, 2048);
  const mensajes = contenidosGeminiAClaude(req.contents, { imagenes: opcion.imagenes, pdf: opcion.pdf });
  const herramientas = declaracionesAHerramientas(req.tools);
  const inicio = Date.now();
  try {
    const r: any = await claude().messages.create(
      {
        model: opcion.id,
        ...params,
        system: req.systemInstruction,
        messages: mensajes,
        ...(herramientas.length > 0 ? { tools: herramientas, tool_choice: { type: "auto" } } : {}),
      } as any,
      { timeout: TIEMPO_CLAUDE_RESPALDO_MS, maxRetries: 0 }
    );
    const uso = usoDeRespuesta(r.usage);
    const parts = partesGeminiDeClaude(r.content ?? []) as unknown as Part[];
    const huboRespuesta = parts.some((p) => (typeof p.text === "string" && p.text.trim()) || p.functionCall);
    await anotarGastoClaude({ origen: "bots", modelo: opcion.id, precio: opcion.precio, uso, latenciaMs: Date.now() - inicio, resultado: huboRespuesta ? "enviado" : "sin_texto" });
    return {
      parts,
      tokensEntrada: uso.entrada + uso.cacheEscritura + uso.cacheLectura,
      tokensSalida: uso.salida,
      tokensRazonamiento: 0,
      modeloRespuesta: opcion.id,
      motivoVacio: motivoSinTexto({ fin: r.stop_reason }),
    };
  } catch (err) {
    await anotarGastoClaude({ origen: "bots", modelo: opcion.id, precio: opcion.precio, uso: { entrada: 0, salida: 0 }, latenciaMs: Date.now() - inicio, resultado: "error", error: mensajeErrorClaude(err) });
    throw err;
  }
};

const modeloGemini: ModeloAgente = async ({ contents, systemInstruction, tools, modelo }) => {
  // 15/11: tiempo máximo de 20 s y un reintento (ver ./reintento).
  try {
    const response = await conTiempoYReintento(
      () =>
        gemini().models.generateContent({
          model: modelo || identificadorModelo(),
          contents,
          config: { systemInstruction, tools: [{ functionDeclarations: tools as any }] },
        }),
      { debeReintentar: esFallaTransitoria }
    );
    const u: any = (response as any).usageMetadata ?? {};
    return {
      parts: response.candidates?.[0]?.content?.parts ?? [],
      tokensEntrada: u.promptTokenCount ?? 0,
      tokensSalida: u.candidatesTokenCount ?? 0,
      tokensRazonamiento: u.thoughtsTokenCount ?? 0,
      modeloRespuesta: (response as any).modelVersion ?? null,
      motivoVacio: motivoSinTexto({ fin: response.candidates?.[0]?.finishReason, bloqueo: response.promptFeedback?.blockReason }),
    };
  } catch (err) {
    // 12/12 (orden 19, tarea 1): Gemini sin crédito, saturado o sin responder a
    // tiempo. Se anota el 402 igual (Hoy y Salud lo siguen mostrando aunque el
    // bot responda por Claude) y se repite el turno con Claude de respaldo. Sin
    // clave de Claude o con su tope alcanzado, sigue el error original de
    // Gemini: nada cambia para el bot respecto de antes de esta tarea.
    void marcarSinCreditoIA(err).catch(() => {});
    if (debeProbarClaude(err)) {
      try {
        return await modeloClaude({ contents, systemInstruction, tools });
      } catch (errClaude) {
        console.error("[agente] Claude de respaldo no pudo responder; sigue el error de Gemini:", (errClaude as any)?.message ?? errClaude);
      }
    }
    throw err;
  }
};

let _modelo: ModeloAgente = modeloGemini;
/** Solo pruebas: reemplaza el modelo (null vuelve a Gemini). */
export function usarModeloAgente(modelo: ModeloAgente | null) {
  _modelo = modelo ?? modeloGemini;
}

// criterioDelRubro y buildSystemPrompt viven en ./prompt (los comparte «Probar el bot real»).

/** Convierte el historial de `messages` al formato de contenidos de Gemini
 *  (`role: "user" | "model"`, cada uno con `parts`), fusionando mensajes
 *  consecutivos del mismo rol. */
function buildHistory(rows: { direction: string; body: string | null; created_at?: string | null }[]): Content[] {
  const history: Content[] = [];
  let anterior: string | null = null;
  let huboEntrante = false;

  for (const row of rows) {
    if (!row.body) continue;
    const role: "user" | "model" = row.direction === "entrante" ? "user" : "model";
    // 15/11: si la persona vuelve a escribir después de más de un día, el bot lo ve.
    // Revisión: solo si la persona ya había escrito antes (la primera respuesta a una campaña vieja no se marca).
    const marca = role === "user" && huboEntrante ? marcaDeTiempo(anterior, row.created_at ?? null) : null;
    if (row.created_at) anterior = row.created_at;
    if (role === "user") huboEntrante = true;
    const body: string = marca ? `${marca}\n${row.body}` : row.body;
    const last = history[history.length - 1];
    const lastPart = last?.parts?.length === 1 ? last.parts[0] : undefined;
    if (last && last.role === role && lastPart && typeof lastPart.text === "string") {
      lastPart.text += `\n${body}`;
    } else {
      history.push({ role, parts: [{ text: body }] });
    }
  }

  return history;
}

/**
 * Corre un turno completo del agente IA para una conversación: arma el
 * contexto, deja que el modelo use herramientas (guardar datos, consultar
 * agenda, agendar, escalar) y finalmente envía la respuesta de texto al
 * prospecto por el canal correspondiente.
 */
export async function runAgentTurn(conversationId: string, opciones: OpcionesDeTurno = {}): Promise<ResultadoTurno> {
  return runAgentTurnCon(conversationId, _modelo, opciones);
}

async function runAgentTurnCon(conversationId: string, modelo: ModeloAgente, { desdeRescate = false, sinAviso = false, entrante }: OpcionesDeTurno): Promise<ResultadoTurno> {
  // Pausa general de respuestas de la IA (Configuración → Pausa general).
  // Mientras está activa, los mensajes quedan para atención manual.
  // 26/12: una lectura que falla no es «no corresponde»: el turno no corrió y quien llama lo puede volver a intentar.
  const sinLeer = (que: string, error: unknown): ResultadoTurno => {
    console.error(`[agente] ${conversationId}: no se pudo leer ${que}:`, (error as Error)?.message ?? error);
    return "sin_salir";
  };
  const pausa = await getAutomationPause();
  if (pausa.readError) return sinLeer("la pausa general", pausa.readError);
  if (pausa.aiRepliesPaused) return;

  const supabase = createAdminClient();

  const { data: conversation, error: errorChat } = await supabase
    .from("conversations")
    .select("*, contacts(*)")
    .eq("id", conversationId)
    .maybeSingle();
  if (errorChat) return sinLeer("el chat", errorChat);

  if (!conversation || !conversation.ai_enabled) return;

  const area: Area = conversation.area;
  const contact = (conversation as any).contacts;

  const { data: agentConfig, error: errorAgente } = await supabase
    .from("ai_agents")
    .select("*")
    .eq("area", area)
    .maybeSingle();
  if (errorAgente) return sinLeer("el agente del área", errorAgente);

  if (!agentConfig || !agentConfig.active) return;

  // Sin nombre de presentación o marca cargados en el perfil, el agente no responde.
  let readiness: Awaited<ReturnType<typeof agentReadiness>>;
  try {
    readiness = await agentReadiness(area, true);
  } catch (err) {
    return sinLeer("el perfil", err);
  }
  if (!readiness.ready) {
    console.warn(`[agente] No responde en ${area}: falta configurar ${readiness.missing.join(", ")}`);
    return;
  }
  const profile = await getProfile(profileIdForArea(area)!);
  const identity = {
    presentationName: profile?.agent_presentation_name?.trim() ?? "",
    brandName: profile?.brand_name?.trim() ?? "",
  };

  const { data: messageRows, error: errorMensajes } = await supabase
    .from("messages")
    .select("id, direction, sender_type, body, metadata, created_at, message_type, audio_texto, audio_texto_estado")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(HISTORY_LIMIT);
  if (errorMensajes) return sinLeer("la charla", errorMensajes);
  // Se piden los ÚLTIMOS mensajes (antes se tomaban los primeros 30 y en
  // charlas largas el agente no veía lo más reciente) y se ordenan.
  // 13/11: un audio que se pudo pasar a texto se lee como lo que dijo la persona.
  // 25/12: el pedido automático de «¿me lo podés escribir?» al final del chat no contesta lo que la persona preguntó antes.
  const todos = (messageRows ?? []) as any[];
  // 26/12: el presupuesto que salió solo después de la última respuesta de verdad se saca de la charla para decidir qué
  // contestar (tampoco separa lo que la persona escribió antes y después), y vuelve al armar lo que lee el modelo.
  const respondido = todos.findIndex((m) => m.direction === "saliente" && !noCambiaLaEspera(m));
  const esPresupuestoRecien = (m: any, i: number) => (respondido < 0 || i < respondido) && salioSoloElPresupuesto(m);
  const presupuestoRecien = todos.filter(esPresupuestoRecien).reverse();
  const recientes = todos.filter((m, i) => !esPresupuestoRecien(m, i));
  while (recientes.length && recientes[0].direction === "saliente" && noCambiaLaEspera(recientes[0])) recientes.shift();
  // 26/12: mientras salía el presupuesto la persona volvió a escribir. Ese mensaje tiene su turno, que lee los dos.
  if (entrante) {
    const este = recientes.findIndex((m) => m.id === entrante);
    if (recientes.slice(0, Math.max(este, 0)).some((m) => m.direction === "entrante" && rescatable(m))) return;
  }
  const ordenados = recientes.reverse().map((m) => ({ ...m, body: cuerpoParaAgente(m) }));
  const conAudio = hayAudioSinContestar(ordenados);
  // 24/10: las plantillas se ven con su texto real y sus botones, y la
  // respuesta con botón queda marcada y clasificada (vale para cualquier plantilla).
  const { filas: conPlantillas, ultima: ultimaRespuesta } = await historialConPlantillas(ordenados as any[]);

  // El presupuesto va antes de la pregunta: el modelo sabe que ya se mandó y lo último que lee es la persona. Va sin hora
  // para no tapar que ella volvió a escribir varios días después.
  const pregunta = conPlantillas.findLastIndex((m: any) => m.direction !== "entrante") + 1;
  const messages = buildHistory([...conPlantillas.slice(0, pregunta), ...presupuestoRecien.map((m) => ({ ...m, created_at: null })), ...conPlantillas.slice(pregunta)]);
  // 24/10: para no responder dos veces cuando llegan dos mensajes seguidos.
  const inicioTurno = new Date().toISOString();
  const ultimoEntranteVisto = [...ordenados].reverse().find((m: any) => m.direction === "entrante")?.created_at ?? null;
  if (messages.length === 0 || messages[messages.length - 1].role !== "user") {
    // No hay nada nuevo del prospecto para responder.
    return;
  }

  // 24/10: del otro lado hay un contestador automático (o un bucle con uno):
  // no se responde, no se usan herramientas, no se deriva a una persona y no
  // se guardan datos. Cuando escriba una persona real, el bot responde.
  const sinResponder = motivoParaNoResponder(ordenados as any[], new Date());
  if (sinResponder) {
    await registrarTurno({
      experimentId: null,
      candidato: null,
      precio: null,
      opportunityId: null,
      conversationId,
      rubroId: contact.rubro_id ?? null,
      proveedor: "gemini_api",
      modeloPedido: identificadorModelo(),
      modeloRespuesta: null,
      llamadas: 0,
      tokensEntrada: 0,
      tokensSalida: 0,
      tokensRazonamiento: 0,
      latenciaMs: 0,
      herramientas: [],
      resultado: "bloqueado",
      error: TEXTO_SIN_RESPUESTA[sinResponder],
    });
    return;
  }

  // 24/10: un contacto detenido que vuelve a escribir sí recibe respuesta, salvo el número de una menor.
  const bloqueo = await contactBlockReason(contact.id);
  if (detencionSinVerificar(bloqueo)) return sinLeer("si está detenido", "sin respuesta");
  if (bloqueo?.minorReported) return;

  // 26/12 (lineas-06): con «Agente» destildado en la línea por la que se contestaría, el bot no responde. Si algo no se
  // pudo leer o guardar, no se responde y se vuelve a mirar.
  try {
    if (await atenderLineaSinAgente(supabase, conversationId)) return;
  } catch (err) {
    console.error(`[agente] No se pudo resolver si la línea de ${conversationId} contesta con el bot:`, (err as Error)?.message ?? err);
    return "sin_salir";
  }

  // ¿Viene de una campaña? Se busca en campaign_contacts por contact_id (no
  // por contacts.campaign_id, que solo queda seteado en el flujo viejo de
  // importación directa a una campaña) la más reciente en la que participó.
  // Si su estado todavía es "esperando respuesta" (lo dejamos así al mandar
  // la plantilla), esta es su primera respuesta.
  const { data: latestCampaignContact } = await supabase
    .from("campaign_contacts")
    .select("campaign_id, sent_at, campaigns(name, agent_role_id)")
    .eq("contact_id", contact.id)
    .order("sent_at", { ascending: false, nullsFirst: false })
    .limit(1)
    .maybeSingle();
  const campaignName = (latestCampaignContact as any)?.campaigns?.name ?? null;
  const isFirstReplyToCampaign =
    !!campaignName && contact.status === "esperando_respuesta_prospecto";
  // 24/10: sin base ni campaña, escribió por su cuenta → bot general con venta consultiva.
  const modo = modoDelContacto({ importedBaseId: contact.imported_base_id ?? null, campaignName, campaignId: (latestCampaignContact as any)?.campaign_id ?? null });
  const rolDeCampana = (latestCampaignContact as any)?.campaigns?.agent_role_id ?? null;

  // Sacamos al contacto de "esperando respuesta" apenas responde: si no,
  // un segundo mensaje suyo antes de que la IA llegue a calificarlo dispara
  // de nuevo la pregunta de "¿segue vigente tu consulta?" en cada turno.
  if (contact.status === "esperando_respuesta_prospecto") {
    await supabase.from("contacts").update({ status: "en_conversacion" }).eq("id", contact.id);
  }

  // Oportunidad (21/10: ya no hay comparación de agentes; responde siempre el modelo vigente).
  let opportunityId: string | null = null;
  try {
    opportunityId = (await ensureOpportunity({ contactId: contact.id, conversationId })).id;
  } catch (err) {
    console.error("[agente] No se pudo leer la oportunidad:", err);
  }
  const modeloPedido = identificadorModelo();

  const system = buildSystemPrompt(agentConfig as any, {
    area,
    fullName: contact.full_name,
    dniCuil: contact.dni_cuil,
    qualificationData: contact.qualification_data ?? {},
    campaignName,
    isFirstReplyToCampaign,
    modo,
  }, identity);
  // Marketing (16/10): si la persona acepta escuchar la propuesta, recién ahí
  // se hace el análisis profundo con fuentes reales (con el modelo del
  // candidato durante la comparación). Se espera hasta ~20 s; si tarda más,
  // sigue desde el latido y el agente pregunta mientras tanto.
  if (area === "marketing") {
    try {
      const ultimoTexto = ordenados.filter((m: any) => m.direction === "entrante").slice(-1)[0]?.body ?? "";
      if (esAceptacion(ultimoTexto) && (await marcarAceptacion(contact.id))) {
        const lead = await getLeadByContact(contact.id);
        if (lead) {
          await Promise.race([analyzeLead(lead.id, { investigar: true }), new Promise((r) => setTimeout(r, 20_000))]);
        }
      }
    } catch (err) {
      console.error("[agente] No se pudo iniciar el análisis al aceptar:", err);
    }
  }
  // Marketing: se suma lo que el sistema sabe del negocio (análisis), la guía de venta y cómo registrar el resultado.
  const marketingBrief =
    area === "marketing" ? [await buildMarketingBrief(contact.id).catch(() => ""), await briefVenta(contact.id).catch(() => "")].filter(Boolean).join("\n\n") : "";
  const criterio = criterioDelRubro(area, contact.rubro_id ?? null, modo);
  const withCriterio = criterio ? `${system}\n\n${criterio}` : system;
  let systemWithBrief = marketingBrief ? `${withCriterio}\n\n${marketingBrief}` : withCriterio;
  // Etapa 3: si hay una asignación ACTIVA de la biblioteca para esta área, el
  // contexto sale de los módulos versionados (principal + derivado). Sin
  // asignación activa, responde exactamente como hoy.
  try {
    const asignacion = await asignacionActiva(area);
    if (asignacion) {
      const ag = exigir(await supabase.from("agent_library").select("version, instrucciones, limites").eq("clave", asignacion.agente_clave).maybeSingle(), "leer el agente asignado");
      // 25/12: responde la versión asignada, aunque después se haya editado.
      const asignado = await contenidoAsignado(asignacion, ag);
      if (!asignado) throw new Error(`sin contenido para ${asignacion.agente_clave} v${asignacion.version}`);
      const principal = exigir(await supabase.from("agent_library").select("instrucciones").eq("clave", "principal").maybeSingle(), "leer las instrucciones del principal");
      const ultimo = ordenados.filter((m: any) => m.direction === "entrante").slice(-1)[0]?.body ?? "";
      const slug = rubroSlugDe({ rubro_id: contact.rubro_id ?? null, area });
      const ctx = armarContexto({
        rubro: slug,
        modo: isFirstReplyToCampaign ? "frio" : "consulta_actual",
        identidad: identity,
        instruccionesAgente: [principal?.instrucciones ?? "", asignado.instrucciones].filter(Boolean).join("\n\n"),
        limites: asignado.limites,
        resumen: armarResumen({ rubro: slug, qualificationData: contact.qualification_data ?? {} }),
        ultimoMensaje: ultimo,
        primerTurno: isFirstReplyToCampaign,
      });
      // 15/11: la biblioteca reemplaza el armado del prompt, pero las reglas estrictas
      // y las de rechazos y origen del contacto (criterio del rubro) siguen valiendo.
      const conReglas = [ctx.systemInstruction, REGLAS_ESTRICTAS, criterio].filter(Boolean).join("\n\n");
      systemWithBrief = marketingBrief ? `${conReglas}\n\n${marketingBrief}` : conReglas;
    }
  } catch (err) {
    console.error("[agente] No se pudo leer la asignación de la biblioteca; se usa la configuración actual:", err);
  }
  // 25/10: conocimiento del bot por versiones (v1 = sin cambios; v2 = biblioteca de ventas
  // y del rubro). Va por debajo de las reglas, el rol y la ficha, que se suman después.
  // 15/11: Laboratorio del bot. Una prueba A/B vigente de la campaña de esta charla
  // decide versión y modelo; un rol aplicado desde el laboratorio (tipo de consulta o
  // perfil) entra solo si no hay rol de campaña ni de base. Sin nada de eso, el plan
  // es vacío y el pedido al modelo es idéntico al de siempre (ver src/lib/laboratorio/reglas.ts).
  const estadoLab = await estadoLaboratorio();
  const planLab = planDelTurno(estadoLab, {
    rubro: rubroDeConocimiento(contact.rubro_id ?? null, area),
    area,
    modo,
    campaignId: (latestCampaignContact as any)?.campaign_id ?? null,
    conversationId,
    envioCampanaAt: (latestCampaignContact as any)?.sent_at ?? null,
    ahora: new Date(),
  });
  const conocimiento = await conocimientoParaTurno({
    rubroId: contact.rubro_id ?? null,
    area,
    conversationId,
    entrantes: ordenados.filter((m: any) => m.direction === "entrante" && m.body).map((m: any) => String(m.body)),
    ...(planLab.forzarVersion != null ? { forzarVersion: planLab.forzarVersion } : {}),
  });
  const ajustesLab = ajustesDeVersion(estadoLab, planLab, conocimiento.version);
  if (planLab.prueba && varianteRegistrable(planLab, conocimiento.version)) {
    await registrarVariante({ pruebaId: planLab.prueba.id, conversationId, variante: planLab.prueba.variante, version: conocimiento.version, modelo: ajustesLab.modelo });
  }
  // Rol de la base (21/10): si la base del contacto tiene un rol cargado, se suma.
  // 24/10: manda el rol de la campaña; si la campaña no tiene, el de la base.
  const rol = await instruccionesDeRol(contact, { rolId: rolDeCampana, campana: campaignName });
  // Mismo orden de siempre: conocimiento → (ajustes de la versión del laboratorio) → rol.
  systemWithBrief = componerInstrucciones({
    system: systemWithBrief,
    conocimiento: conocimiento.texto,
    extras: ajustesLab.extras,
    rol,
    rolLaboratorio: planLab.rol ? bloqueRolLaboratorio(planLab.rol) : "",
  });
  // Modelo de la variante o de la versión del laboratorio; sin eso, el de siempre.
  // Si Gemini no conoce ese modelo, se reintenta una vez con el de siempre (ver llamarModelo).
  let modeloLab: string | null = ajustesLab.modelo;
  let avisoModeloLab: string | null = null;
  // 24/10: contacto detenido que vuelve a escribir: el agente lo atiende, sin ofrecer ni insistir.
  if (bloqueo) {
    systemWithBrief = `${systemWithBrief}\n\nContacto detenido (regla del sistema): esta persona ya pidió no recibir mensajes o cerró la gestión (${bloqueo.label}). Ahora volvió a escribir: respondé con respeto a lo que dice. Si trae una consulta o algo relevante, atendela como siempre; si no, contestá breve y quedá a disposición. No le ofrezcas servicios por tu cuenta, no insistas y no repitas la disculpa si ya la diste.`;
  }
  // 24/10: ficha del negocio del rubro (datos reales cargados por el equipo, editable en Bot IA).
  const ficha = await leerFichaNegocio(contact.rubro_id ?? profileIdForArea(area) ?? null);
  if (ficha) systemWithBrief = `${systemWithBrief}\n\n${bloqueFichaNegocio(ficha)}`;
  // 05/12 (plan 27/11, chats 4): lo que trajo el Excel de esta persona, solo de bases del mismo rubro y sin
  // teléfonos, documentos ni domicilio. Suma información; no reemplaza lo que diga la persona.
  const datosExcel = datosExcelParaBot(filasDelRubro(await leerFilasDeBase(contact.id, area).catch((): FilaDeBase[] => []), area));
  if (datosExcel) systemWithBrief = `${systemWithBrief}\n\n${INSTRUCCION_DATOS_EXCEL}\n${datosExcel}`;
  // Responder siempre (21/10): llegue por campaña, landing, redes o un «hola» suelto.
  systemWithBrief = `${systemWithBrief}\n\n${BLOQUE_RESPONDER_SIEMPRE}`;
  // 13/11: la persona mandó un audio que se pudo pasar a texto. Se suma una nota; el rol no se toca.
  if (conAudio) systemWithBrief = `${systemWithBrief}\n\n${NOTA_AUDIO_PARA_AGENTE}`;
  // 24/10: qué hacer con la respuesta a la plantilla (botón o equivalente).
  const instruccionRespuesta = instruccionUltimaRespuesta(ultimaRespuesta);
  if (instruccionRespuesta) systemWithBrief = `${systemWithBrief}\n\nRespuesta a la plantilla (regla del sistema, manda sobre el guion):\n${instruccionRespuesta}`;
  const tools = toolsForArea(area);
  let escalated = false;
  let finalText = "";
  // Registro del turno (costo, demora, modelo informado y resultado).
  const t0 = Date.now();
  const uso = { llamadas: 0, entrada: 0, salida: 0, razonamiento: 0, modeloRespuesta: null as string | null, motivoVacio: null as string | null, herramientas: [] as string[] };
  const llamarModelo: ModeloAgente = async (req) => {
    let r: Awaited<ReturnType<ModeloAgente>>;
    try {
      r = await modelo(pedidoConModelo(req, modeloLab));
    } catch (err) {
      if (!modeloLab || !esModeloNoEncontrado(err)) throw err;
      avisoModeloLab = `Laboratorio: el modelo ${modeloLab} no está disponible; respondió el modelo de siempre (${modeloPedido}).`;
      console.error(`[agente] ${avisoModeloLab}`);
      modeloLab = null;
      r = await modelo(req);
    }
    uso.llamadas++;
    uso.entrada += r.tokensEntrada ?? 0;
    uso.salida += r.tokensSalida ?? 0;
    uso.razonamiento += r.tokensRazonamiento ?? 0;
    uso.modeloRespuesta = r.modeloRespuesta ?? uso.modeloRespuesta;
    uso.motivoVacio = r.motivoVacio ?? null;
    return r;
  };
  const registrar = (resultado: "enviado" | "retenido" | "sin_texto" | "bloqueado" | "error", extra: { motivos?: string[]; error?: string } = {}) =>
    registrarTurno({
      experimentId: null,
      candidato: null,
      precio: null,
      opportunityId,
      conversationId,
      rubroId: contact.rubro_id ?? null,
      proveedor: "gemini_api",
      modeloPedido: modeloLab ?? modeloPedido,
      modeloRespuesta: uso.modeloRespuesta,
      llamadas: uso.llamadas,
      tokensEntrada: uso.entrada,
      tokensSalida: uso.salida,
      tokensRazonamiento: uso.razonamiento,
      latenciaMs: Date.now() - t0,
      herramientas: uso.herramientas,
      resultado,
      knowledgeVersion: conocimiento.version,
      knowledgeItems: conocimiento.claves,
      ...extra,
      ...(avisoModeloLab && !extra.error ? { error: avisoModeloLab } : {}),
    });
  // 25/12: lo último que escribió, aunque lo haya partido en varios mensajes: «no me escriban más» + «gracias» es una baja.
  const tanda = tandaDeLaPersona(ordenados as MensajeDelChat[]).map((m) => m.body);
  const cierreDeLaPersona = cierreDeTanda(tanda);
  // Contexto de las herramientas. Si la IA deriva a una persona, la
  // herramienta deja acá el permiso de un solo uso para el acuse final.
  const toolCtx: ToolContext = { area, contact, conversationId, cierre: false, finalAckToken: null, opportunityId, pendingDetention: null, postergo: esPostergaFirme(ultimaRespuesta), ultimoEntrante: ultimoDicho(tanda), historialEvidencia: ordenados.map((m: any) => ({ id: m.id ?? null, direction: m.direction, sender_type: m.sender_type ?? null, body: m.body ?? null, created_at: m.created_at ?? null })) };
  // La detención se registra DESPUÉS de la disculpa (si no, la disculpa no podría salir) y también si no salió: quien pidió
  // que no le escriban queda registrado siempre. 25/12: si la base no responde se prueba de nuevo y, si sigue sin andar,
  // el chat queda para que una persona lo cargue a mano.
  const registrarDetencionPendiente = async () => {
    const d = toolCtx.pendingDetention;
    if (!d) return;
    toolCtx.pendingDetention = null;
    for (let intento = 1; ; intento++) {
      try {
        await registrarDetencion({ contactId: contact.id, motivo: d.motivo, menor: d.menor, actor: "ia", nota: d.nota, motivoAtencion: d.motivoAtencion });
        return;
      } catch (err) {
        console.error(`[agente] No se pudo registrar la detención en ${conversationId} (intento ${intento}):`, err);
        if (intento < 3) await new Promise((r) => setTimeout(r, intento * 400));
        else break;
      }
    }
    await atencionDelAgente(toolCtx, "consulta_fuera_alcance", "Pidió que no le escriban (o hay que dejar de escribirle) y no se pudo registrar. Detenelo a mano desde la ficha.")
      .catch((err) => console.error(`[agente] Tampoco se pudo avisar que falta detener a ${conversationId}:`, err));
  };
  // 25/12: lo que se resuelve sin la IA cuando no hay respuesta del modelo. A quien puede haber dicho que no, o a un
  // contestador, no le sale un «te contacta un asesor»: el chat lo mira una persona.
  const sinAvisarle = () => !!cierreDeLaPersona || suenaARechazo(toolCtx.ultimoEntrante) || suenaARechazo(tanda.join(" ")) || pareceContestador(toolCtx.ultimoEntrante);
  // Horario de atención (18/10, todos los perfiles): fuera de la franja de asesores igual se capta.
  systemWithBrief = `${systemWithBrief}\n\n${bloqueHorarioAtencion(new Date())}`;

  // 22/11: tope de gasto de IA (USD 30 por mes para los bots; el tope diario por perfil es solo aviso salvo `frenoDiario`).
  // Con el tope alcanzado el bot no se corta en seco: no llama al modelo, responde con el
  // cierre de reserva del rubro (el mismo que sale si el modelo no da uno válido), el chat
  // pasa a una persona con su tarea de atención y Salud lo muestra. Por debajo del tope no
  // cambia nada. Si no se puede medir el gasto, el bot sigue (ver chequearTopeGemini).
  const tope = await chequearTopeGemini({ area, rubroId: contact.rubro_id ?? null }, new Date(), "en_vivo");
  if (tope.bloquea) {
    const marcaTope = `${MARCA_TOPE_GASTO}_${tope.estado === "tope_mes" ? "mes" : "dia"}: ${tope.motivo}`.slice(0, 400);
    console.warn(`[agente] Tope de gasto de IA en ${conversationId}: ${tope.motivo}`);
    try {
      if (cierreDeLaPersona?.detencion) {
        toolCtx.pendingDetention = detencionPorBaja(cierreDeLaPersona);
        await registrarDetencionPendiente();
        await registrar("bloqueado", { error: `${marcaTope} (pidió la baja: quedó registrada y no salió nada)`.slice(0, 480) });
        return;
      }
      await atencionDelAgente(toolCtx, "consulta_fuera_alcance", `La IA está frenada por el tope de gasto. ${tope.motivo}`);
      if (sinAvisarle()) {
        await registrar("bloqueado", { error: `${marcaTope} (pasó a una persona, sin avisarle)`.slice(0, 480) });
        return;
      }
      await sendOutboundMessage({
        conversationId,
        senderType: "agente_ia",
        body: cierreDeReserva(area, contact.full_name),
        origin: "respuesta_entrante",
        finalAckToken: toolCtx.finalAckToken,
      });
      await registrar("enviado", { error: marcaTope });
    } catch (err) {
      if (err instanceof AutomaticSendBlockedError) {
        await registrar("bloqueado", { error: `${marcaTope} (${err.message})`.slice(0, 480) });
        return;
      }
      await registrar("error", { error: `${marcaTope} (${String((err as any)?.message ?? err)})`.slice(0, 480) });
      throw err;
    }
    return;
  }

  // La respuesta quedó sin salir por una falla pasajera, no por una decisión: se registra como falla reintentable (con la
  // marca) para que el rescate lo vuelva a intentar una vez y no quede sin respuesta. Si ya corrieron herramientas con
  // efectos, repetir el turno los duplicaría: sin marca y a una persona.
  const quedoSinSalir = async (motivo: string): Promise<ResultadoTurno> => {
    const conEfectos = uso.herramientas.length > 0;
    await registrar("error", { error: `${conEfectos ? "falla_con_herramientas" : MARCA_FALLA_MODELO}: ${motivo}` });
    // 25/12: si ya era la segunda falla, o el único reintento, no queda esperando sin que nadie se entere.
    const derivado = await derivarSiFallaDeNuevo({ conversationId, contactId: contact.id, opportunityId, desde: ultimoEntranteVisto, yaMismo: conEfectos || desdeRescate, nota: conEfectos ? "El bot ejecutó acciones pero su respuesta no salió: no se repite el turno para no duplicarlas. Contestá vos." : desdeRescate ? NOTA_RESCATE_FALLIDO : undefined });
    return derivado ? "derivado" : "sin_salir";
  };

  let retenido: string[] | null = null;
  let anteContestador = false;
  try {
  for (let i = 0; i < MAX_TOOL_ITERATIONS; i++) {
    const response = await llamarModelo({ contents: messages, systemInstruction: systemWithBrief, tools });

    const candidateParts: Part[] = response.parts ?? [];
    const textParts = candidateParts.filter((p) => typeof p.text === "string");
    finalText = textParts.map((p) => p.text).join("\n").trim();

    const functionCallParts = candidateParts.filter((p) => !!p.functionCall);
    if (functionCallParts.length === 0) break;

    // Guardamos el turno del modelo tal cual vino (texto + llamadas a
    // función) para mantener el historial consistente en la próxima vuelta.
    messages.push({ role: "model", parts: candidateParts });

    const responseParts: Part[] = [];
    for (const part of functionCallParts) {
      const call = part.functionCall!;
      uso.herramientas.push(call.name ?? "");
      const result = await executeTool(call.name ?? "", call.args ?? {}, toolCtx);
      responseParts.push({
        functionResponse: {
          // Gemini 3.x: la respuesta referencia la llamada por id y nombre.
          ...(call.id ? { id: call.id } : {}),
          name: call.name,
          response: result.output as Record<string, unknown>,
        },
      });
      if (result.escalated) escalated = true;
    }

    messages.push({ role: "user", parts: responseParts });

    // No cortamos el loop apenas se escala: dejamos que el modelo haga una
    // última pasada (sin más llamadas a función, ya que ai_enabled quedó en
    // false) para que le confirme al prospecto que lo va a contactar una
    // persona. El tope de MAX_TOOL_ITERATIONS sigue protegiendo contra loops
    // largos.
    if (escalated && i === MAX_TOOL_ITERATIONS - 1) break;
  }

  // 15/11: después de captar, la respuesta es la última del bot (el chat pasa a
  // una persona). Tiene que agradecer y cerrar sin preguntas; si no, se pide una
  // corrección y, si tampoco sirve, sale el cierre fijo del rubro.
  if (toolCtx.cierre && !esCierreValido(finalText)) {
    try {
      messages.push({ role: "user", parts: [{ text: pedidoDeCierre(area) }] });
      const r3 = await llamarModelo({ contents: messages, systemInstruction: systemWithBrief, tools });
      const t3 = (r3.parts ?? []).filter((p) => typeof p.text === "string").map((p) => p.text).join("\n").trim();
      finalText = esCierreValido(t3) && validarTextoSalida(t3).ok ? t3 : cierreDeReserva(area, contact.full_name);
    } catch (err) {
      console.error("[agente] No se pudo pedir el cierre:", err);
      finalText = cierreDeReserva(area, contact.full_name);
    }
  }

  // Etapa 3 (R07): validación determinista del texto antes de enviar. Si no
  // pasa, se pide UNA reparación; si vuelve a fallar, se retiene y va a una persona.
  if (finalText) {
    let v = validarTextoSalida(finalText);
    if (!v.ok) {
      try {
        messages.push({ role: "user", parts: [{ text: instruccionReparacion(v) }] });
        const r2 = await llamarModelo({ contents: messages, systemInstruction: systemWithBrief, tools });
        const t2 = (r2.parts ?? []).filter((p) => typeof p.text === "string").map((p) => p.text).join("\n").trim();
        const v2 = validarTextoSalida(t2);
        if (v2.ok && t2 && (!toolCtx.cierre || esCierreValido(t2))) finalText = t2;
        // 04/12: se guardan los motivos del primer texto y los de la reparación
        // (antes quedaba solo «texto_vacio» y se perdía por qué se retuvo).
        else v = { ...v2, motivos: [...new Set([...v.motivos, ...v2.motivos])] };
      } catch (err) {
        console.error("[agente] No se pudo reparar la respuesta:", err);
      }
      if (!validarTextoSalida(finalText).ok && toolCtx.cierre) {
        // El cierre después de captar no se retiene: sale el del rubro.
        finalText = cierreDeReserva(area, contact.full_name);
      } else if (!validarTextoSalida(finalText).ok) {
        console.warn(`[agente] Respuesta retenida en ${conversationId}: ${v.motivos.join(", ")}`);
        await atencionDelAgente(toolCtx, "consulta_fuera_alcance", `Respuesta retenida por el validador: ${v.motivos.join(", ")}`);
        finalText = "";
        retenido = v.motivos;
      }
    }
  }
  // 11/12 (pedido del dueño): si la persona cerró la charla, el bot no le contesta con otra pregunta de venta.
  // Ante un cierre claro sale una despedida corta; ante una baja, nada.
  // 25/12: si pidió la baja y el bot no la registró, queda registrada en este mismo turno, también si pasa a una persona.
  if (cierreDeLaPersona?.detencion && !toolCtx.cierre) toolCtx.pendingDetention ??= detencionPorBaja(cierreDeLaPersona);
  if (!toolCtx.cierre && !escalated && !retenido) {
    const anteCierre = respuestaAnteCierre(cierreDeLaPersona, finalText);
    finalText = anteCierre.texto;
    if (anteCierre.silencio) toolCtx.silencioPedido = true;
  }
  // 4/12 · auditoría: un turno sin texto ya no deja a la persona en silencio sin que nadie se entere.
  const sinTexto = destinoSinTexto({ texto: finalText, retenido: !!retenido, derivado: escalated, detencionPendiente: !!toolCtx.pendingDetention, silencioPedido: !!toolCtx.silencioPedido, herramientasUsadas: uso.herramientas.length });
  // 25/12: la guía le pide dejar la respuesta vacía ante un contestador. Si eso es lo que hay del otro lado, el
  // silencio es lo que corresponde (regla 24/10): no se reintenta ni se le pide a una persona que lo conteste.
  if (sinTexto === "reintentar" && calloPorDecision(uso.motivoVacio) && pareceContestador(toolCtx.ultimoEntrante)) anteContestador = true;
  else if (sinTexto === "reintentar") throw new Error(ERROR_RESPUESTA_VACIA);
  if (sinTexto === "pedir_persona") {
    console.warn(`[agente] Turno sin respuesta en ${conversationId}: pasa a una persona.`);
    await atencionDelAgente(toolCtx, "consulta_fuera_alcance", "El bot registró acciones pero no generó una respuesta para la persona.");
    escalated = true;
  }
  } catch (falla: any) {
    // 25/12: el motivo del proveedor queda en el registro del turno (solo códigos, sin texto de la persona).
    const err: any = esRespuestaVacia(falla) ? errorRespuestaVacia(uso.motivoVacio) : falla;
    // Falla del modelo: se registra y se deja para atención humana.
    // Revisión 15/11: la marca «falla_modelo» separa la falla de la IA (se puede reintentar)
    // de la falla de un envío (podría haber salido: no se reintenta).
    // 20/12: si ya corrieron herramientas (pudieron crear citas o avisar al equipo), repetir el turno
    // duplicaría esos efectos: sin la marca el rescate no lo reintenta y el chat pasa a una persona.
    const huboEfectos = uso.herramientas.length > 0;
    const detalle = `${huboEfectos ? "falla_con_herramientas" : MARCA_FALLA_MODELO} ${String(err?.message ?? err)}`.slice(0, 400);
    await registrar("error", { error: detalle });
    // 10/12: sin crédito de Gemini no hay reintento que sirva (el rescate se frena 15 min): se recuerda
    // el 402 y el chat pasa a una persona en este mismo turno.
    const sinCredito = await marcarSinCreditoIA(err).catch(() => false);
    // 25/12: pidió la baja (o hay que dejar de escribirle) y falló la vuelta en la que el bot redactaba la disculpa. Lo que
    // vale es registrarlo: no sale nada y no es una consulta para que la conteste una persona.
    const detenida = !!toolCtx.pendingDetention;
    await registrarDetencionPendiente();
    // 25/12: si mientras tanto otro turno ya le contestó, o llegó un mensaje nuevo (que tiene su propio turno), no hay nada que hacer.
    const loAtiendeOtro = !huboEfectos && ["otra_respuesta", "otro_entrante"].includes(await estadoAntesDeResponder(supabase, conversationId, inicioTurno, ultimoEntranteVisto));
    // 25/12: pidió la baja o dijo que no le interesa. No necesita a una persona ni un «te contacta un asesor»: la baja se
    // registra ya mismo y sin mandar nada, pase lo que pase con el turno; al «no, gracias» le sale la despedida de siempre
    // cuando ya no hay reintento. Un «ya lo resolví» o un «número equivocado» pasan a una persona, sin aviso.
    const cierreClaro = cierreDeLaPersona?.detencion || (cierreDeLaPersona?.descarte.clave === "no_interesa" && !huboEfectos && (sinCredito || desdeRescate)) ? cierreDeLaPersona : null;
    if (cierreClaro?.detencion && !detenida) {
      toolCtx.pendingDetention = detencionPorBaja(cierreClaro);
      await registrarDetencionPendiente();
    } else if (cierreClaro && !cierreClaro.detencion && !detenida && !loAtiendeOtro && !sinAviso) {
      const { texto } = respuestaAnteCierre(cierreClaro, "");
      if (texto) await sendOutboundMessage({ conversationId, senderType: "agente_ia", body: texto, origin: "respuesta_entrante" }).catch((e) => console.warn("[agente] No salió la despedida tras la falla:", (e as Error)?.message ?? e));
    }
    // 15/11: si el mismo mensaje ya tuvo un turno con error (el rescate lo
    // reintentó), el chat pasa a una persona: no queda nadie sin respuesta.
    const derivado = !detenida && !loAtiendeOtro && !cierreClaro && await derivarSiFallaDeNuevo({ ctx: toolCtx, conversationId, contactId: contact.id, opportunityId, desde: ultimoEntranteVisto, yaMismo: sinCredito || huboEfectos || desdeRescate, nota: sinCredito ? undefined : huboEfectos ? "El bot falló después de ejecutar acciones (cita o aviso): no se repite el turno para no duplicarlas. Revisá el chat y contestá vos." : desdeRescate ? NOTA_RESCATE_FALLIDO : undefined });
    if (derivado) {
      // 12/12 (análisis VITA-02): la persona no queda en silencio. Recibe el acuse del rubro
      // («te contacta un asesor»), como ya pasaba con el tope de gasto, y el Cerebro se entera.
      // 25/12: sale con el permiso que se pidió antes de pausar el chat (sin él la base lo frenaba siempre). No va a un
      // contestador, a quien pudo haber dicho que no ni cuando hay alguien del equipo mirando el chat.
      const aviso = !sinAviso && !!toolCtx.finalAckToken && !sinAvisarle()
        && await sendOutboundMessage({ conversationId, senderType: "agente_ia", body: cierreDeReserva(area, contact.full_name), origin: "respuesta_entrante", finalAckToken: toolCtx.finalAckToken }).then(
          () => true,
          (e) => (console.warn("[agente] No salió el acuse tras la falla:", (e as Error)?.message ?? e), false)
        );
      const quePaso = aviso ? "mandó el aviso y pasó el chat a una persona" : "pasó el chat a una persona, sin avisarle a quien escribió";
      anotarAlTerminar({ pieza: "panel", rol: "bot de WhatsApp", rubro: perfilDeArea(area), queHizo: sinCredito ? `Un bot no pudo responder porque Gemini se quedó sin crédito: ${quePaso}.` : `Un bot no pudo responder un mensaje: ${quePaso}.`, pendiente: "Contestar ese chat desde «Esperan tu respuesta».", referencia: `conversación ${conversationId}` });
    } else if (desdeRescate && !detenida && !loAtiendeOtro && !cierreClaro && err && typeof err === "object") {
      // 25/12: ni contestó ni quedó marcado para una persona: el rescate no puede dar este mensaje por visto.
      err.sinDerivar = true;
    }
    throw err;
  }
  // 10/12: si había aviso de Gemini sin crédito, una respuesta buena lo apaga (escribe solo esa vez).
  void marcarCreditoIAOk().catch(() => {});
  if (anteContestador) {
    await registrar("bloqueado", { error: TEXTO_SILENCIO_ANTE_CONTESTADOR });
    return;
  }

  // 24/10: si mientras tanto llegó otro mensaje de la persona (lo responde ese
  // turno, con todo el contexto) o ya salió otra respuesta del bot, esta no sale.
  // 19/12 (tanda T3): si no se pudo leer el chat, tampoco sale (antes una falla de la base se leía como «sale»).
  if (finalText && !escalated) {
    const estado = await estadoAntesDeResponder(supabase, conversationId, inicioTurno, ultimoEntranteVisto);
    if (estado !== "sale") {
      const detenida = !!toolCtx.pendingDetention;
      await registrarDetencionPendiente();
      if (estado === "sin_lectura" && !detenida) return quedoSinSalir(MOTIVO_NO_SALE.sin_lectura);
      await registrar("bloqueado", { error: MOTIVO_NO_SALE[estado] });
      return;
    }
  }

  try {
    if (finalText) {
      try {
        const enviado = await sendOutboundMessage({
          conversationId,
          senderType: "agente_ia",
          body: finalText,
          origin: "respuesta_entrante",
          // Solo el acuse que sigue a una derivación de esta misma respuesta.
          finalAckToken: escalated ? toolCtx.finalAckToken : null,
        });
        // 24/10: después de un «ahora no» no se recontacta (la persona sigue disponible para seguimientos y campañas).
        if (esPostergaFirme(ultimaRespuesta) && (enviado as any)?.messageId) {
          // 4/12: se suma al metadata; reemplazarlo borraba las marcas de Wasender y apagaba el bot del chat.
          await sumarMetadataMensaje(supabase, (enviado as any).messageId, { recontacto_estado: "descartado", recontacto_motivo: "pidió «ahora no»" });
        }
      } catch (err) {
        if (err instanceof AutomaticSendBlockedError) {
          console.warn(`[agente] Respuesta no enviada en ${conversationId}: ${err.message}`);
          // 25/12: la base o la línea no respondieron. No salió nada y no fue una decisión: antes quedaba sin contestar.
          if ((bloqueoReintentable(err) || err.reason === "wasender_no_disponible") && !toolCtx.pendingDetention) return await quedoSinSalir(err.message);
          // Al revalidar antes de enviar ya no correspondía (pausa general o
          // chat tomado por una persona): la respuesta no sale.
          await registrar("bloqueado", { error: err.message });
          return;
        }
        await registrar("error", { error: String((err as any)?.message ?? err) });
        throw err;
      }
      await registrar("enviado");
      return "enviado";
    } else {
      await registrar(retenido ? "retenido" : "sin_texto", { motivos: retenido ?? [] });
    }
  } finally {
    await registrarDetencionPendiente();
  }
}

interface ToolContext {
  area: Area;
  contact: any;
  conversationId: string;
  /** 15/11: en esta respuesta se captó; el texto tiene que ser el cierre */
  cierre: boolean;
  /** permiso de un solo uso para el acuse final tras derivar a una persona */
  finalAckToken: string | null;
  opportunityId: string | null;
  /** detención a registrar después de la disculpa */
  pendingDetention: { motivo: DetentionMotive; menor: boolean; nota: string; motivoAtencion: string } | null;
  /** 5/12: una herramienta pidió no responder nada («ninguna»): el silencio es intencional y no pausa el chat. */
  silencioPedido?: boolean;
  /** 24/10: respondió «ahora no» a la plantilla: no se detiene ni se califica */
  postergo?: boolean;
  /** 15/11: texto del último mensaje de la persona (segunda llave antes de captar) */
  ultimoEntrante?: string | null;
  /** 22/11: historial de la conversación con id de cada mensaje, para guardar el mensaje real de la persona como evidencia. */
  historialEvidencia?: MensajeParaEvidencia[];
}

/**
 * Orden 18 (10/12): marca la consulta como penal en el contacto (datos de calificación + nota), sin cambiar el
 * área. Solo en Civil, la única línea de Meta de Jurídico. Devuelve si quedó marcada.
 */
async function marcarPenalEnContacto(ctx: ToolContext, extra: DatosMarcaPenal): Promise<boolean> {
  if (ctx.area !== "civil") return false;
  const supabase = createAdminClient();
  const qd = datosConMarcaPenal(ctx.contact.qualification_data ?? {}, extra);
  const notes = notasConMarcaPenal(ctx.contact.notes ?? null, qd.urgencia_penal === true);
  const { error } = await supabase.from("contacts").update({ qualification_data: qd, notes } as any).eq("id", ctx.contact.id);
  if (error) {
    console.error("[agente] No se pudo marcar la consulta como penal:", error.message);
    return false;
  }
  ctx.contact.qualification_data = qd;
  ctx.contact.notes = notes;
  return true;
}

/**
 * Respaldo de la marca penal antes de captar, cerrar o escalar: si el modelo no usó marcar_consulta_penal pero los
 * datos o los mensajes de la persona son de un tema penal, la marca igual para que el dueño la derive bien.
 */
async function asegurarMarcaPenal(ctx: ToolContext): Promise<void> {
  if (ctx.area !== "civil" || estaMarcadaPenal(ctx.contact.qualification_data)) return;
  // Solo los últimos mensajes de la persona (no todo el historial) y señales fuertes: ver ramaDeConsulta.
  const entrantes = (ctx.historialEvidencia ?? [])
    .filter((m) => m.direction === "entrante")
    .map((m) => m.body ?? "")
    .slice(-ULTIMOS_ENTRANTES_PARA_MARCA);
  if (ramaDeConsulta({ datos: ctx.contact.qualification_data, entrantes }) !== "penal") return;
  try {
    await marcarPenalEnContacto(ctx, { urgente: entrantes.some((t) => urgenciaPenal(t)) });
  } catch (err) {
    console.error("[agente] No se pudo asegurar la marca penal:", err);
  }
}

const NOTA_AHORA_NO =
  "Es un «ahora no»: no se detiene ni se califica (regla del 24/10). Respondé solo un cierre corto y cálido: quedás a disposición por acá cuando quiera retomarlo.";

/** Atención humana o detención pedida por el agente (clasificación 12.2). */
async function atencionDelAgente(ctx: ToolContext, motivoAtencion: MotivoAtencion, detalle: string) {
  const t = clasificarAtencion(motivoAtencion);
  if (t.pausarChat) {
    await pauseWithFinalAck(ctx, t.principal ? "requiere_atencion_humana" : "cerrado_perdido");
  } else if (t.detener) {
    // 24/10: la detención no apaga al agente en el chat (por si la persona dice algo más relevante).
    await createAdminClient().from("conversations").update({ status: "cerrado_perdido" }).eq("id", ctx.conversationId);
  }
  const r = await solicitarAtencion({
    opportunityId: ctx.opportunityId,
    contactId: ctx.contact.id,
    conversationId: ctx.conversationId,
    motivo: t.motivo,
    actor: "ia",
    nota: detalle || null,
    chatYaPausado: true,
    diferirDetencion: true,
  });
  if (r.detencionPendiente) {
    ctx.pendingDetention = { motivo: r.detencionPendiente, menor: r.menor, nota: detalle || r.label, motivoAtencion: r.motivo };
  }
  return r;
}

/**
 * 25/12: aceptó y el bot se despide, pero la captación no quedó guardada. Sin esto no figuraba en Captados ni entre los
 * que esperan: el chat queda pidiendo una persona, con el motivo. No cambia lo que dice el bot.
 */
async function captacionSinRegistrar(ctx: ToolContext) {
  try {
    await solicitarAtencion({
      opportunityId: ctx.opportunityId,
      contactId: ctx.contact.id,
      conversationId: ctx.conversationId,
      motivo: "pide_persona",
      actor: "sistema",
      nota: "Aceptó el llamado, pero no se pudo registrar como captado. Marcalo como captado desde la ficha y coordiná el llamado.",
      chatYaPausado: !!ctx.finalAckToken,
    });
  } catch (err) {
    console.error(`[agente] Tampoco se pudo pedir una persona para el chat ${ctx.conversationId}:`, err);
  }
}

/** La baja que se lee en el mensaje, con los mismos datos que usa el descarte automático. */

const INSTRUCCION_RESPUESTA: Record<string, string> = {
  disculpa_breve: "Respondé solo una disculpa breve y cordial, sin insistir ni ofrecer nada más.",
  aviso_de_persona: "Avisale con calidez que una persona del equipo va a seguir la conversación. No prometas plazos.",
  explicar_procedencia: "Explicá con la verdad de dónde proviene el contacto, sin inventar datos.",
  reconocer_sin_inventar: "Reconocé su pedido, decile que una persona lo va a revisar y no inventes de dónde salió su contacto.",
  disculpa_datos: "Respondé solo esta disculpa, sin explicar ni inventar de dónde salió su contacto (no tenés ese dato): «Te pido disculpas por la molestia. Desde acá no tengo el detalle de cómo nos llegó tu contacto, pero ya registré tu pedido y no te vamos a volver a escribir. ¡Que tengas un buen día!»",
  ninguna: "No respondas nada más.",
};

export type EstadoAntesDeResponder = "sale" | "otra_respuesta" | "otro_entrante" | "sin_lectura";

const MOTIVO_NO_SALE: Record<Exclude<EstadoAntesDeResponder, "sale">, string> = {
  otra_respuesta: "Ya salió otra respuesta del bot en este chat: no se duplica.",
  otro_entrante: `${MARCA_OTRO_ENTRANTE}: lo responde el turno siguiente.`,
  sin_lectura: "No se pudo leer el chat antes de responder: la respuesta no sale.",
};

/**
 * 24/10: justo antes de enviar se mira el último mensaje del chat. Si mientras tanto llegó otro de la persona
 * (lo responde ese turno) o ya salió otra respuesta del bot, esta no sale. 19/12 (tanda T3): si la lectura
 * falla, da «sin_lectura» y tampoco sale. Solo se envía con «sale».
 */
export async function estadoAntesDeResponder(
  supabase: ReturnType<typeof createAdminClient>,
  conversationId: string,
  inicioTurno: string,
  ultimoEntranteVisto: string | null
): Promise<EstadoAntesDeResponder> {
  const { data: ultimos, error } = await supabase
    .from("messages")
    .select(COLUMNAS_DE_ESPERA)
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(MIRAR_ATRAS);
  if (error) {
    console.error(`[agente] No se pudo leer el chat ${conversationId} antes de responder:`, error.message);
    return "sin_lectura";
  }
  // 25/12: un sticker, una reacción o una foto no tienen turno propio. Si se los tomaba por «otro mensaje», esta
  // respuesta no salía y nadie contestaba lo que la persona había preguntado.
  const u = ultimoQueCuenta((ultimos ?? []) as MensajeDelChat[]);
  if (u && u.direction === "saliente" && u.sender_type === "agente_ia" && Date.parse(u.created_at) > Date.parse(inicioTurno)) return "otra_respuesta";
  if (u && u.direction === "entrante" && ultimoEntranteVisto && Date.parse(u.created_at) > Date.parse(ultimoEntranteVisto)) return "otro_entrante";
  return "sale";
}

/** Pausa la IA en la conversación y otorga el permiso para el acuse final de esta respuesta. */
async function pauseWithFinalAck(
  ctx: ToolContext,
  status: "requiere_atencion_humana" | "cerrado_perdido",
  intakeStep: string | null = null
) {
  const supabase = createAdminClient();
  // 14/11: si esta misma respuesta ya obtuvo el permiso (por ejemplo, «captar» y
  // después «finalizar_consulta»), pedirlo de nuevo lo borraba (el chat ya está
  // pausado) y la confirmación a la persona no salía. Se conserva el permiso y
  // solo se actualiza el estado.
  // 19/12 (tanda T3): las escrituras que apagan el bot lanzan si fallan; el turno queda con error y no sale nada.
  if (ctx.finalAckToken) {
    // El permiso ya se dio en este turno y el RPC dejó ai_enabled=false: el bot ya está apagado. Si falla solo el
    // cambio de estado, no se corta el turno (se perdería la captación y el aviso): se reintenta una vez y, si
    // sigue fallando, queda en el registro del servidor.
    const pausar = () =>
      supabase
        .from("conversations")
        .update({ ai_enabled: false, status, ...(intakeStep ? { intake_step: intakeStep } : {}) })
        .eq("id", ctx.conversationId);
    let r = await pausar();
    if (r.error) r = await pausar();
    if (r.error) console.error(`[agente] No se pudo actualizar el estado del chat ${ctx.conversationId} (el bot ya estaba apagado):`, r.error.message);
    return;
  }
  const { data, error } = await supabase.rpc("grant_ai_final_ack", {
    p_conversation: ctx.conversationId,
    p_status: status,
    p_intake_step: intakeStep,
    p_minutes: 5,
  });
  if (error) {
    // Sin permiso el acuse no sale, pero la conversación igual queda pausada.
    console.error("[agente] No se pudo otorgar el permiso del acuse final:", error.message);
    ctx.finalAckToken = null;
    exigir(
      await supabase
        .from("conversations")
        .update({ ai_enabled: false, status, ...(intakeStep ? { intake_step: intakeStep } : {}) })
        .eq("id", ctx.conversationId),
      "pausar el chat (sin permiso del acuse)"
    );
    return;
  }
  ctx.finalAckToken = typeof data === "string" ? data : null;
}

/** A6: rubro de la conversación del agente (null si el área no pertenece a ningún perfil). */
function rubroDelAgente(area: Area): RubroSlug | null {
  try {
    return rubroSlugDe({ area });
  } catch {
    return null;
  }
}

/** A6: prueba para un cierre que dispara otra herramienta: la cita que mandó el bot o, si no, la busca en el chat. */
function pruebaDelCierre(ctx: ToolContext, cita: unknown): PruebaDeCaptacion {
  const rubro = rubroDelAgente(ctx.area);
  if (!rubro) return { ok: false, motivo: "sin_cita" };
  const historial = ctx.historialEvidencia ?? [];
  if (typeof cita === "string" && cita.trim()) {
    const r = validarPruebaDeCaptacion(rubro, historial, cita);
    if (r.ok) return r;
  }
  return buscarPruebaEnHistorial(rubro, historial);
}

/** A6: interés sin llamada (o presupuesto en Marketing) queda como «Interesado». Nunca frena al bot. */
async function interesSinLlamada(opportunityId: string, motivo: "pidio_presupuesto" | "sin_prueba_de_llamada", nota?: string, ultimoEntrante?: string | null) {
  try {
    await marcarInteresado({ opportunityId, motivo, actor: "ia", nota: nota ?? null, ultimoEntrante });
  } catch (err) {
    console.error("[agente] No se pudo marcar Interesado:", err);
  }
}

async function executeTool(
  name: string,
  input: Record<string, any>,
  ctx: ToolContext
): Promise<{ output: unknown; escalated?: boolean }> {
  const supabase = createAdminClient();

  switch (name) {
    case "guardar_datos_calificacion": {
      const merged = { ...(ctx.contact.qualification_data ?? {}), ...input.datos };
      await supabase.from("contacts").update({ qualification_data: merged }).eq("id", ctx.contact.id);
      ctx.contact.qualification_data = merged;
      return { output: { ok: true } };
    }

    case "evaluar_calificacion": {
      if (ctx.postergo) return { output: { ok: false, nota: NOTA_AHORA_NO } };
      // 26/12: se suma a las notas; antes las pisaba y se perdían la consulta de la web y lo que anotó el equipo. Se leen de
      // nuevo porque pudieron cambiar durante el turno. Si no se pudieron leer, no se tocan.
      const { data: actual, error: sinNotas } = await supabase.from("contacts").select("notes").eq("id", ctx.contact.id).maybeSingle();
      const notes = sinNotas || !actual ? null : conEvaluacion(actual.notes, input.justificacion);
      await supabase
        .from("contacts")
        .update({
          meets_criteria: input.cumple_criterios,
          status: input.cumple_criterios ? "calificado" : "no_califica",
          ...(notes ? { notes } : {}),
        })
        .eq("id", ctx.contact.id);
      if (notes) ctx.contact.notes = notes;
      return { output: { ok: true } };
    }

    case "consultar_disponibilidad": {
      const slots = await getAvailableSlots(ctx.area, { limit: 8 });
      return {
        output: {
          slots: slots.map((s) => ({
            starts_at: s.starts_at,
            ends_at: s.ends_at,
            // 24/10: en hora de Buenos Aires y 24 h (el servidor corre en UTC).
            etiqueta: new Date(s.starts_at).toLocaleString("es-AR", {
              timeZone: "America/Argentina/Buenos_Aires",
              hourCycle: "h23",
              weekday: "long",
              day: "2-digit",
              month: "2-digit",
              hour: "2-digit",
              minute: "2-digit",
            }),
          })),
        },
      };
    }

    case "agendar_cita": {
      // 15/11: solo un horario libre y futuro de los que da la agenda (no uno inventado).
      const libre = horarioOfrecido(input.starts_at, await getAvailableSlots(ctx.area, { limit: 400 }));
      if (!libre) {
        return {
          output: {
            ok: false,
            error: "Ese horario no está libre o ya pasó. Usá consultar_disponibilidad y ofrecé dos de los horarios que devuelve.",
          },
        };
      }
      const appointment = await createAppointment({
        contactId: ctx.contact.id,
        conversationId: ctx.conversationId,
        area: ctx.area,
        startsAt: libre.starts_at,
        endsAt: libre.ends_at,
      });
      // Revisión 15/11: si otro chat tomó el mismo horario al mismo tiempo, la cita más nueva se cancela
      // (queda con motivo, no se borra) y se ofrece otro horario.
      const { data: choques } = await (supabase.from("appointments") as any)
        .select("id, created_at, kind, status")
        .eq("area", ctx.area)
        .neq("status", "cancelada")
        .lt("starts_at", libre.ends_at)
        .gt("ends_at", libre.starts_at)
        .neq("id", appointment.id);
      const otraPrimero = ((choques ?? []) as any[]).some((c) => ocupaTurno(c.kind) && Date.parse(c.created_at) <= Date.parse((appointment as any).created_at ?? new Date().toISOString()));
      if (otraPrimero) {
        // 19/12 (tanda T3): si no se pudo cancelar la cita duplicada, se lanza: no se le dice al bot que el
        // horario se ocupó con la cita todavía activa.
        exigir(await (supabase.from("appointments") as any).update({ status: "cancelada" }).eq("id", appointment.id), "cancelar la cita duplicada");
        return { output: { ok: false, error: "Ese horario se acaba de ocupar. Usá consultar_disponibilidad y ofrecé otros dos." } };
      }

      await supabase
        .from("conversations")
        .update({ status: "agendado" })
        .eq("id", ctx.conversationId);

      try {
        await notifyAdminOfClosedAppointment(appointment.id);
      } catch (err) {
        console.error("No se pudo notificar al administrador:", err);
      }

      return { output: { ok: true, appointment_id: appointment.id, instruccion: "Confirmale con calidez el día y la hora que quedaron agendados y agradecé. No hagas otra pregunta sobre el horario." } };
    }

    case "escalar_a_humano": {
      await asegurarMarcaPenal(ctx);
      const categoria = clasificarAtencion(input.categoria ?? "pide_persona");
      if (categoria.detener || !categoria.pausarChat) {
        // Detenciones y consultas de procedencia tienen su propio tratamiento.
        const r = await atencionDelAgente(ctx, categoria.motivo, String(input.motivo ?? ""));
        if (r.respuesta === "ninguna") ctx.silencioPedido = true;
        return { output: { ok: true, instruccion: INSTRUCCION_RESPUESTA[r.respuesta] }, escalated: r.pausarChat };
      }
      await atencionDelAgente(ctx, categoria.motivo, String(input.motivo ?? ""));
      await supabase
        .from("contacts")
        .update({
          notes: ctx.contact.notes
            ? `${ctx.contact.notes}\n\n[Escalado] ${input.motivo}`
            : `[Escalado] ${input.motivo}`,
        })
        .eq("id", ctx.contact.id);

      // Solo Marketing: aviso inmediato por WhatsApp al equipo humano.
      if (ctx.area === "marketing") {
        try {
          await notifyMarketingHandoff(ctx.contact.id, String(input.motivo ?? ""));
        } catch (err) {
          console.error("No se pudo avisar al equipo del lead de Marketing:", err);
        }
        // Bitácora: si la lectura falla, el escalado igual se confirma (el chat ya está pausado y el equipo avisado).
        const lead = await getLeadByContact(ctx.contact.id).catch((err) => {
          console.error("[agente] escalado sin leer el lead:", err);
          return null;
        });
        await logMarketingEvent({
          leadId: lead?.id ?? null,
          contactId: ctx.contact.id,
          type: "escalado_a_humano",
          detail: { motivo: String(input.motivo ?? "") },
        });
      }

      return { output: { ok: true }, escalated: true };
    }

    case "finalizar_consulta": {
      // Solo para la campaña de accidentes laborales (área Civil). Reproduce
      // los mismos estados finales que tenía el cuestionario fijo anterior
      // (intake-flow.ts), para que /derivar, Casos cerrados y los avisos al
      // administrador sigan funcionando igual.
      if (ctx.area !== "civil") {
        return { output: { error: "Esta herramienta solo está disponible en el área Civil." } };
      }

      const resultado = String(input.resultado ?? "");

      if (resultado === "completado") {
        const disponibilidad = String(input.disponibilidad_para_reunion ?? "").trim();
        if (!disponibilidad) {
          return {
            output: {
              error:
                "Falta disponibilidad_para_reunion: preguntale cuándo le queda cómodo que la contacten y volvé a llamar esta herramienta.",
            },
          };
        }

        const merged = {
          ...(ctx.contact.qualification_data ?? {}),
          disponibilidad_para_reunion: disponibilidad,
        };
        await supabase.from("contacts").update({ qualification_data: merged }).eq("id", ctx.contact.id);
        ctx.contact.qualification_data = merged;

        // A6 (06/12): sin prueba de que pidió o aceptó que la llame un abogado, el caso no se cierra:
        // el bot sigue proponiendo la llamada.
        const prueba = pruebaDelCierre(ctx, input.cita_textual);
        if (!prueba.ok) {
          const rubroCierre = rubroDelAgente(ctx.area);
          const nota = rubroCierre ? notaSinPrueba(rubroCierre, prueba.motivo) : "No se registró la captación: seguí la conversación y proponé la llamada.";
          return { output: { ok: false, captado: false, motivo: prueba.motivo, error: nota } };
        }

        await asegurarMarcaPenal(ctx);
        await pauseWithFinalAck(ctx, "requiere_atencion_humana", "completado");
        await supabase.from("contacts").update({ status: "cerrado_ganado" }).eq("id", ctx.contact.id);
        if (ctx.opportunityId) {
          try {
            await registrarCaptacion({
              opportunityId: ctx.opportunityId,
              actor: "ia",
              aceptacion: true,
              evidencia: textoDeEvidencia(prueba.messageId, prueba.mensaje, `Pidió o aceptó la llamada. Disponibilidad: ${disponibilidad}`),
              evidenciaMensajeId: prueba.messageId,
              datos: merged,
              prueba: { cita: prueba.cita, basis: "cita_textual" },
            });
          } catch (err) {
            console.error("[agente] No se pudo registrar la captación:", err);
            await captacionSinRegistrar(ctx);
          }
        }

        try {
          await notifyAdminOfQualifiedIntake(ctx.contact.id);
        } catch (err) {
          console.error("No se pudo notificar al administrador del caso calificado:", err);
        }

        ctx.cierre = true;
        return { output: { ok: true, instruccion: instruccionCierre(ctx.area) }, escalated: true };
      }

      if (resultado === "caso_resuelto" || resultado === "no_interesado") {
        // 24/10: se cierra sin apagar al agente en el chat (por si la persona dice algo más relevante).
        await supabase.from("conversations").update({ status: "cerrado_perdido", intake_step: "resuelto" }).eq("id", ctx.conversationId);
        await supabase.from("contacts").update({ status: "no_califica" }).eq("id", ctx.contact.id);
        // Disculpa breve y detención con motivo (archivo secundario).
        const r = await solicitarAtencion({
          opportunityId: ctx.opportunityId,
          contactId: ctx.contact.id,
          conversationId: ctx.conversationId,
          motivo: resultado === "caso_resuelto" ? "caso_resuelto" : "desinteres",
          actor: "ia",
          chatYaPausado: true,
          diferirDetencion: true,
        });
        if (r.detencionPendiente) {
          ctx.pendingDetention = { motivo: r.detencionPendiente, menor: false, nota: r.label, motivoAtencion: r.motivo };
        }
        return { output: { ok: true, instruccion: INSTRUCCION_RESPUESTA.disculpa_breve }, escalated: true };
      }

      return { output: { error: `resultado inválido: ${resultado}` } };
    }

    case "registrar_resultado_marketing": {
      if (ctx.area !== "marketing") {
        return { output: { error: "Esta herramienta solo está disponible en Marketing." } };
      }
      const resultado = String(input.resultado ?? "") as MarketingOutcome;
      if (!["aprobado", "en_duda", "no_interesado"].includes(resultado)) {
        return { output: { error: `resultado inválido: ${resultado}` } };
      }
      const motivo = String(input.motivo ?? "").trim() || "(sin detalle)";

      await setMarketingOutcome({
        contactId: ctx.contact.id,
        conversationId: ctx.conversationId,
        resultado,
        motivo,
      });

      if (resultado === "aprobado" && ctx.opportunityId) {
        // A6 (06/12): aprobar la propuesta capta solo si en el chat pidió o aceptó una llamada o
        // reunión con el equipo; si no, queda como Interesado (lo sigue una persona igual).
        try {
          const prueba = buscarPruebaEnHistorial("marketing", ctx.historialEvidencia ?? []);
          if (prueba.ok) {
            await registrarCaptacion({
              opportunityId: ctx.opportunityId,
              actor: "ia",
              aceptacion: true,
              evidencia: textoDeEvidencia(prueba.messageId, prueba.mensaje, motivo),
              evidenciaMensajeId: prueba.messageId,
              prueba: { cita: prueba.cita, basis: "cita_textual" },
            });
          } else {
            await interesSinLlamada(ctx.opportunityId, "sin_prueba_de_llamada", undefined, ctx.ultimoEntrante);
          }
        } catch (err) {
          console.error("[agente] No se pudo registrar la captación de Marketing:", err);
          await captacionSinRegistrar(ctx);
        }
      }
      if (resultado === "aprobado") {
        try {
          await notifyMarketingHandoff(ctx.contact.id, motivo, "cierre");
        } catch (err) {
          console.error("No se pudo avisar al equipo del cierre de Marketing:", err);
        }
        ctx.cierre = true;
        return {
          output: {
            ok: true,
            instruccion:
              "Avisale al prospecto, con calidez, que queda aprobado y que lo derivás al equipo técnico para empezar a trabajar en el proyecto. Agradecé y despedite breve, sin preguntas: es tu última respuesta.",
          },
          escalated: true,
        };
      }
      if (resultado === "no_interesado") {
        if (ctx.opportunityId) {
          const r = await solicitarAtencion({
            opportunityId: ctx.opportunityId,
            contactId: ctx.contact.id,
            conversationId: ctx.conversationId,
            motivo: "desinteres",
            actor: "ia",
            nota: motivo,
            chatYaPausado: true,
            diferirDetencion: true,
          });
          if (r.detencionPendiente) {
            ctx.pendingDetention = { motivo: r.detencionPendiente, menor: false, nota: motivo, motivoAtencion: r.motivo };
          }
        }
        return {
          output: { ok: true, instruccion: "Agradecé y despedite con respeto, sin insistir." },
          escalated: true,
        };
      }
      return {
        output: {
          ok: true,
          instruccion:
            "Decile con naturalidad que quedás atento por acá para cuando quiera retomarlo. No prometas escribirle en unos días ni presiones.",
        },
      };
    }

    case "pedir_presupuesto": {
      if (ctx.area !== "marketing") return { output: { error: "Esta herramienta solo está disponible en Marketing." } };
      const detalle = String(input.detalle ?? "").trim();
      if (!detalle) return { output: { error: "Contame qué necesita la persona (detalle)." } };
      const r = await pedirPresupuesto({
        contactId: ctx.contact.id,
        opportunityId: ctx.opportunityId,
        conversationId: ctx.conversationId,
        detalle,
        servicios: Array.isArray(input.servicios) ? input.servicios.map(String) : [],
        presupuestoMencionado: typeof input.presupuesto_mencionado === "string" ? input.presupuesto_mencionado : null,
        urgencia: typeof input.urgencia === "string" ? input.urgencia : null,
      });
      if (r.nuevo) {
        // A6 (06/12, regla del dueño): pedir presupuesto es «Interesado», no captado (reemplaza la
        // decisión del 16/10). Captado solo si pide o acepta una llamada o reunión con el equipo.
        if (ctx.opportunityId) await interesSinLlamada(ctx.opportunityId, "pidio_presupuesto", `Pidió presupuesto: ${detalle}`, ctx.ultimoEntrante);
        try {
          await notifyMarketingHandoff(ctx.contact.id, `🧾 PIDIÓ PRESUPUESTO — prepararlo y cargarlo en «Pide presupuesto» en menos de 24 h. Lo que pidió: ${detalle}`, "atender");
        } catch (err) {
          console.error("[agente] No se pudo avisar el pedido de presupuesto:", err);
        }
      }
      return {
        output: {
          ok: true,
          instruccion:
            "Confirmale con calidez que el presupuesto va a estar listo en menos de 24 horas y que se lo mandás por acá. No des montos ni condiciones. Después proponé una llamada o reunión corta con el equipo de Kocos para repasarlo, con dos opciones simples (por ejemplo, hoy a la tarde o mañana a la mañana).",
        },
      };
    }

    case "presupuesto_aprobado": {
      if (ctx.area !== "marketing") return { output: { error: "Esta herramienta solo está disponible en Marketing." } };
      const evidencia = String(input.evidencia ?? "").trim() || "(sin detalle)";
      await aprobarPresupuesto({ contactId: ctx.contact.id, evidencia });
      try {
        await notifyMarketingHandoff(ctx.contact.id, `Presupuesto aprobado: ${evidencia}`, "cierre");
      } catch (err) {
        console.error("[agente] No se pudo avisar el cierre:", err);
      }
      ctx.cierre = true;
      return {
        output: { ok: true, instruccion: "Agradecé, confirmale que queda aprobado y que el equipo lo contacta para arrancar. Despedite breve, sin preguntas: es tu última respuesta." },
        escalated: true,
      };
    }

    case "registrar_venta": {
      if (ctx.area !== "marketing") return { output: { error: "Esta herramienta solo está disponible en Marketing." } };
      const lista = (v: unknown) => (Array.isArray(v) ? v.map(String).filter(Boolean).slice(0, 10) : undefined);
      await registrarVenta(ctx.contact.id, {
        etapa: input.etapa === "propuesta" ? "propuesta" : undefined,
        datos: {
          necesidad: typeof input.necesidad === "string" ? input.necesidad.slice(0, 500) : undefined,
          servicios_conversados: lista(input.servicios_conversados),
          precios_mencionados: lista(input.precios_mencionados),
          objeciones: lista(input.objeciones),
          plazo_deseado: typeof input.plazo_deseado === "string" ? input.plazo_deseado.slice(0, 200) : undefined,
        },
      });
      return { output: { ok: true } };
    }

    case "analizar_negocio": {
      if (ctx.area !== "marketing") {
        return { output: { error: "Esta herramienta solo está disponible en Marketing." } };
      }
      const sitioWeb = typeof input.sitio_web === "string" ? input.sitio_web.trim() : "";
      const nombreYZona = typeof input.nombre_y_zona === "string" ? input.nombre_y_zona.trim() : "";
      // 20/10: también sirve para los negocios de una base extraída que dijeron que sí:
      // ya tenemos su ficha (web o Google Maps), así que no hace falta pedir nada.
      const existente: any = await getLeadByContact(ctx.contact.id);
      const tieneDatos = !!existente && (!!existente.website || !!existente.place_id || (existente.maps_data && Object.keys(existente.maps_data).length > 0));
      if (!sitioWeb && !nombreYZona && !tieneDatos) {
        return { output: { error: "Necesito el sitio web o el nombre y la zona del negocio." } };
      }

      const lead = existente ?? (await ensureLead({
        contactId: ctx.contact.id,
        sourceKind: "directa",
        sourceDetail: sourceDetailFor(ctx.contact.source),
      })).lead;

      const analyzed: any = await analyzeLead(lead.id, {
        force: true,
        websiteOverride: sitioWeb || null,
        mapsQuery: nombreYZona || null,
        investigar: true,
      });
      if (!analyzed || analyzed.analysis_status === "omitido") {
        return {
          output: {
            error:
              "No pude obtener datos de ese negocio. Pedile al prospecto su sitio web o el nombre exacto y la zona, o seguí la charla con lo que él te cuente.",
          },
        };
      }

      const a = analyzed.analysis ?? {};
      return {
        output: {
          puntaje_oportunidad: analyzed.lead_score,
          prioridad: analyzed.priority,
          resumen: analyzed.summary,
          hallazgos: (a.hallazgos ?? []).slice(0, 8).map((h: any) => ({
            problema: h.problema,
            impacto: h.impacto,
            mejora: h.mejora,
          })),
          servicios_sugeridos: a.servicios_sugeridos ?? [],
          nota: "Presentá solo estos hallazgos, con transparencia sobre de dónde salen. No inventes otros.",
        },
      };
    }

    case "captar": {
      if (!ctx.opportunityId) return { output: { error: "No hay oportunidad para registrar." } };
      if (input.solo_precio === true) {
        // Solo preguntó el precio: va a una persona y no capta. El chat se
        // pausa con el permiso del acuse antes de clasificar.
        await atencionDelAgente(ctx, "precio_fuera_alcance", String(input.evidencia ?? "Consultó solo el precio"));
        return { output: { ok: true, captado: false, instruccion: INSTRUCCION_RESPUESTA.aviso_de_persona }, escalated: true };
      }
      // A6 (06/12): la prueba es la cita textual del mensaje de la persona donde pide o acepta la llamada
      // o el contacto de una persona del rubro, validada contra el chat real. Sin prueba válida no se
      // capta y el bot sigue proponiendo la llamada (en Marketing, además, queda como Interesado).
      const rubro = rubroDelAgente(ctx.area);
      if (!rubro) return { output: { ok: false, captado: false, nota: "No se reconoce el perfil de esta conversación: no se capta." } };
      const prueba = validarPruebaDeCaptacion(rubro, ctx.historialEvidencia ?? [], String(input.cita_textual ?? input.evidencia ?? ""));
      if (!prueba.ok) {
        // «Interesado» es solo de Marketing (27/11); los demás rubros siguen buscando la llamada sin cambiar de estado.
        if (rubro === "marketing" && (prueba.motivo === "solo_presupuesto" || prueba.motivo === "no_pide_llamada")) {
          await interesSinLlamada(ctx.opportunityId, prueba.motivo === "solo_presupuesto" ? "pidio_presupuesto" : "sin_prueba_de_llamada", undefined, ctx.ultimoEntrante);
        }
        return { output: { ok: false, captado: false, motivo: prueba.motivo, nota: notaSinPrueba(rubro, prueba.motivo) } };
      }
      await asegurarMarcaPenal(ctx);
      const r = await registrarCaptacion({
        opportunityId: ctx.opportunityId,
        actor: "ia",
        aceptacion: input.aceptacion !== false,
        evidencia: textoDeEvidencia(prueba.messageId, prueba.mensaje, String(input.evidencia ?? "")),
        evidenciaMensajeId: prueba.messageId,
        prueba: { cita: prueba.cita, basis: "cita_textual" },
      });
      if (!r.captado) {
        return { output: { ok: false, captado: false, motivo: r.evaluacion.motivo, nota: "Sin aceptación con evidencia no hay captación. Seguí la conversación." } };
      }
      // Después de captar se detiene la gestión comercial: lo que siga lo atiende una persona.
      await pauseWithFinalAck(ctx, "requiere_atencion_humana");
      ctx.cierre = true;
      return {
        output: {
          ok: true,
          captado: true,
          advertencias: r.evaluacion.advertencias,
          instruccion: instruccionCierre(ctx.area),
        },
        escalated: true,
      };
    }

    case "detener_contacto": {
      if (ctx.postergo) return { output: { ok: false, nota: NOTA_AHORA_NO } };
      const motivoAtencion = String(input.motivo ?? "");
      const t = clasificarAtencion(motivoAtencion);
      if (!t.detener) return { output: { error: "Motivo de detención no válido." } };
      const r = await atencionDelAgente(ctx, t.motivo, String(input.detalle ?? ""));
      if (r.respuesta === "ninguna") ctx.silencioPedido = true;
        return { output: { ok: true, instruccion: INSTRUCCION_RESPUESTA[r.respuesta] }, escalated: true };
    }

    case "registrar_ubicacion": {
      if (!ctx.opportunityId) return { output: { error: "No hay oportunidad para registrar." } };
      const zona = await registrarZona({ opportunityId: ctx.opportunityId, zona: input.zona, actor: "ia" });
      return { output: { ok: true, zona } };
    }

    case "marcar_consulta_penal": {
      // Orden 18 (10/12): la línea de Civil atiende lo penal y lo marca para derivarlo al abogado penal.
      if (ctx.area !== "civil") return { output: { error: "Solo para la línea de Civil (que atiende también lo penal)." } };
      const extra: DatosMarcaPenal = {
        rol: typeof input.rol === "string" ? input.rol : null,
        tipo_de_causa: typeof input.tipo_de_causa === "string" ? input.tipo_de_causa : null,
        estado_de_la_causa: typeof input.estado_de_la_causa === "string" ? input.estado_de_la_causa : null,
        urgente: input.urgente === true || urgenciaPenal(ctx.ultimoEntrante),
      };
      const ok = await marcarPenalEnContacto(ctx, extra);
      if (!ok) return { output: { ok: false, error: "No se pudo guardar la marca penal. Seguí la conversación igual." } };
      return {
        output: {
          ok: true,
          rama: "penal",
          instruccion: extra.urgente
            ? "Es urgente: usá escalar_a_humano ahora para que un abogado penal la contacte. Sin cuestionario; a lo sumo preguntá dónde está la persona o la fecha y el organismo de la citación."
            : "Seguí la admisión penal de a una pregunta por vez y proponé que el abogado penal del estudio la llame. Sin promesas de resultado ni montos.",
        },
      };
    }

    case "elegir_ruta_juridica": {
      if (ctx.area !== "civil" && ctx.area !== "penal") return { output: { error: "Solo para Jurídico." } };
      if (!ctx.opportunityId) return { output: { error: "No hay oportunidad para registrar." } };
      const ruta = input.ruta === "directa" ? "directa" : "fases";
      await elegirRutaJuridica({ opportunityId: ctx.opportunityId, ruta, actor: "ia" });
      return { output: { ok: true, ruta } };
    }

    case "programar_fase2": {
      if (ctx.area !== "civil" && ctx.area !== "penal") return { output: { error: "Solo para Jurídico." } };
      const cita = await crearCitaIa({
        contactId: ctx.contact.id,
        conversationId: ctx.conversationId,
        area: ctx.area,
        opportunityId: ctx.opportunityId,
        elegido: typeof input.horario === "string" ? input.horario : null,
      });
      return { output: { ok: true, cita_id: cita.id, inicio: cita.starts_at, nota: "Agendar no capta: la captación llega cuando acepte el análisis y el contacto del profesional." } };
    }

    default:
      return { output: { error: `Herramienta desconocida: ${name}` } };
  }
}

const NOTA_RESCATE_FALLIDO = "El bot no pudo responder este mensaje. Contestá vos.";

/** 15/11: segunda falla del modelo para el mismo mensaje → atención humana. Con `ctx`, pide antes el permiso para el aviso final. */
async function derivarSiFallaDeNuevo(input: { ctx?: ToolContext; conversationId: string; contactId: string; opportunityId: string | null; desde: string | null; yaMismo?: boolean; nota?: string }): Promise<boolean> {
  if (!input.desde && !input.yaMismo) return false;
  try {
    const supabase = createAdminClient();
    if (!input.yaMismo) {
      const { count } = await (supabase.from("agent_turn_logs" as any) as any)
        .select("id", { count: "exact", head: true })
        .eq("conversation_id", input.conversationId)
        .eq("resultado", "error")
        .like("error", `${MARCA_FALLA_MODELO}%`)
        .gte("created_at", input.desde);
      if ((count ?? 0) < 2) return false;
    }
    await solicitarAtencion({
      opportunityId: input.opportunityId,
      contactId: input.contactId,
      conversationId: input.conversationId,
      chatYaPausado: !!input.ctx,
      motivo: "consulta_fuera_alcance",
      actor: "sistema",
      nota: input.nota ?? (input.yaMismo
        ? "El bot no pudo responder: Gemini se quedó sin crédito prepago. Contestá vos."
        : "El bot no pudo responder: la IA falló dos veces con el mismo mensaje"),
    });
    // 25/12: recién con la atención marcada se pausa el chat y, en la misma orden, se toma el permiso para el aviso final (con el
    // chat pausado la base no deja salir nada más). La condición va adentro: si dos turnos fallan juntos, o una persona ya
    // tomó el chat, uno solo se lo lleva y sale un solo aviso, o ninguno.
    if (input.ctx && !input.ctx.finalAckToken) {
      const permiso = randomUUID();
      const { data: pausado, error } = await supabase
        .from("conversations")
        .update({ ai_enabled: false, status: "requiere_atencion_humana", ai_ack_token: permiso, ai_ack_expires_at: new Date(Date.now() + 5 * 60_000).toISOString() } as any)
        .eq("id", input.conversationId)
        .eq("ai_enabled", true)
        .select("id")
        .maybeSingle();
      if (error) console.error(`[agente] No se pudo pausar el chat ${input.conversationId}:`, error.message);
      input.ctx.finalAckToken = pausado ? permiso : null;
    }
    return true;
  } catch (e) {
    console.error("[agente] No se pudo derivar tras la falla del modelo:", e);
    return false;
  }
}
