/**
 * 11/12 (auditoría B, C6): «Reprocesar» un mensaje retenido. Uno que llegó
 * sin la firma de Meta pudo mandarlo cualquiera: si se reprocesa, entra al
 * circuito del bot como si fuera real. Por eso pide una confirmación aparte
 * (escribir «SIN FIRMA») y deja constancia; uno guardado recortado no se
 * puede reprocesar. Funciones puras (sin Buffer ni base: las usa también la
 * pantalla).
 */

import type { ComprobacionDeChat } from "@/lib/webhooks/chats-retenidos";

/** Palabra que hay que escribir para reprocesar un retenido sin firma válida. */
export const CONFIRMAR_SIN_FIRMA = "SIN FIRMA";

export const AVISO_SIN_FIRMA = "No vino de Meta: no se recomienda reprocesar.";

/** Retenidos que no vienen firmados por Meta: no se puede saber quién los mandó. */
export function esSinFirma(reason: string | null | undefined): boolean {
  return reason === "firma_invalida" || reason === "firma_ausente";
}

function recortado(payload: unknown): boolean {
  return !!payload && typeof payload === "object" && (payload as any).__recortado === true;
}

export type DecisionReprocesar =
  | { ok: true; sinFirma: boolean }
  | { ok: false; status: 409; error: string };

/** ¿Se puede reprocesar este retenido con lo que mandó la persona? */
export function decidirReprocesar(input: { reason: string | null | undefined; payload: unknown; confirmacion?: unknown }): DecisionReprocesar {
  if (recortado(input.payload)) {
    return { ok: false, status: 409, error: "Este mensaje se guardó recortado porque llegó sin firma y era muy grande: no se puede reprocesar. Descartalo." };
  }
  if (!esSinFirma(input.reason)) return { ok: true, sinFirma: false };
  const escrito = typeof input.confirmacion === "string" ? input.confirmacion.trim().replace(/\s+/g, " ").toUpperCase() : "";
  if (escrito !== CONFIRMAR_SIN_FIRMA) {
    return { ok: false, status: 409, error: `${AVISO_SIN_FIRMA} Si igual querés reprocesarlo, escribí «${CONFIRMAR_SIN_FIRMA}» para confirmar.` };
  }
  return { ok: true, sinFirma: true };
}

/**
 * «Abrí el chat que ya existe antes de reprocesar»: si el mensaje ya está guardado, o no se pudo comprobar, no se
 * reprocesa. Devuelve qué contestar, o null si se puede seguir. Pura.
 */
export function frenoPorChatGuardado(c: ComprobacionDeChat): { status: 409 | 503; error: string; conversationId?: string } | null {
  switch (c.estado) {
    case "guardado":
      return { status: 409, error: "Ese mensaje ya está guardado: abrí el chat en vez de reprocesarlo.", conversationId: c.conversationId };
    case "guardado_sin_enlace":
      return { status: 409, error: "Ese mensaje ya está guardado: reprocesarlo no cambia nada. Descartalo si ya lo revisaste." };
    case "sin_comprobar":
      return { status: 503, error: "No se pudo comprobar si el mensaje ya está en un chat. Volvé a probar en un rato." };
    default:
      return null;
  }
}

/** Nota que queda en el retenido cuando se reprocesa uno sin firma. */
export function notaReprocesoSinFirma(nota: string | null): string {
  const base = `Reprocesado sin firma de Meta, con confirmación «${CONFIRMAR_SIN_FIRMA}».`;
  return nota ? `${base} ${nota}` : base;
}
