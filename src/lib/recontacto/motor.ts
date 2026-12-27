/**
 * Recontacto del bot dentro de la ventana de 24 h (24/10): lo corre el
 * latido (/api/campaigns/tick). Las reglas están en ./reglas (puras).
 *
 * Por cada conversación donde la persona escribió en las últimas 24 h y lo
 * último fue una respuesta del bot:
 *  1. Calcula si ya toca (2 h, adelanto antes de las 21, apertura siguiente).
 *  2. Descarta estados que no se recontactan (chat tomado, captado, derivado…).
 *  3. Reserva el turno en el mensaje del bot (una sola ejecución lo toma).
 *  4. El bot revisa la charla: si no hay interés real no escribe; si lo hay,
 *     redacta el mensaje con su guion, sus reglas y su rol.
 *  5. Sale con texto libre por la misma línea (origen «recuperación»: respeta
 *     la pausa general y el horario de 8 a 21, y se revalida antes de enviar).
 */
import { sumarMetadataMensaje } from "@/lib/mensajes-metadata";
import { GoogleGenAI, type Content } from "@google/genai";
import { createAdminClient } from "@/lib/supabase/admin";
import { AutomaticSendBlockedError, BLOQUEO_SIN_VERIFICAR, bloqueoReintentable, MensajeEnviadoSinRegistroError, sendOutboundMessage } from "@/lib/messaging";
import { getAutomationPause } from "@/lib/automation-pause";
import { contactBlockReason, detencionSinVerificar } from "@/lib/detention";
import { frenaPorTopeVerificado } from "@/lib/contacto/tope";
import { loadContactCalendar } from "@/lib/contacto/calendario";
import { agentReadiness, getProfile, profileIdForArea } from "@/lib/profiles";
import { identificadorModelo } from "@/lib/agentes/modelo";
import { conTiempoYReintento, esFallaTransitoria, TiempoAgotadoError } from "@/lib/ai-agent/reintento";
import { registrarTurno } from "@/lib/experimento/servicio";
import { chequearTopeGemini } from "@/lib/presupuesto/servidor";
import { MARCA_TOPE_GASTO } from "@/lib/presupuesto/reglas";
import { validarTextoSalida } from "@/lib/agentes/contrato";
import { instruccionesDeRol } from "@/lib/agentes/roles";
import { modoDelContacto } from "@/lib/agentes/entrante";
import { historialConPlantillas } from "@/lib/agentes/historial-servidor";
import { esPostergaFirme } from "@/lib/agentes/plantillas-en-historial";
import { GUIA_CAPTACION_Y_CIERRE } from "@/lib/agentes/guia-cierre";
import { perfilDeArea } from "@/lib/navegacion";
import { buildSystemPrompt, criterioDelRubro } from "@/lib/ai-agent/prompt";
import type { Area } from "@/lib/supabase/database.types";
import { salidaDeConversacion } from "@/lib/wasender/proveedor";
import { entroPorOtroNumero, lineaDeEnvio } from "@/lib/linea-de-envio";
import { RESERVA_TELEFONO_SEGUNDOS, reservarEnvio, textoConflicto } from "@/lib/campanas/reserva-telefono";
import { classifySendFailure } from "@/lib/envios/errores";
import { CODIGO_FRENO_SPAM } from "@/lib/envios/freno-spam";
import { frenarAlEnviar, motivoFrenoAutomatico } from "@/lib/whatsapp/freno-spam-servidor";
import { clasificarFallaWasender } from "@/lib/wasender/campanas";
import { WhatsAppSendError } from "@/lib/whatsapp/client";
import { anotar, DETALLE_SIN_LEER, esFallaDeBase, exigir, FallaDeBase } from "@/lib/base/resultado";
import {
  CLAVE_RECONTACTO,
  destinoTrasFallaDelModelo,
  excluidoDelRecontacto,
  instruccionRecontacto,
  leerDecision,
  MINIMO_ENTRE_MENSAJES_MS,
  planRecontacto,
  recontactoEncendido,
  TIEMPO_ENVIO_RECONTACTO_MS,
  TIEMPO_MODELO_RECONTACTO_MS,
  type PasoRecontacto,
} from "./reglas";

