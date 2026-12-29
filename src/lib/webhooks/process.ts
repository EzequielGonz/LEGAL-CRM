import { handleInboundMessage } from "@/lib/inbound";
import type { Area } from "@/lib/supabase/database.types";
import { NUEVAS_AREAS_WHATSAPP, envPrefixForArea } from "@/lib/rubros";
import { AREA_JURIDICO, areaDeEntradaMeta } from "@/lib/juridico/linea-unica";
import type { TurnoPendiente } from "@/lib/webhooks/lote-retenidos";
import { archivarRetenidoQueEntro, quarantineWebhook } from "@/lib/webhooks/security";
import { rubroDeRetenidoPorArea } from "@/lib/definiciones/retenidos";
import { parseWhatsAppMessage } from "@/lib/webhooks/whatsapp-parse";
import { applyDeliveryStatus } from "@/lib/delivery-status";
import { findLineByPhoneNumberId } from "@/lib/profiles";
import { esFallaDeBase } from "@/lib/base/resultado";
import { textoGuardable } from "@/lib/webhooks/texto-guardable";
import { esRespuestaVacia } from "@/lib/webhooks/motivo-vacio";
import { idDeBoton, tipoDeEventoMeta } from "@/lib/webhooks/meta-eventos";

/**
 * Procesamiento de los eventos de Meta, una vez verificada la firma (o
 * cuando una persona decide reprocesar un evento retenido desde Revisión).
 * Lo que no se puede ubicar o falla al guardarse queda en "retenidos".
 * Si tampoco se pudo retener, o la base no respondió, se termina igual el
 * resto del lote y recién ahí se lanza: la ruta contesta 503 y Meta lo manda
 * de nuevo (lo que ya quedó guardado no se repite).
 */
export interface ProcessSummary {
  mensajes: number;
  duplicados: number;
  estados: number;
  retenidos: number;
}

/** `desdeMeta`: el lote puede volver a llegar igual, así que lo ya retenido no suma dos veces. Al reprocesar a mano no va. */
export interface OpcionesDeProceso {
  desdeMeta?: boolean;
  /** Reprocesar en lote (25/12): cuándo llegó y a dónde va lo que falta decidir. Ver `lote-retenidos.ts`. */
  lote?: { recibidoAt: string; decidirDespues: (t: TurnoPendiente) => void };
}

/** Lo que quedó sin guardar en un lote. Un evento que falla no deja afuera a los que vienen atrás. */
function loteEnCurso(summary: ProcessSummary, opciones: OpcionesDeProceso) {
  const pendientes: unknown[] = [];
  return {
    pendiente: (err: unknown) => void pendientes.push(err),
    async retener(evento: Parameters<typeof quarantineWebhook>[0]) {
      try {
        await quarantineWebhook({ ...evento, sinRepetir: opciones.desdeMeta === true });
        summary.retenidos++;
      } catch (err) {
        pendientes.push(err);
      }
    },
    cerrar(): ProcessSummary {
      if (pendientes.length) throw pendientes[0];
      return summary;
    },
  };
}

/**
 * Línea (phone_number_id) -> área. Se conservan las conexiones existentes
 * tal como están configuradas en las variables privadas; no se reasigna
 * nada por suposición.
 */
export function areaForPhoneNumberId(phoneNumberId: string): Area | null {
  if (!phoneNumberId) return null;
  if (phoneNumberId === process.env.WHATSAPP_CIVIL_PHONE_NUMBER_ID?.trim()) return "civil";
  // 10/12 (orden 18): la línea de Meta de Penal no se usa; lo que todavía llegue por ahí entra en Civil (Jurídico tiene una sola línea en Meta).
  if (phoneNumberId === process.env.WHATSAPP_PENAL_PHONE_NUMBER_ID?.trim()) return AREA_JURIDICO;
  for (const area of NUEVAS_AREAS_WHATSAPP) {
    const envVar = `${envPrefixForArea(area)}_PHONE_NUMBER_ID`;
    if (phoneNumberId === process.env[envVar]?.trim()) return area;
  }
  return null;
}

