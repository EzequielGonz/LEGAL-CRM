/**
 * Lo que el motor mira de cada persona antes de enviar, en una función pura (25/12, CAMP-11). La usa el motor al
 * tomar un destinatario y sirve igual para una vista previa: el mismo cálculo en los dos lados. No lee ni escribe.
 */
import { TEXTO_TOPE, topeAlcanzado } from "@/lib/contacto/tope";
import { detencionSinVerificar, type ContactBlock } from "@/lib/detention";

export type GrupoPrevio = "puede_salir" | "detenido" | "tope" | "sin_telefono" | "sin_verificar";

export type DecisionPrevia =
  | { grupo: "puede_salir"; telefono: string }
  /** Cierre con un motivo comprobado. */
  | { grupo: "detenido" | "tope" | "sin_telefono"; estado: "opt_out" | "fallo"; motivo: string; detalle: string }
  /** No se pudo leer algo: nunca se cierra por esto. `que` dice qué faltó leer. */
  | { grupo: "sin_verificar"; que: string };

export const QUE_DETENCION = "si la persona está detenida";
export const QUE_TOPE = "cuántos mensajes automáticos recibió";
export const QUE_RESERVA = "si otra campaña ya tomó el teléfono";
export const QUE_ANALISIS = "el análisis del negocio";

/** `automaticos`: automáticos sin respuesta de la persona; null = no se pudo leer. */
export function decidirAntesDeEnviar(d: { detencion: ContactBlock | null; automaticos: number | null; telefono: string | null }): DecisionPrevia {
  if (detencionSinVerificar(d.detencion)) return { grupo: "sin_verificar", que: QUE_DETENCION };
  if (d.detencion) return { grupo: "detenido", estado: "opt_out", motivo: `Detenido: ${d.detencion.label}`, detalle: `Contacto detenido (${d.detencion.label}), no se envió` };
  if (d.automaticos === null) return { grupo: "sin_verificar", que: QUE_TOPE };
  if (topeAlcanzado(d.automaticos)) return { grupo: "tope", estado: "fallo", motivo: `Tope por persona: ${TEXTO_TOPE}`, detalle: TEXTO_TOPE };
  if (!d.telefono) return { grupo: "sin_telefono", estado: "fallo", motivo: "Sin teléfono", detalle: "Contacto sin teléfono" };
  return { grupo: "puede_salir", telefono: d.telefono };
}
