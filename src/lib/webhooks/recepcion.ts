import { FallaDeBase, type ErrorBase } from "@/lib/base/resultado";
import { esRespuestaVacia } from "@/lib/webhooks/motivo-vacio";

/** Canales que entran por un webhook: si la base falla, el evento tiene que poder volver a entrar. */
const CANALES_CON_REINTENTO = new Set(["whatsapp", "instagram", "facebook"]);

/** Solo se repiten lecturas previas al guardado, nunca envíos ni escrituras. */
export async function leerAntesDeGuardar<T extends { error: unknown; status: number }>(
  consulta: () => PromiseLike<T>,
  canal: string | undefined,
): Promise<T> {
  const r = await consulta();
  // El cliente de Supabase ya reintenta errores de red, 503 y 520.
  if (!canal || !CANALES_CON_REINTENTO.has(canal) || !r.error || ![408, 500, 502, 504].includes(r.status)) return r;
  await new Promise((resolve) => setTimeout(resolve, 200));
  return consulta();
}

/**
 * Error de la base con su tipo: `FallaDeBase` si puede andar en un rato (corte, vencimiento, sin conexión), que es
 * lo que permite pedir el reintento; un error común si repetir lo mismo no lo arregla (dato inválido, columna o
 * tabla que falta, permiso). Pura.
 */
export function errorDeBase(contexto: string, error: NonNullable<ErrorBase>): Error {
  if (/^(22|23|42|PGRST[12])/.test(error.code ?? "")) return new Error(`${contexto}: ${error.message ?? "error de la base"}`);
  return new FallaDeBase(contexto, error);
}

/** El agente ya registra la falla del modelo para rescate. El mensaje sí llegó. */
export async function turnoTrasGuardar(canal: string | undefined, turno: () => Promise<unknown>): Promise<void> {
  try {
    await turno();
  } catch (e) {
    if (canal !== "whatsapp" || !esRespuestaVacia(e)) throw e;
    console.warn(`[WhatsApp] Entrante guardado. Turno vacío registrado para seguimiento. ${e.message}`);
  }
}
