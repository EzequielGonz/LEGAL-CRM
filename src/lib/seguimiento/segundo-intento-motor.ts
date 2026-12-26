import { canalDeCampana, type CanalCampana } from "@/lib/campanas/canal-whatsapp";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAutomationPause } from "@/lib/automation-pause";
import { loadContactCalendar } from "@/lib/contacto/calendario";
import { isContactAllowed } from "@/lib/contacto/reglas";
import { contactBlockReason, detencionSinVerificar, type ContactBlock } from "@/lib/detention";
import { insertMessageRow } from "@/lib/messaging";
import { startOfArgentinaDay } from "@/lib/horario";
import { areasForProfile } from "@/lib/profiles";
import { enviarPorWasender } from "@/lib/wasender/envio";
import { clasificarFallaWasender, cupoDeLinea, frenoDeLinea, notaFallaWasender } from "@/lib/wasender/campanas";
import { prepararEnvioWasender, textoDePlantilla } from "@/lib/seguimiento/wasender";
import { destinoFallaSegundoIntento, esReintentoDeEnvio, MOTIVO_PAUSA_SIN_ENVIO, planSegundoIntento, SEGUNDO_INTENTO } from "@/lib/seguimiento/segundo-intento";
import { GENERAL_SCHEDULE } from "@/lib/plantillas/catalogo";
import { estadoDelPlan, fechaArgentina, minutosArgentina, planDelDia } from "@/lib/wasender/ritmo-humano";
import { automaticosSinRespuesta, TEXTO_TOPE, topeAlcanzado } from "@/lib/contacto/tope";
import { notaSinVerificar } from "@/lib/envios/sin-verificar";
import { QUE_DETENCION, QUE_TOPE } from "@/lib/campanas/reglas-motor";
import { PREFIJO_DIFERIDO, reservarEnvio, textoConflicto } from "@/lib/campanas/reserva-telefono";
import { ensureOpportunity, logOpportunityEvent } from "@/lib/opportunities";
import { PREFIJO_SIN_VERIFICAR } from "@/lib/envios/sin-verificar";

/**
 * Segundo intento a quien nunca respondió, por Wasender (decisión del 12/11).
 * Lo corre el latido del servidor. Apagado por defecto: solo trabaja en los
 * perfiles con `segundo_intento_desde` cargado. Como máximo un mensaje por
 * línea en cada vuelta, con una pausa mínima entre uno y otro. Respeta la
 * pausa general, el horario de contacto, el límite del día, el calentamiento
 * y el freno automático de la línea. Cada contacto tiene un solo registro en
 * `wasender_segundos_intentos`: nunca hay un tercero.
 */

type Db = ReturnType<typeof createAdminClient>;

const DIA_MS = 24 * 3_600_000;
/** Pausa mínima entre dos segundos intentos de una misma línea. */
export const PAUSA_ENTRE_SEGUNDOS_MS = 4 * 60_000;

export interface ResultadoSegundoIntento {
  estado: string;
  revisados: number;
  enviados: number;
  detalle: string[];
}