let _cliente: GoogleGenAI | null = null;
function gemini() {
  if (!_cliente) _cliente = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  return _cliente;
}

export interface ResultadoRecontacto {
  revisadas: number;
  enviados: number;
  esperando: number;
  descartados: number;
  errores: number;
  detalle: { conversacion: string; perfil: string; accion: string; paso?: PasoRecontacto; programado?: string; motivo?: string }[];
  estado?: string;
}

const PERFILES = ["juridico", "coberturas_medicas", "agencia_0km", "marketing"] as const;

/**
 * Configuración por perfil: encendido (salvo que se apague a mano) y desde
 * cuándo. Solo se recontactan conversaciones cortadas después de encenderlo:
 * la primera vez que se lee se guarda la hora de publicación.
 */
export async function leerConfigRecontactoCompleta(): Promise<{ encendido: Record<string, boolean>; desde: Record<string, string> }> {
  const s = createAdminClient();
  // 19/12 (plan de errores, T4): falla cerrada. Si no se puede leer, lanza y NO escribe los valores por
  // defecto (que pisarían la configuración guardada y encenderían el recontacto en los cuatro perfiles).
  const data = exigir(await s.from("system_settings").select("value").eq("key", CLAVE_RECONTACTO).maybeSingle(), "leer la configuración del recontacto");
  let v = (data as any)?.value ?? null;
  if (!v) {
    const ahora = new Date().toISOString();
    v = { ...Object.fromEntries(PERFILES.map((p) => [p, true])), desde: Object.fromEntries(PERFILES.map((p) => [p, ahora])) };
    exigir(await s.from("system_settings").upsert({ key: CLAVE_RECONTACTO, value: v }, { onConflict: "key" }), "crear la configuración por defecto del recontacto");
  }
  const desdeGuardado = (v.desde ?? {}) as Record<string, string>;
  return {
    encendido: Object.fromEntries(PERFILES.map((p) => [p, recontactoEncendido(v, p)])),
    desde: Object.fromEntries(PERFILES.map((p) => [p, desdeGuardado[p] ?? new Date().toISOString()])),
  };
}

export async function leerConfigRecontacto(): Promise<Record<string, boolean>> {
  return (await leerConfigRecontactoCompleta()).encendido;
}

export async function guardarConfigRecontacto(perfil: string, encendido: boolean): Promise<Record<string, boolean>> {
  const actual = await leerConfigRecontactoCompleta();
  const nuevo = { ...actual.encendido, [perfil]: encendido };
  const desde = { ...actual.desde, ...(encendido && !actual.encendido[perfil] ? { [perfil]: new Date().toISOString() } : {}) };
  const s = createAdminClient();
  const { error } = await s.from("system_settings").upsert({ key: CLAVE_RECONTACTO, value: { ...nuevo, desde, at: new Date().toISOString() } as any }, { onConflict: "key" });
  if (error) throw new Error("No se pudo guardar la configuración del recontacto.");
  await anotar(
    (s.from("ops_change_log") as any).insert({ actor: "panel", action: "recontacto_ia", target: `perfil:${perfil}`, before: { encendido: actual.encendido[perfil] }, after: { encendido } }),
    `bitácora recontacto_ia perfil ${perfil}`
  );
  return nuevo;
}

function historial(filas: { direction: string; body: string | null }[]): Content[] {
  const h: Content[] = [];
  for (const f of filas) {
    if (!f.body) continue;
    const role: "user" | "model" = f.direction === "entrante" ? "user" : "model";
    const ultimo = h[h.length - 1];
    const parte = ultimo?.parts?.length === 1 ? ultimo.parts[0] : undefined;
    if (ultimo && ultimo.role === role && parte && typeof parte.text === "string") parte.text += `\n${f.body}`;
    else h.push({ role, parts: [{ text: f.body }] });
  }
  return h;
}

/**
 * 19/12 (plan de errores, T4): lo que el recontacto necesita saber del contacto antes de reservar el turno.
 * Lanza `FallaDeBase` si no se pudo leer: sin el estado de captación, derivación y atención no se sabe si
 * hay que dejarlo tranquilo, así que no se escribe. El lazo lo cuenta como «esperando» y sigue.
 */
