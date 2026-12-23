import { ERROR_RESPUESTA_VACIA } from "@/lib/ai-agent/respuesta-vacia";

/** Solo se repiten lecturas previas al guardado, nunca envíos ni escrituras. */
export async function leerAntesDeGuardar<T extends { error: unknown; status: number }>(
  consulta: () => PromiseLike<T>,
  canal: string | undefined,
): Promise<T> {
  const r = await consulta();
  // El cliente de Supabase ya reintenta errores de red, 503 y 520.
  if (canal !== "whatsapp" || !r.error || ![408, 500, 502, 504].includes(r.status)) return r;
  await new Promise((resolve) => setTimeout(resolve, 200));
  return consulta();
}

/** El agente ya registra la falla del modelo para rescate. El mensaje sí llegó. */
export async function turnoTrasGuardar(canal: string | undefined, turno: () => Promise<unknown>): Promise<void> {
  try {
    await turno();
  } catch (e) {
    if (canal !== "whatsapp" || !(e instanceof Error) || e.message !== ERROR_RESPUESTA_VACIA) throw e;
    console.warn("[WhatsApp] Entrante guardado. Turno vacío registrado para seguimiento.");
  }
}