export async function procesarSegundosIntentos(opts: { now?: Date; maxPorVuelta?: number } = {}): Promise<ResultadoSegundoIntento> {
  const ahora = opts.now ?? new Date();
  const r: ResultadoSegundoIntento = { estado: "ok", revisados: 0, enviados: 0, detalle: [] };
  const s = createAdminClient();

  // Sin la migración 0605 (o con todos los perfiles apagados) no hay nada que hacer.
  const { data: perfiles, error: errPerfiles } = await (s.from("rubros") as any).select("id, segundo_intento_desde").not("segundo_intento_desde", "is", null);
  if (errPerfiles) return { ...r, estado: "apagado (falta la migración 0605)" };
  // Va antes de los frenos: no envía nada.
  await ordenarSegundosTrabados(s, ahora);
  if (!perfiles?.length) return { ...r, estado: "apagado en todos los perfiles" };

  const pausa = await getAutomationPause();
  if (pausa.outboundPaused) return { ...r, estado: "pausa general activa" };
  const { calendar, error: errCal } = await loadContactCalendar(ahora);
  if (errCal) return { ...r, estado: errCal };
  if (!isContactAllowed(ahora, calendar)) return { ...r, estado: "fuera del horario de contacto" };

  const lineasUsadas = new Set<string>();
  for (const perfil of perfiles as { id: string }[]) {
    const areas = areasForProfile(perfil.id);
    const { data: camps } = await (s.from("campaigns") as any).select("id, area, wasender_line_id").eq("proveedor", "wasender").in("area", areas).not("wasender_line_id", "is", null);
    const campanas = (camps ?? []) as { id: string; area: string; wasender_line_id: string }[];
    if (!campanas.length) continue;

    const desde = new Date(ahora.getTime() - SEGUNDO_INTENTO.venceDias * DIA_MS).toISOString();
    const hasta = new Date(ahora.getTime() - SEGUNDO_INTENTO.minDias * DIA_MS).toISOString();
    const { data: filas } = await s
      .from("campaign_contacts")
      .select("id, campaign_id, contact_id, status, sent_at")
      .in("campaign_id", campanas.map((c) => c.id))
      .in("status", ["entregado", "leido"])
      .gte("sent_at", desde)
      .lte("sent_at", hasta)
      .order("sent_at", { ascending: true })
      .limit(60);
    const candidatos = (filas ?? []) as { id: string; campaign_id: string; contact_id: string; status: string; sent_at: string }[];
    if (!candidatos.length) continue;

    const { data: previos } = await (s.from("wasender_segundos_intentos" as any) as any).select("contact_id, status, error").in("contact_id", candidatos.map((c) => c.contact_id));
    const yaHechos = new Map(((previos ?? []) as any[]).map((p) => [p.contact_id as string, { status: p.status as string, error: (p.error ?? null) as string | null }]));

    // El canal es el mismo para todos los de una campaña: se lee una sola vez por vuelta.
    const canales = new Map<string, CanalCampana>();

    for (const c of candidatos) {
      if (r.enviados >= (opts.maxPorVuelta ?? 2)) return r;
      const campana = campanas.find((x) => x.id === c.campaign_id)!;
      if (lineasUsadas.has(campana.wasender_line_id)) continue;
      const previo = yaHechos.get(c.contact_id);
      if (previo && previo.status !== "pendiente") continue;
      // 19/12 (antibucle): si ya falló un envío real, este es su único reintento.
      const reintentoDeEnvio = esReintentoDeEnvio(previo);
      r.revisados++;

      // 26/12: el hilo es el de WhatsApp de la línea, nunca el más reciente de cualquier red.
      let canal = canales.get(campana.id);
      if (!canal) {
        canal = await canalDeCampana(s, { area: campana.area, proveedor: "wasender", wasender_line_id: campana.wasender_line_id });
        canales.set(campana.id, canal);
        if (!canal.ok) r.detalle.push(canal.motivo);
      }
      if (!canal.ok) continue;
      const { data: conv } = await s.from("conversations").select("id, ai_enabled, area").eq("contact_id", c.contact_id).eq("channel_id", canal.id).maybeSingle();
      if (!conv || !(conv as any).ai_enabled) continue;
      const [{ count: entrantes, error: errEntrantes }, bloqueo] = await Promise.all([
        s.from("messages").select("id", { count: "exact", head: true }).eq("conversation_id", (conv as any).id).eq("direction", "entrante").is("duplicate_of", null),
        contactBlockReason(c.contact_id),
      ]);
      // 25/12 (CAMP-11): sin saber si respondió no sale nada en esta vuelta (antes una falla contaba como «no respondió»).
      if (errEntrantes || typeof entrantes !== "number") continue;
      const plan = planSegundoIntento(
        { porWasender: true, primerEnvioAt: c.sent_at, estadoPrimerEnvio: c.status, respondio: entrantes > 0, detenido: !!bloqueo, segundosHechos: 0, semilla: c.contact_id },
        ahora
      );
      if (plan.accion !== "enviar") continue;

      const prep = await prepararEnvioWasender({ lineaId: campana.wasender_line_id, rubroId: perfil.id, area: campana.area, proposito: "segundo_intento" }, s);
      if (!prep.ok || !prep.plantilla) {
        r.detalle.push(prep.ok ? "Falta la plantilla del segundo intento." : prep.reason);
        lineasUsadas.add(campana.wasender_line_id);
        continue;
      }
      const plantilla = prep.plantilla;
      // 14/11: el mismo plan del día que las campañas de la línea (arranque, cierre, pausas y cantidad).
      const planLinea = planDelDia(prep.linea.id, fechaArgentina(ahora), { inicio: GENERAL_SCHEDULE.startHour, fin: GENERAL_SCHEDULE.endHour });
      const estadoLinea = estadoDelPlan(planLinea, minutosArgentina(ahora));
      if (!estadoLinea.puede) {
        r.detalle.push(estadoLinea.detalle);
        lineasUsadas.add(prep.linea.id);
        continue;
      }
      // Límite del día (con calentamiento), freno automático y pausa entre envíos de la línea.
      const cupo = await cupoDeLinea(prep.linea, startOfArgentinaDay(ahora), ahora, s, planLinea.factorCupo);
      if (cupo.agotado) {
        r.detalle.push(cupo.detalle);
        lineasUsadas.add(prep.linea.id);
        continue;
      }
      const freno = await frenoDeLinea(prep.linea.id, ahora, s);
      if (freno) {
        r.detalle.push(freno);
        lineasUsadas.add(prep.linea.id);
        continue;
      }
      if (!(await pasoLaPausa(s, prep.linea.id, ahora))) {
        lineasUsadas.add(prep.linea.id);
        continue;
      }

      const { data: contacto } = await s.from("contacts").select("id, full_name, phone").eq("id", c.contact_id).maybeSingle();
      if (!(contacto as any)?.phone) continue;
      const texto = textoDePlantilla(
        plantilla,
        { nombre: (contacto as any).full_name ?? "", asesor: prep.perfil?.agent_presentation_name?.trim() ?? "", marca: prep.perfil?.brand_name?.trim() ?? "" },
        c.contact_id
      );

      // Reserva: el índice único por contacto garantiza que salga una sola vez.
      const registroId = await reservar(s, previo?.status === "pendiente", {
        rubro_id: perfil.id,
        contact_id: c.contact_id,
        conversation_id: (conv as any).id,
        campaign_id: c.campaign_id,
        campaign_contact_id: c.id,
        linea_id: prep.linea.id,
        plantilla: plantilla.nombre,
      });
      if (!registroId) continue;

      // 25/12 (etapa 1B): el teléfono y el tope de la línea, reservados con todos los demás envíos. Quien pierde queda
      // pendiente; si ya traía la nota de una falla, se conserva (ahí está si gastó su único reintento).
      const reserva = await reservarEnvio(s, {
        origen: "segundo_intento",
        referencia: registroId,
        contactoId: c.contact_id,
        linea: { id: prep.linea.id, proveedor: "wasender", limite: cupo.delDia, desde: startOfArgentinaDay(ahora) },
      });
      if (reserva?.resultado !== "ok") {
        const motivo =
          reserva?.resultado === "conflicto"
            ? textoConflicto(reserva)
            : `${PREFIJO_DIFERIDO}: ${reserva ? "la línea llegó a su límite de envíos por hoy" : "no se pudo comprobar si otro envío ya tomó el teléfono"}.`;
        await marcar(s, registroId, "pendiente", reintentoDeEnvio ? previo!.error ?? motivo : motivo);
        r.detalle.push(motivo);
        if (reserva?.resultado === "tope_linea") lineasUsadas.add(prep.linea.id);
        continue;
      }
      lineasUsadas.add(prep.linea.id);

      // Justo antes de enviar: pausa general, detención y tope por persona, leídos de nuevo.
      const [pausaAhora, bloqueoAhora, automaticos] = await Promise.all([getAutomationPause(), contactBlockReason(c.contact_id), automaticosSinRespuesta(c.contact_id, s)]);
      const frenado = frenoAntesDelSegundoIntento({ pausa: pausaAhora.outboundPaused, detencion: bloqueoAhora, automaticos, notaPrevia: previo?.error });
      if (frenado) {
        await marcar(s, registroId, frenado.status, frenado.nota);
        if (frenado.sinVerificar) r.detalle.push(frenado.nota);
        continue;
      }

      try {
        const envio = await enviarPorWasender({ lineaId: prep.linea.id, to: (contacto as any).phone, body: texto, plantilla: plantilla.nombre }, { supabase: s });
        if (!envio.externalId) throw new Error("Wasender respondió sin el identificador del mensaje.");
        const sentAt = new Date().toISOString();
        const { data: msg } = await insertMessageRow(
          s,
          {
            conversation_id: (conv as any).id,
            sender_type: "agente_ia",
            direction: "saliente",
            body: texto,
            external_message_id: envio.externalId,
            delivery_status: "enviado",
            delivery_status_at: sentAt,
            created_at: sentAt,
            metadata: { ...envio.metadata, automatico: "segundo_intento", campaign_id: c.campaign_id },
            origin: "seguimiento",
          },
          { select: "id" }
        );
        // 19/12: sin el sent_at guardado el envío no cuenta para el cupo ni para la pausa; si no se puede guardar,
        // la línea ya quedó usada en esta vuelta y el registro sigue «enviando» (no se reenvía solo).
        const sinRegistro = "Se envió pero no se pudo registrar en la conversación. No se reenvía.";
        const guardado = await cerrarSegundoIntento(s, registroId, { status: msg?.id ? "enviado" : "a_revisar", error: msg?.id ? null : sinRegistro, message_id: msg?.id ?? null, external_id: envio.externalId, sent_at: sentAt, updated_at: sentAt });
        if (!guardado) r.detalle.push("El segundo intento salió pero no se pudo guardar su resultado: queda «enviando», no se reenvía y hay que revisarlo.");
        if (!msg?.id) await avisarEnOportunidad(s, { id: registroId, contact_id: c.contact_id, conversation_id: (conv as any).id, campaign_id: c.campaign_id }, sinRegistro);
        await (s.from("conversations") as any).update({ last_message_at: sentAt, wasender_line_id: prep.linea.id }).eq("id", (conv as any).id);
        r.enviados++;
      } catch (err) {
        const f = clasificarFallaWasender(err);
        const nota = notaFallaWasender(f);
        // 19/12 (antibucle): la línea o una falla temporal tienen un solo reintento; si vuelve a fallar queda
        // «fallido» y no se intenta más. Incierto: a revisar, nunca se reenvía solo.
        const destino = destinoFallaSegundoIntento(f, reintentoDeEnvio, nota);
        await marcar(s, registroId, destino.status, destino.nota);
        if (destino.status === "a_revisar") await avisarEnOportunidad(s, { id: registroId, contact_id: c.contact_id, conversation_id: (conv as any).id, campaign_id: c.campaign_id }, destino.nota);
        r.detalle.push(destino.nota);
      }
    }
  }
  return r;
}