export async function processWhatsAppPayload(recibido: any, opciones: OpcionesDeProceso = {}): Promise<ProcessSummary> {
  const payload: any = textoGuardable(recibido);
  const summary: ProcessSummary = { mensajes: 0, duplicados: 0, estados: 0, retenidos: 0 };
  const lote = loteEnCurso(summary, opciones);

  for (const entry of payload?.entry ?? []) {
    for (const change of entry?.changes ?? []) {
      const value = change?.value;
      // Un aviso de cuenta o de plantilla no trae nada para guardar en un chat.
      if (!value?.messages?.length && !value?.statuses?.length) continue;
      const phoneNumberId: string | undefined = value?.metadata?.phone_number_id;
      // Primero las líneas registradas en los perfiles; si no, las conexiones de siempre.
      let line: Awaited<ReturnType<typeof findLineByPhoneNumberId>> = null;
      try {
        if (phoneNumberId) line = await findLineByPhoneNumberId(phoneNumberId);
      } catch (err) {
        // Sin saber de qué perfil es, no se adivina: se pide el reintento.
        if (esFallaDeBase(err)) {
          lote.pendiente(err);
          continue;
        }
        // Repetirlo no lo arregla (un permiso, una columna): pedirlo sin fin haría que Meta apague el aviso. Se sigue
        // con las conexiones de siempre y, si no alcanzan, queda en retenidos a la vista.
        console.error("Error leyendo las líneas de los perfiles:", (err as Error)?.message ?? err);
      }
      const areaLeida = line?.area ?? (phoneNumberId ? areaForPhoneNumberId(phoneNumberId) : null);
      const area = areaLeida ? areaDeEntradaMeta(areaLeida) : null;
      const porLineaPenal =
        areaLeida === "penal" || (!!phoneNumberId && phoneNumberId === process.env.WHATSAPP_PENAL_PHONE_NUMBER_ID?.trim());

      if (!area) {
        await lote.retener({
          source: "whatsapp",
          reason: "linea_no_asignada",
          accountId: phoneNumberId ?? null,
          payload: { object: payload?.object ?? "whatsapp_business_account", entry: [{ id: entry?.id ?? null, changes: [change] }] },
          detail: "Llegó por una línea que no está asignada a ningún perfil.",
        });
        continue;
      }

      for (const message of value?.messages ?? []) {
        try {
          const parsed = parseWhatsAppMessage(message);
          const contactProfile = (value?.contacts ?? []).find((c: any) => c?.wa_id === message?.from);
          const result = await handleInboundMessage({
            area,
            channelType: "whatsapp",
            externalUserId: message.from,
            phone: message.from,
            fullName: contactProfile?.profile?.name ?? null,
            body: parsed.body,
            isButtonClick: parsed.isButtonClick,
            externalMessageId: message.id,
            messageType: parsed.messageType,
            metadata: {
              ...parsed.metadata,
              phone_number_id: phoneNumberId,
              // 05/12: llegó por el línea de Penal (sin uso en Meta) y se atiende en Civil.
              ...(porLineaPenal ? { llego_por_linea_archivada: "penal" } : {}),
            },
            aiReadable: parsed.aiReadable,
            lineId: line?.id ?? null,
            ...opciones.lote,
          });
          if (result.status === "duplicado") summary.duplicados++;
          else {
            summary.mensajes++;
            if (opciones.desdeMeta) await archivarRetenidoQueEntro(phoneNumberId ?? null, { entry: [{ changes: [{ value: { messages: [message] } }] }] });
          }
        } catch (err: any) {
          console.error("Error procesando mensaje de WhatsApp:", err);
          await lote.retener({
            source: "whatsapp",
            reason: "error_procesamiento",
            accountId: phoneNumberId ?? null,
            payload: {
              object: payload?.object ?? "whatsapp_business_account",
              entry: [{ id: entry?.id ?? null, changes: [{ field: change?.field ?? "messages", value: { ...value, messages: [message], statuses: [] } }] }],
            },
            detail: String(err?.message ?? err).slice(0, 2000),
            rubroId: rubroDeRetenidoPorArea(area),
          });
        }
      }

      for (const status of value?.statuses ?? []) {
        try {
          await applyDeliveryStatus(status);
          summary.estados++;
        } catch (err: any) {
          console.error("Error guardando estado de entrega:", err?.message ?? err);
          if (esFallaDeBase(err)) {
            // Se termina el resto del lote y recién después se pide el reintento.
            lote.pendiente(err);
            continue;
          }
          // Repetirlo no lo arregla: queda en retenidos ya archivado, porque no es una persona esperando.
          await lote.retener({
            source: "whatsapp",
            reason: "error_procesamiento",
            accountId: phoneNumberId ?? null,
            payload: {
              object: payload?.object ?? "whatsapp_business_account",
              entry: [{ id: entry?.id ?? null, changes: [{ field: change?.field ?? "messages", value: { metadata: value?.metadata ?? null, statuses: [status] } }] }],
            },
            detail: String(err?.message ?? err).slice(0, 2000),
            rubroId: rubroDeRetenidoPorArea(area),
            avisoTecnico: true,
          });
        }
      }
    }
  }
  return lote.cerrar();
}

