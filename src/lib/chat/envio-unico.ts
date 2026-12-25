/**
 * Que un mensaje a mano no salga dos veces (25/12, plano 04 · 3.7). Puro: lo usan el editor y el servidor.
 *
 * El editor crea una clave por intento y la guarda con el borrador. El servidor la reserva antes de enviar
 * (`envio-unico-servidor.ts`), y acá se decide qué hacer cuando la clave ya estaba.
 */

/** Un intento de envío: la clave y a qué mensaje corresponde. */
export interface Intento {
  clave: string;
  firma: string;
}

type ArchivoDelIntento = Pick<File, "name" | "size" | "lastModified">;

/** Identifica lo que se manda. Los espacios de los costados no hacen otro mensaje. */
export function firmaDelEnvio(texto: string, archivo: ArchivoDelIntento | null): string {
  return JSON.stringify([texto.trim(), ...(archivo ? [archivo.name, archivo.size, archivo.lastModified] : [])]);
}

/** El mismo texto con el mismo adjunto sigue con su clave; si cambió algo, es otro intento. */
export function intentoPara(previo: Intento | null, firma: string, crearClave: () => string = () => crypto.randomUUID()): Intento {
  return previo?.firma === firma ? previo : { clave: crearClave(), firma };
}

/** La misma medida que acepta la base (0734). */
export function esClaveDeEnvio(v: unknown): v is string {
  return typeof v === "string" && /^[\w-]{16,80}$/.test(v);
}

export type EstadoEnvio = "reservado" | "enviado" | "no_salio" | "dudoso";

/** Pasado este tiempo, un «reservado» ya no está saliendo: la función se cortó y no se sabe si salió. */
export const RESERVA_VIGENTE_MS = 2 * 60_000;

/** Qué hacer con una clave que ya existe. Solo «reintentar» puede terminar en un envío. */
export type DecisionClave = "ya_enviado" | "en_curso" | "reintentar" | "dudoso";

export function decidirConClave(fila: { estado: string; actualizado_at: string }, ahora: Date): DecisionClave {
  if (fila.estado === "enviado") return "ya_enviado";
  if (fila.estado === "no_salio") return "reintentar";
  if (fila.estado === "reservado" && ahora.getTime() - Date.parse(fila.actualizado_at) < RESERVA_VIGENTE_MS) return "en_curso";
  // «dudoso», una reserva vieja, una hora ilegible o un estado que no se conoce: ante la duda no se manda.
  return "dudoso";
}

export const TEXTO_YA_ENVIADO = "Ese mensaje ya había salido: no se mandó otra vez.";
export const TEXTO_EN_CURSO = "Se está enviando. Esperá unos segundos y mirá el chat.";
export const TEXTO_DUDOSO = "No sabemos si salió. Mirá el chat antes de mandarlo de nuevo.";