/** Ninguna pantalla muestra esta tabla: lo que no se sabe si salió queda en el historial de la oportunidad. */
async function avisarEnOportunidad(s: Db, reg: { id: string; contact_id: string; conversation_id: string | null; campaign_id: string | null }, motivo: string) {
  try {
    const { id } = await ensureOpportunity({ contactId: reg.contact_id, conversationId: reg.conversation_id, campaignId: reg.campaign_id });
    await logOpportunityEvent({ opportunityId: id, actor: "sistema", dimension: "seguimiento", to: "a_revisar", reason: `Segundo intento: ${motivo}`, detail: { segundo_intento: reg.id } });
  } catch (err) {
    console.error(`[segundo intento] No se pudo avisar en la oportunidad el registro ${reg.id}:`, (err as Error)?.message ?? err);
  }
}

/** Cuánto puede estar «enviando» antes de darlo por cortado (lo mismo que dura la reserva del teléfono). */
const CORTADO_MS = 10 * 60_000;

/**
 * 25/12: que nada quede para siempre sin que se vea. No envía ni vuelve a poner nada en la cola.
 *  - «enviando» cortado: no se sabe si salió; pasa a revisar y se avisa en la oportunidad.
 *  - Sin haber llamado nunca a Wasender y ya vencido el plazo: se cierra con su motivo.
 */