export async function contextoRecontacto(s: ReturnType<typeof createAdminClient>, contactId: string) {
  const opp = exigir(
    await s
      .from("opportunities")
      .select("capture_state, derivation_state, attention_state")
      .eq("contact_id", contactId)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    "leer la oportunidad del contacto"
  );
  return { opp };
}

/** Marca el mensaje del bot con el estado del recontacto (no se vuelve a evaluar). */
async function marcar(s: ReturnType<typeof createAdminClient>, msg: { id: string; metadata: any }, estado: string, motivo?: string) {
  await (s.from("messages") as any)
    .update({ metadata: { ...(msg.metadata ?? {}), recontacto_estado: estado, recontacto_motivo: motivo ?? null, recontacto_at: new Date().toISOString() } })
    .eq("id", msg.id);
}

/**
 * Revisa las conversaciones y manda los recontactos que tocan. Con
 * `enviar: false` solo informa qué haría (no llama al modelo ni envía).
 */
export async function procesarRecontactos(opts: { enviar?: boolean; presupuestoMs?: number; perfil?: string; ahora?: Date } = {}): Promise<ResultadoRecontacto> {
  const enviar = opts.enviar !== false;
  const inicio = Date.now();
  const presupuesto = opts.presupuestoMs ?? 15_000;
  const r: ResultadoRecontacto = { revisadas: 0, enviados: 0, esperando: 0, descartados: 0, errores: 0, detalle: [] };

  const pausa = await getAutomationPause();
  if (enviar && (pausa.outboundPaused || pausa.aiRepliesPaused)) return { ...r, estado: "pausa general activa" };
  const { encendido: config, desde: desdePerfil } = await leerConfigRecontactoCompleta();
  const ahora = opts.ahora ?? new Date();
  const { calendar, error: errCal } = await loadContactCalendar(ahora);
  if (errCal) return { ...r, estado: errCal };

  const s = createAdminClient();
  // 12/11: los chats que hablan por Wasender no tienen ventana de 24 h; si hay alguna
  // línea de Wasender, se mira hasta 72 h atrás (el fin de semana entero). Sin líneas, como siempre.
  const { count: lineasWasender } = await (s.from("wasender_lineas" as any) as any).select("id", { count: "exact", head: true }).is("archivada_at", null).eq("habilitada", true);
  const desde = new Date(ahora.getTime() - ((lineasWasender ?? 0) > 0 ? 72 : 24) * 3_600_000).toISOString();
  // 24/10: se parte de las respuestas del bot todavía sin evaluar (antes se
  // tomaban las 300 conversaciones más viejas del día, casi todas con solo la
  // plantilla de campaña, y las charlas recientes nunca se revisaban).
  const { data: pendientes, error: errPend } = await (s.from("messages") as any)
    .select("conversation_id, created_at")
    .eq("direction", "saliente")
    .eq("sender_type", "agente_ia")
    .in("origin", ["respuesta_entrante", "recuperacion"])
    .is("metadata->>recontacto_estado", null)
    .gte("created_at", desde)
    .lte("created_at", new Date(ahora.getTime() - MINIMO_ENTRE_MENSAJES_MS).toISOString())
    .order("created_at", { ascending: true })
    .limit(500);
  if (errPend) return { ...r, estado: `No se pudieron leer los mensajes: ${errPend.message}` };
  const ids = Array.from(new Set(((pendientes ?? []) as { conversation_id: string }[]).map((m) => m.conversation_id))).slice(0, 200);
  const convs: any[] = [];
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await s
      .from("conversations")
      .select("id, area, status, ai_enabled, contact_id, line_id, contacts(*), channels(type), profile_lines(id, label, active, credential_key)")
      .in("id", ids.slice(i, i + 100))
      .eq("ai_enabled", true);
    if (error) return { ...r, estado: `No se pudieron leer las conversaciones: ${error.message}` };
    convs.push(...(data ?? []));
  }
  // Mismo orden: primero las que esperan hace más tiempo.
  convs.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));

  const topes = new Map<string, Awaited<ReturnType<typeof chequearTopeGemini>>>();
  /** Por qué no sale nada automático por cada línea de Meta (freno por spam). Se pregunta una vez por corrida. */
  const frenoDeLinea = new Map<string, string | null>();
  for (const c of (convs ?? []) as any[]) {
    if (Date.now() - inicio > presupuesto) break;
    const perfil = perfilDeArea(c.area);
    if (opts.perfil && opts.perfil !== perfil) continue;
    if (!config[perfil]) continue;
    r.revisadas++;

    const { data: msgs } = await s
      .from("messages")
      .select("id, direction, sender_type, origin, body, metadata, created_at")
      .eq("conversation_id", c.id)
      .order("created_at", { ascending: false })
      .limit(30);
    const lista = (msgs ?? []) as any[];
    const ultimo = lista[0];
    if (!ultimo || ultimo.direction !== "saliente" || ultimo.sender_type !== "agente_ia") continue;
    if (!["respuesta_entrante", "recuperacion"].includes(String(ultimo.origin ?? ""))) continue;
    if (ultimo.metadata?.recontacto_estado) continue;
    // 25/12: diferido por la reserva del teléfono: no se vuelve a llamar al modelo hasta que pase la espera.
    if (Date.parse(ultimo.metadata?.recontacto_diferido_hasta ?? "") > Date.now()) {
      r.esperando++;
      continue;
    }
    // Solo conversaciones cortadas después de encenderlo en el perfil.
    if (new Date(ultimo.created_at).getTime() < Date.parse(desdePerfil[perfil])) continue;
    const iEntrante = lista.findIndex((m) => m.direction === "entrante");
    if (iEntrante < 0) continue;
    const entrante = lista[iEntrante];
    const hechos = lista.slice(0, iEntrante).filter((m) => m.origin === "recuperacion" && m.metadata?.recontacto).length;

    const datosPlan = { ultimoEntrante: new Date(entrante.created_at), ultimoSaliente: new Date(ultimo.created_at), recontactosHechos: hechos };
    let plan = planRecontacto(datosPlan, ahora, calendar);
    // 12/11: si lo único que lo frena es la ventana de 24 h de Meta y el chat sale por
    // Wasender, se vuelve a planificar sin ventana. Los chats de Meta siguen igual.
    if (plan.accion === "nada" && plan.motivo === "ventana_cerrada") {
      try {
        if ((await salidaDeConversacion(c.id, s)).proveedor === "wasender") plan = planRecontacto(datosPlan, ahora, calendar, { sinVentana: true });
      } catch (err) {
        if (!esFallaDeBase(err)) throw err;
        r.esperando++;
        r.detalle.push({ conversacion: c.id, perfil, accion: "esperar", motivo: DETALLE_SIN_LEER });
        continue;
      }
    }
    if (plan.accion === "nada") continue;
    if (plan.accion === "esperar") {
      r.esperando++;
      r.detalle.push({ conversacion: c.id, perfil, accion: "esperar", paso: plan.paso, programado: plan.programado.toISOString() });
      continue;
    }
    // 25/12, orden del dueño: con la línea del chat apagada (o sin línea) sale por la activa nueva del mismo perfil y
    // área. Y el texto libre no sale por un número distinto del que usó la persona. Se mira antes de llamar al modelo y solo
    // en WhatsApp: Instagram y Facebook no dependen de estas líneas.
    const activa = c.profile_lines?.active ? c.profile_lines : null;
    let lineaMeta: string | null = null;
    if (c.channels?.type === "whatsapp") {
      let motivo: string | null = null;
      try {
        if ((await salidaDeConversacion(c.id, s)).proveedor !== "wasender") {
          const destino = activa ? { ok: true as const, line: activa } : await lineaDeEnvio(c, s);
          if (!destino.ok) motivo = destino.motivo;
          else if (entroPorOtroNumero(entrante.metadata, c.area, destino.line)) motivo = "La persona escribió por otro número que el de la línea de salida: el texto libre no sale.";
          else {
            // 26/12: el recontacto es iniciativa del bot: tampoco sale por una línea que Meta limitó por spam.
            const id = destino.line.id as string;
            lineaMeta = id;
            if (!frenoDeLinea.has(id)) frenoDeLinea.set(id, await motivoFrenoAutomatico(id, s, ahora));
            motivo = frenoDeLinea.get(id) ?? null;
          }
        }
      } catch (err) {
        if (!esFallaDeBase(err)) throw err;
        motivo = DETALLE_SIN_LEER;
      }
      if (motivo) {
        r.esperando++;
        r.detalle.push({ conversacion: c.id, perfil, accion: "esperar", paso: plan.paso, motivo });
        continue;
      }
    }

    let opp: Awaited<ReturnType<typeof contextoRecontacto>>["opp"];
    try {
      ({ opp } = await contextoRecontacto(s, c.contact_id));
    } catch (err) {
      if (!esFallaDeBase(err)) throw err;
      // No se toca el mensaje: el turno queda libre y se vuelve a mirar en el próximo latido.
      console.error(`[recontacto] ${c.id}:`, err.message);
      r.esperando++;
      r.detalle.push({ conversacion: c.id, perfil, accion: "esperar", paso: plan.paso, motivo: DETALLE_SIN_LEER });
      continue;
    }
    // 24/10: a un contacto detenido no se le escribe por iniciativa propia.
    const bloqueo = await contactBlockReason(c.contact_id);
    if (detencionSinVerificar(bloqueo)) {
      // 25/12 (CAMP-11): no se pudo leer. El turno queda libre y se vuelve a mirar; antes quedaba descartado.
      r.esperando++;
      r.detalle.push({ conversacion: c.id, perfil, accion: "esperar", paso: plan.paso, motivo: DETALLE_SIN_LEER });
      continue;
    }
    if (bloqueo) {
      if (enviar) await marcar(s, ultimo, "descartado", `contacto detenido (${bloqueo.label})`);
      r.descartados++;
      r.detalle.push({ conversacion: c.id, perfil, accion: "descartado", paso: plan.paso, motivo: "contacto detenido" });
      continue;
    }
    const excluido = excluidoDelRecontacto({
      aiEnabled: c.ai_enabled,
      estadoConversacion: c.status,
      captacion: (opp as any)?.capture_state,
      derivacion: (opp as any)?.derivation_state,
      atencion: (opp as any)?.attention_state,
    });
    if (excluido) {
      if (enviar) await marcar(s, ultimo, "descartado", excluido);
      r.descartados++;
      r.detalle.push({ conversacion: c.id, perfil, accion: "descartado", paso: plan.paso, motivo: excluido });
      continue;
    }
    if (!enviar) {
      r.detalle.push({ conversacion: c.id, perfil, accion: "tocaria", paso: plan.paso, programado: plan.programado.toISOString() });
      continue;
    }

    // 22/11: tope de gasto de IA. El recontacto es iniciativa propia del bot: con el tope
    // alcanzado no se llama al modelo y no se marca nada (vuelve a evaluarse al subir el
    // tope o al día siguiente; si la ventana de 24 h se cierra antes, ya no sale).
    let tope = topes.get(perfil);
    if (!tope) {
      tope = await chequearTopeGemini({ area: c.area, rubroId: c.contacts?.rubro_id ?? null }, ahora);
      topes.set(perfil, tope);
    }
    if (tope.bloquea) {
      r.esperando++;
      r.detalle.push({ conversacion: c.id, perfil, accion: "esperar", paso: plan.paso, motivo: `${MARCA_TOPE_GASTO}: ${tope.motivo}` });
      continue;
    }

    // Reserva: una sola ejecución toma este turno.
    const { data: tomado } = await (s.from("messages") as any)
      .update({ metadata: { ...(ultimo.metadata ?? {}), recontacto_estado: "en_curso", recontacto_at: new Date().toISOString() } })
      .eq("id", ultimo.id)
      .is("metadata->>recontacto_estado", null)
      .select("id");
    if (!tomado || !tomado.length) continue;
    const reservado = { id: ultimo.id, metadata: { ...(ultimo.metadata ?? {}), recontacto_estado: "en_curso" } };

    let fase: "antes" | "modelo" | "envio" | "despues" = "antes";
    let salio = false;
    let llamado = false; // ¿se llegó a llamar al proveedor?
    /** El turno queda libre, sin gastar un intento, con el motivo a la vista. */
    const esperarTurno = async (motivo: string, segundos: number) => {
      await anotar(
        (s.from("messages") as any)
          .update({ metadata: { ...(ultimo.metadata ?? {}), recontacto_estado: null, recontacto_motivo: motivo, recontacto_diferido_hasta: new Date(Date.now() + segundos * 1000).toISOString() } })
          .eq("id", ultimo.id),
        `liberar el turno del recontacto (mensaje ${ultimo.id})`
      );
      r.esperando++;
      r.detalle.push({ conversacion: c.id, perfil, accion: "esperar", paso: plan.paso, motivo });
    };
    try {
      const area = c.area as Area;
      // 19/12: si la lectura falla, lanza; el catch marca «error» (fase antes) y no sale nada.
      const agente = exigir(await s.from("ai_agents").select("*").eq("area", area).maybeSingle(), "leer el agente del área");
      const listo = await agentReadiness(area, true);
      if (!agente || !(agente as any).active || !listo.ready) {
        await marcar(s, reservado, "descartado", "agente apagado o sin identidad");
        r.descartados++;
        continue;
      }
      const profile = await getProfile(profileIdForArea(area)!, true);
      const identidad = { presentationName: profile?.agent_presentation_name?.trim() ?? "", brandName: profile?.brand_name?.trim() ?? "" };
      const contacto = c.contacts ?? {};
      // 24/10: mismo modo y rol que el agente en vivo (campaña o escribió por su cuenta).
      const ultimaCampana = exigir(
        await s
          .from("campaign_contacts")
          .select("campaign_id, campaigns(name, agent_role_id)")
          .eq("contact_id", c.contact_id)
          .order("sent_at", { ascending: false, nullsFirst: false })
          .limit(1)
          .maybeSingle(),
        "leer la última campaña del contacto"
      );
      const campNombre = (ultimaCampana as any)?.campaigns?.name ?? null;
      const modo = modoDelContacto({ importedBaseId: contacto.imported_base_id ?? null, campaignName: campNombre, campaignId: (ultimaCampana as any)?.campaign_id ?? null });
      let system = buildSystemPrompt(
        agente as any,
        { area, fullName: contacto.full_name ?? null, dniCuil: contacto.dni_cuil ?? null, qualificationData: contacto.qualification_data ?? {}, campaignName: null, isFirstReplyToCampaign: false, modo },
        identidad
      );
      const crit = criterioDelRubro(area, contacto.rubro_id ?? null, modo);
      if (crit) system = `${system}\n\n${crit}`;
      const rol = await instruccionesDeRol(contacto, { rolId: (ultimaCampana as any)?.campaigns?.agent_role_id ?? null, campana: campNombre });
      if (rol) system = `${system}\n\n${rol}`;
      system = `${system}\n\n${GUIA_CAPTACION_Y_CIERRE}`;

      // 24/10: con el texto real de las plantillas y los botones marcados; tras un «ahora no» no se escribe.
      const { filas: conPlantillas, ultima } = await historialConPlantillas([...lista].reverse());
      if (esPostergaFirme(ultima)) {
        await marcar(s, reservado, "descartado", "pidió «ahora no»");
        r.descartados++;
        continue;
      }
      const contents = historial(conPlantillas);
      const horas = (ahora.getTime() - new Date(ultimo.created_at).getTime()) / 3_600_000;
      contents.push({ role: "user", parts: [{ text: instruccionRecontacto(plan.paso, horas) }] });
      // 22/11: con tiempo máximo y sin reintento (el próximo latido lo vuelve a tomar si la falla fue pasajera).
      fase = "modelo";
      const t0 = Date.now();
      const resp = await conTiempoYReintento(
        () =>
          gemini().models.generateContent({
            model: identificadorModelo(),
            contents,
            config: { systemInstruction: system, responseMimeType: "application/json" },
          }),
        { tiempoMs: TIEMPO_MODELO_RECONTACTO_MS, reintentos: 0 }
      );
      fase = "despues";
      const u: any = (resp as any).usageMetadata ?? {};
      // 22/11: el recontacto no dejaba registro de tokens; ahora cuenta para el tope de gasto.
      await registrarTurno({
        experimentId: null,
        candidato: null,
        precio: null,
        opportunityId: null,
        conversationId: c.id,
        rubroId: c.contacts?.rubro_id ?? null,
        proveedor: "gemini_api",
        modeloPedido: identificadorModelo(),
        modeloRespuesta: (resp as any).modelVersion ?? null,
        llamadas: 1,
        tokensEntrada: u.promptTokenCount ?? 0,
        tokensSalida: u.candidatesTokenCount ?? 0,
        tokensRazonamiento: u.thoughtsTokenCount ?? 0,
        latenciaMs: Date.now() - t0,
        herramientas: [],
        resultado: "sin_texto",
        uso: "recontacto",
      });
      const crudo = (resp.candidates?.[0]?.content?.parts ?? []).map((p: any) => (typeof p.text === "string" ? p.text : "")).join("");
      const decision = leerDecision(crudo);
      if (!decision) {
        await marcar(s, reservado, "error", "respuesta del modelo ilegible");
        r.errores++;
        continue;
      }
      if (!decision.escribir) {
        await marcar(s, reservado, "descartado", decision.motivo || "sin interés");
        r.descartados++;
        r.detalle.push({ conversacion: c.id, perfil, accion: "descartado", paso: plan.paso, motivo: decision.motivo });
        continue;
      }
      if (!validarTextoSalida(decision.texto).ok) {
        await marcar(s, reservado, "descartado", "el texto no pasó el validador");
        r.descartados++;
        continue;
      }
      // Si la persona escribió mientras tanto, no sale (le responde el agente).
      // 25/12 (CAMP-11): si estas lecturas fallan, el turno se libera con el límite de siempre (fase «antes»): no se
      // anota que la persona escribió, que está detenida o que llegó al tope sin haberlo comprobado.
      fase = "antes";
      const nuevo = exigir(
        await s.from("messages").select("id").eq("conversation_id", c.id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
        "comprobar si la persona volvió a escribir"
      );
      if ((nuevo as any)?.id !== ultimo.id) {
        await marcar(s, reservado, "cancelado", "la persona volvió a escribir");
        continue;
      }
      if (detencionSinVerificar(await contactBlockReason(c.contact_id))) {
        throw new FallaDeBase("comprobar la detención del contacto", { message: "no se pudo leer" });
      }
      // Con el tope alcanzado frena la compuerta del envío, como siempre; acá solo importa que se haya podido leer.
      await frenaPorTopeVerificado(c.contact_id, s);
      // 25/12 (etapa 1B): el teléfono se reserva con todos los demás envíos automáticos.
      const reserva = await reservarEnvio(s, { origen: "recontacto", referencia: ultimo.id, contactoId: c.contact_id });
      if (!reserva) throw new FallaDeBase("reservar el teléfono", { message: "no se pudo verificar" });
      if (reserva.resultado === "conflicto") {
        await esperarTurno(textoConflicto(reserva), reserva.esperaSegundos);
        continue;
      }
      fase = "envio";
      // Tiempo máximo del envío. Si se pasa, el turno queda en «error» y NO se reintenta (podría haber salido).
      const enviado = await conTiempoYReintento(
        () => sendOutboundMessage({ conversationId: c.id, senderType: "agente_ia", body: decision.texto, origin: "recuperacion", alLlamarProveedor: () => (llamado = true) }),
        { tiempoMs: TIEMPO_ENVIO_RECONTACTO_MS, reintentos: 0 }
      );
      fase = "despues";
      salio = true;
      if (enviado.messageId) {
        // 4/12: se suma al metadata; reemplazarlo borraba las marcas de Wasender y apagaba el bot del chat.
        await sumarMetadataMensaje(s, enviado.messageId, { recontacto: plan.paso, recontacto_motivo: decision.motivo || null });
      }
      await marcar(s, reservado, "hecho", `recontacto ${plan.paso}`);
      r.enviados++;
      r.detalle.push({ conversacion: c.id, perfil, accion: "enviado", paso: plan.paso });
    } catch (err: any) {
      const bloqueado = err instanceof AutomaticSendBlockedError;
      // 25/12: la base no dejó comprobar algo antes de enviar (por qué línea habla el chat, si está detenida). Seguro no
      // salió y no es de la persona: espera, sin gastar un intento.
      if (bloqueado && err.reason === BLOQUEO_SIN_VERIFICAR) {
        await esperarTurno(err.message, RESERVA_TELEFONO_SEGUNDOS);
        continue;
      }
      // 25/12: con un corte al leer el perfil el turno espera, sin gastar intentos (todavía no se llamó al modelo).
      if (esFallaDeBase(err) && err.contexto === "leer el perfil") {
        await esperarTurno(DETALLE_SIN_LEER, 0);
        continue;
      }
      // Salió seguro y lo que falló fue guardarlo: se cierra como hecho, ni incierto ni libre para otro intento.
      if (salio || (llamado && err instanceof MensajeEnviadoSinRegistroError)) {
        await marcar(s, reservado, "hecho", String(err?.message ?? err).slice(0, 200));
        r.errores++;
        console.error(`[recontacto] ${c.id}:`, err?.message ?? err);
        continue;
      }
      // Falló antes de llamar al proveedor: seguro no salió, el turno se libera (con el mismo límite de intentos).
      // Con el tiempo agotado no vale: el envío sigue corriendo y puede llamar después.
      const sinCompuerta = fase === "envio" && bloqueoReintentable(err);
      const sinLlamar = fase === "envio" && !llamado && !bloqueado && !(err instanceof TiempoAgotadoError);
      if (sinLlamar) fase = "antes";
      // 22/11: si falló el modelo por algo pasajero (tiempo agotado, 429, 5xx), el turno se libera
      // para el próximo latido (hasta MAX_INTENTOS_RECONTACTO). Una falla del envío nunca se reintenta.
      const intentos = Number(ultimo.metadata?.recontacto_intentos ?? 0);
      // 19/12: una falla de la base antes del modelo (agente, campaña) también es pasajera: se libera el turno
      // con el mismo tope de intentos, en vez de marcarlo «error» para siempre con la ventana de 24 h abierta.
      const pasajera = sinCompuerta || sinLlamar || (fase === "modelo" ? esFallaTransitoria(err) : fase === "antes" && esFallaDeBase(err));
      if ((fase === "modelo" || fase === "antes" || sinCompuerta) && destinoTrasFallaDelModelo(pasajera, intentos) === "liberar") {
        // 19/12: no se lanza (cortaría el lazo). Se reintenta una vez; si sigue fallando, el turno queda
        // «en_curso» (no se reintenta solo) y queda el id en el registro del servidor.
        const liberar = () =>
          anotar(
            (s.from("messages") as any)
              .update({ metadata: { ...(ultimo.metadata ?? {}), recontacto_estado: null, recontacto_intentos: intentos + 1, recontacto_ultima_falla: String(err?.message ?? err).slice(0, 120) } })
              .eq("id", ultimo.id),
            `liberar el turno del recontacto (mensaje ${ultimo.id})`
          );
        r.errores++;
        if ((await liberar()) || (await liberar())) {
          console.error(`[recontacto] ${c.id}: no se pudo completar (modelo o base); se reintenta en el próximo latido.`);
        } else {
          console.error(`[recontacto] ${c.id}: no se pudo liberar el turno del mensaje ${ultimo.id}; queda «en_curso» y no se reintenta solo.`);
        }
        continue;
      }
      // 26/12: el 131048 es de la línea, no de la persona: se frena, y los que siguen en esta corrida ya no salen por ella.
      if (lineaMeta && err instanceof WhatsAppSendError && classifySendFailure(err).code === CODIGO_FRENO_SPAM) {
        await frenarAlEnviar(lineaMeta, s);
        frenoDeLinea.delete(lineaMeta);
      }
      // Sin saber si salió, la reserva del teléfono queda tomada hasta que alguien escriba en el chat.
      const incierto = fase === "envio" && !bloqueado && !(err instanceof WhatsAppSendError ? classifySendFailure(err) : clasificarFallaWasender(err)).certainNotSent;
      await marcar(s, incierto ? { ...reservado, metadata: { ...reservado.metadata, recontacto_incierto: true } } : reservado, bloqueado ? "bloqueado" : "error", String(err?.message ?? err).slice(0, 200));
      if (bloqueado) r.descartados++;
      else r.errores++;
      console.error(`[recontacto] ${c.id}:`, err?.message ?? err);
    }
  }
  return r;
}
