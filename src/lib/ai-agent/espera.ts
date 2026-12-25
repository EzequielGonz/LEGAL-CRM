import { TEXTO_PEDIDO_TEXTO } from "@/lib/fuente";

/** Lo mínimo de un mensaje para saber si alguien sigue esperando. */
export interface MensajeDelChat {
  direction: string;
  sender_type?: string | null;
  body?: string | null;
  created_at: string;
  message_type?: string | null;
  audio_texto_estado?: string | null;
}

const TIPOS_LEGIBLES = ["text", "button", "interactive"];

/** ¿El bot puede leer el mensaje? Un audio, solo si ya está pasado a texto (igual que al recibirlo). Pura. */
export function rescatable(m: { message_type?: string | null; audio_texto_estado?: string | null }): boolean {
  const tipo = m.message_type ?? "text";
  return TIPOS_LEGIBLES.includes(tipo) || (tipo === "audio" && m.audio_texto_estado === "hecha");
}

/**
 * Lo que no contesta ni pregunta nada (25/12): un sticker, una reacción o una foto no tienen turno propio, y el pedido
 * automático de que lo escriba no responde la consulta. Con eso al final del chat, lo de antes sigue esperando. Pura.
 */
export function noCambiaLaEspera(m: MensajeDelChat): boolean {
  return m.direction === "entrante" ? !rescatable(m) : m.body === TEXTO_PEDIDO_TEXTO;
}

/** El último mensaje que cuenta, de más nuevo a más viejo. Pura. */
export function ultimoQueCuenta<T extends MensajeDelChat>(delMasNuevo: T[]): T | null {
  return delMasNuevo.find((m) => !noCambiaLaEspera(m)) ?? null;
}

/** Cuántos mensajes se miran hacia atrás: una tanda de fotos o stickers no llega a tanto. */
export const MIRAR_ATRAS = 20;