async function ordenarSegundosTrabados(s: Db, ahora: Date) {
  const tabla = () => s.from("wasender_segundos_intentos" as any) as any;
  const campos = "id, contact_id, conversation_id, campaign_id, error, created_at, campaign_contacts(sent_at)";
  // Reloj real: mide cuánto hace que se tocó la fila.
  const { data: cortados } = await tabla().select(campos).eq("status", "enviando").lt("updated_at", new Date(Date.now() - CORTADO_MS).toISOString()).limit(50);
  for (const f of (cortados ?? []) as any[]) {
    const nota = "La ejecución se cortó durante el envío: no se sabe si el mensaje salió. No se reenvía.";
    const { data: tomado } = await tabla().update({ status: "a_revisar", error: nota, updated_at: new Date().toISOString() }).eq("id", f.id).eq("status", "enviando").select("id");
    if (tomado?.length) await avisarEnOportunidad(s, f, nota);
  }
  // «a revisar» por no poder verificar tampoco llamó a nadie; los demás «a revisar» no se tocan.
  const { data: esperando } = await tabla()
    .select(`${campos}, status`)
    .or(`status.eq.pendiente,and(status.eq.a_revisar,sent_at.is.null,error.like.${PREFIJO_SIN_VERIFICAR}*)`)
    .order("created_at", { ascending: true })
    .limit(200);
  for (const f of (esperando ?? []) as any[]) {
    const primero = Date.parse(f.campaign_contacts?.sent_at ?? f.created_at);
    if (!(ahora.getTime() > primero + SEGUNDO_INTENTO.venceDias * DIA_MS)) continue;
    const nota = `Venció el plazo de ${SEGUNDO_INTENTO.venceDias} días: no se envió.${f.error ? ` Antes: ${f.error}` : ""}`;
    await tabla().update({ status: "fallido", error: nota.slice(0, 1000), updated_at: new Date().toISOString() }).eq("id", f.id).eq("status", f.status);
  }
}

