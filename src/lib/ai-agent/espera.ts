import { TEXTO_PEDIDO_TEXTO } from "@/lib/fuente";

/** Lo mínimo de un mensaje para saber si alguien sigue esperando. */
export interface MensajeDelChat {
  direction: string;
  sender_type?: string | null;
  body?: string | null;
  created_at: string;
  message_type?: string | null;
  audio_texto_estado?: string | null;
  /** Lo que la persona escribió junto a una foto, un video o un documento. */
  epigrafe?: string | null;
  metadata?: unknown;
}

/** Lo que se lee de `messages` para estas reglas (el texto de una foto, sin traer todo el metadata). */
export const COLUMNAS_DE_ESPERA = "direction, sender_type, body, created_at, message_type, audio_texto_estado, epigrafe:metadata->>epigrafe";

const TIPOS_LEGIBLES = ["text", "button", "interactive"];

type Legible = Pick<MensajeDelChat, "message_type" | "audio_texto_estado" | "epigrafe" | "metadata">;
const textoDeLaFoto = (m: Legible) => String(m.epigrafe ?? (m.metadata as { epigrafe?: unknown } | null | undefined)?.epigrafe ?? "").trim();

/** ¿El bot puede leer el mensaje? Un audio, solo si ya está pasado a texto; una foto, si trae algo escrito (igual que al recibirlo). Pura. */
export function rescatable(m: Legible): boolean {
  const tipo = m.message_type ?? "text";
  return TIPOS_LEGIBLES.includes(tipo) || (tipo === "audio" && m.audio_texto_estado === "hecha") || !!textoDeLaFoto(m);
}

/**
 * Lo que no contesta ni pregunta nada (25/12): un sticker, una reacción o una foto sola no tienen turno propio, y el pedido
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

/** Un sticker o una reacción no dicen nada. Una foto sola sí puede decir algo: la tiene que ver una persona. Pura. */
export function sinContenido(m: { message_type?: string | null }): boolean {
  return m.message_type === "sticker" || m.message_type === "reaction";
}

/** Dos mensajes con más tiempo que esto entre uno y otro ya no son la misma idea. */
const MISMA_TANDA_MS = 60 * 60_000;

/**
 * Lo que la persona escribió seguido al final del chat, de más viejo a más nuevo (25/12): «no me escriban más» y, en otro
 * mensaje, «gracias». Pura.
 */
export function tandaDeLaPersona<T extends MensajeDelChat>(ordenados: T[]): T[] {
  const tanda: T[] = [];
  for (const m of [...ordenados].reverse()) {
    if (m.direction === "entrante" ? sinContenido(m) : noCambiaLaEspera(m)) continue;
    if (m.direction !== "entrante" || (tanda.length && Date.parse(tanda[0].created_at) - Date.parse(m.created_at) > MISMA_TANDA_MS)) break;
    tanda.unshift(m);
  }
  return tanda;
}