export function resolveAreaAndPlatform(
  pageOrIgId: string
): { area: Area; platform: "instagram" | "facebook" } | null {
  if (!pageOrIgId) return null;
  // 21/10: todos los perfiles (antes solo Civil y Penal).
  for (const area of ["civil", "penal", "agencia_0km", "coberturas_medicas", "marketing"] as Area[]) {
    const k = area.toUpperCase();
    // 05/12 y 10/12 (orden 18): la página y la cuenta de Penal (si siguen conectadas) entran en Civil.
    if (pageOrIgId === process.env[`FACEBOOK_${k}_PAGE_ID`]) return { area: areaDeEntradaMeta(area), platform: "facebook" };
    if (pageOrIgId === process.env[`INSTAGRAM_${k}_BUSINESS_ID`]) return { area: areaDeEntradaMeta(area), platform: "instagram" };
  }
  return null;
}

/**
 * Rubro de la línea, página o cuenta por la que llegó un retenido (25/12). Al retener uno sin firma válida el rubro no se
 * guarda a propósito (el número lo declara quien lo manda); se busca recién cuando una persona confirma reprocesarlo.
 * Si no se sabe o no se pudo leer, null.
 */
export async function rubroDeLaCuenta(accountId: string | null | undefined): Promise<string | null> {
  if (!accountId) return null;
  let area: string | null = areaForPhoneNumberId(accountId) ?? resolveAreaAndPlatform(accountId)?.area ?? null;
  try {
    area = (await findLineByPhoneNumberId(accountId))?.area ?? area;
  } catch (err) {
    console.error("[retenidos] No se pudo leer de qué perfil es la línea:", (err as Error)?.message ?? err);
  }
  return rubroDeRetenidoPorArea(area);
}

function describeMetaMessage(message: any): { body: string; messageType: string; aiReadable: boolean } {
  if (typeof message?.text === "string" && message.text.trim()) {
    return { body: message.text, messageType: "text", aiReadable: true };
  }
  const attachments: any[] = Array.isArray(message?.attachments) ? message.attachments : [];
  if (attachments.length) {
    const kinds = attachments.map((a) => a?.type ?? "archivo").join(", ");
    return { body: `[Adjunto: ${kinds}]`, messageType: attachments[0]?.type ?? "attachment", aiReadable: false };
  }
  return { body: "[Mensaje no compatible]", messageType: "unknown", aiReadable: false };
}