interface FrenoSegundoIntento {
  status: "fallido" | "pendiente" | "a_revisar";
  nota: string;
  sinVerificar: boolean;
}

/**
 * Lo que frena un segundo intento ya reservado, justo antes de enviar; null = puede salir. Pura.
 * 25/12 (CAMP-11): lo que no se pudo leer (`automaticos` null, detención sin comprobar) no cierra a nadie: vuelve a
 * intentarse, con límite, y después queda a revisar. Antes quedaba «fallido» con un motivo que nadie comprobó.
 */
export function frenoAntesDelSegundoIntento(d: {
  pausa: boolean;
  detencion: ContactBlock | null;
  automaticos: number | null;
  notaPrevia: string | null | undefined;
}): FrenoSegundoIntento | null {
  const frenar = (status: FrenoSegundoIntento["status"], nota: string, sinVerificar = false): FrenoSegundoIntento => ({ status, nota, sinVerificar });
  const sinLeerDetencion = detencionSinVerificar(d.detencion);
  if (d.detencion && !sinLeerDetencion) return frenar("fallido", "Contacto detenido: no se envió.");
  // La nota previa se conserva: ahí está si ya gastó su único reintento o cuántas veces no se pudo verificar.
  if (d.pausa) return frenar("pendiente", d.notaPrevia || MOTIVO_PAUSA_SIN_ENVIO);
  if (sinLeerDetencion || d.automaticos === null) {
    const nota = notaSinVerificar(sinLeerDetencion ? QUE_DETENCION : QUE_TOPE, d.notaPrevia);
    return frenar(nota.agotado ? "a_revisar" : "pendiente", nota.texto, true);
  }
  // 15/11: tope único de 3 automáticos sin respuesta por persona.
  return topeAlcanzado(d.automaticos) ? frenar("fallido", TEXTO_TOPE) : null;
}