export async function processMetaPayload(recibido: any, opciones: OpcionesDeProceso = {}): Promise<ProcessSummary> {
  // Una app puede usar el callback general de Meta para WhatsApp. El endpoint ya verificó la firma.
  if (recibido?.object === "whatsapp_business_account") return processWhatsAppPayload(recibido, opciones);
  const payload: any = textoGuardable(recibido);
  const summary: ProcessSummary = { mensajes: 0, duplicados: 0, estados: 0, retenidos: 0 };
  const lote = loteEnCurso(summary, opciones);

  for (const entry of payload?.entry ?? []) {
    const resolved = resolveAreaAndPlatform(entry?.id);
    const events: any[] = (entry?.messaging ?? []).filter((e: any) => tipoDeEventoMeta(e) !== "acuse");
    if (!resolved) {
      if (events.some((e) => tipoDeEventoMeta(e) !== "reaccion")) {
        await lote.retener({
          source: "meta",
          reason: "linea_no_asignada",
          accountId: entry?.id ?? null,
          payload: { object: payload?.object ?? "page", entry: [entry] },
          detail: "Llegó por una página o cuenta que no está asignada a ningún perfil.",
        });
      }
      continue;
    }

    for (const event of events) {
      const tipo = tipoDeEventoMeta(event);
      const retenido = {
        source: "meta" as const,
        reason: "error_procesamiento" as const,
        accountId: entry?.id ?? null,
        payload: { object: payload?.object ?? "page", entry: [{ ...entry, messaging: [event] }] },
        rubroId: rubroDeRetenidoPorArea(resolved.area),
      };
      if (tipo !== "mensaje" && tipo !== "boton") {
        // Sin mensaje no se crea contacto ni chat: queda a la vista. Al reprocesar a mano no hay nada que volver a hacer.
        if (opciones.desdeMeta) {
          await lote.retener({
            ...retenido,
            detail:
              tipo === "origen"
                ? "Llegó el dato de origen (anuncio o enlace) sin ningún mensaje."
                : tipo === "reaccion"
                ? "Reacción a un mensaje."
                : "Llegó un aviso de Instagram o Facebook que el panel no reconoce.",
            avisoTecnico: tipo === "reaccion",
          });
        }
        continue;
      }
      try {
        // 26/12: un botón entra como un texto, con lo que decía el botón.
        const boton = tipo === "boton" ? event.postback : null;
        const described = boton ? { body: boton.title as string, messageType: "button", aiReadable: true } : describeMetaMessage(event.message);
        const origen = event.message?.referral ?? boton?.referral ?? event.referral;
        const result = await handleInboundMessage({
          area: resolved.area,
          channelType: resolved.platform,
          externalUserId: event.sender.id,
          body: described.body,
          externalMessageId: boton ? idDeBoton(entry?.id, event) : event.message.mid,
          isButtonClick: !!boton,
          messageType: described.messageType,
          metadata: {
            attachments: event.message?.attachments ?? null,
            page_id: entry.id,
            ...(boton ? { button_payload: boton.payload ?? null } : {}),
            ...(origen ? { referral: origen } : {}),
          },
          aiReadable: described.aiReadable,
          ...opciones.lote,
        });
        if (result.status === "duplicado") summary.duplicados++;
        else {
          summary.mensajes++;
          if (opciones.desdeMeta) await archivarRetenidoQueEntro(entry?.id ?? null, { entry: [{ messaging: [event] }] });
        }
      } catch (err: any) {
        if (esRespuestaVacia(err)) {
          // El turno corre después de guardar: el mensaje está en su chat y el rescate se ocupa. No es un retenido.
          console.warn(`[Instagram y Facebook] Entrante guardado. Turno vacío registrado para seguimiento. ${err.message}`);
          summary.mensajes++;
          continue;
        }
        console.error("Error procesando webhook de Meta:", err);
        await lote.retener({ ...retenido, detail: String(err?.message ?? err).slice(0, 2000) });
      }
    }
  }
  return lote.cerrar();
}