/** ¿Pasó la pausa mínima desde el último segundo intento de la línea? 19/12: si no se puede leer, no pasa. */
export async function pasoLaPausa(s: Db, lineaId: string, ahora: Date): Promise<boolean> {
  const { data, error } = await (s.from("wasender_segundos_intentos" as any) as any).select("sent_at").eq("linea_id", lineaId).not("sent_at", "is", null).order("sent_at", { ascending: false }).limit(1).maybeSingle();
  if (error) {
    console.error(`[segundo intento] Pausa de la línea ${lineaId} sin leer (no sale nada en esta vuelta): ${error.message}`);
    return false;
  }
  const ultimo = (data as any)?.sent_at ? Date.parse((data as any).sent_at) : 0;
  return ahora.getTime() - ultimo >= PAUSA_ENTRE_SEGUNDOS_MS;
}

async function reservar(s: Db, reintento: boolean, fila: Record<string, unknown>): Promise<string | null> {
  if (reintento) {
    const { data } = await (s.from("wasender_segundos_intentos" as any) as any)
      .update({ status: "enviando", error: null, updated_at: new Date().toISOString() })
      .eq("contact_id", fila.contact_id)
      .eq("status", "pendiente")
      .select("id");
    return ((data ?? []) as any[])[0]?.id ?? null;
  }
  const { data, error } = await (s.from("wasender_segundos_intentos" as any) as any).insert({ ...fila, status: "enviando" }).select("id").maybeSingle();
  return error ? null : (data as any)?.id ?? null;
}

/**
 * 19/12: guarda el resultado de un segundo intento que ya salió. Reintenta una vez; si sigue fallando, lo deja en
 * el registro del servidor con los ids y devuelve false. Nunca lanza: el mensaje ya salió y el `catch` del envío
 * podría volver a dejarlo pendiente. El registro queda «enviando», que el motor no vuelve a tomar.
 */
export async function cerrarSegundoIntento(s: Db, id: string, datos: Record<string, unknown>): Promise<boolean> {
  let ultimo = "";
  for (let intento = 1; intento <= 2; intento++) {
    try {
      const { error } = await (s.from("wasender_segundos_intentos" as any) as any).update(datos).eq("id", id);
      if (!error) return true;
      ultimo = error.message ?? "error de la base";
    } catch (err) {
      ultimo = String((err as Error)?.message ?? err);
    }
  }
  console.error(`[segundo intento] Salió el envío ${String(datos.external_id ?? "sin id")} del registro ${id}, pero no se pudo guardar su resultado: ${ultimo}. Queda «enviando» y no se reenvía.`);
  return false;
}

async function marcar(s: Db, id: string, status: string, error: string) {
  const { error: errMarca } = await (s.from("wasender_segundos_intentos" as any) as any).update({ status, error: error.slice(0, 1000), updated_at: new Date().toISOString() }).eq("id", id);
  // 19/12: si no se guarda, el registro sigue «enviando» (no se reintenta solo) y queda en el registro del servidor.
  if (errMarca) console.error(`[segundo intento] No se pudo marcar «${status}» el registro ${id}: ${errMarca.message}`);
}
