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
  /** Se mandó y no se sabe si salió. */
  enDuda?: boolean;
  /** Hora del último mensaje que se veía al mandarlo: si llegó, es posterior. */
  despuesDe?: string;
}

type ArchivoDelIntento = Pick<File, "name" | "size">;

/**
 * Identifica lo que se manda. Los espacios de los costados no hacen otro mensaje, y la fecha del archivo tampoco: el
 * celular le pone la del momento en que se elige, y la misma foto elegida después de recargar parecería otra.
 */
export function firmaDelEnvio(texto: string, archivo: ArchivoDelIntento | null): string {
  return JSON.stringify([texto.trim(), ...(archivo ? [archivo.name, archivo.size] : [])]);
}

/** El mismo texto con el mismo adjunto sigue con su clave; si cambió algo, es otro intento. */
export function intentoPara(previo: Intento | null, firma: string, crearClave: () => string = () => crypto.randomUUID()): Intento {
  return previo?.firma === firma ? previo : { clave: crearClave(), firma };
}

function partesDe(firma: string): { texto: string; adjunto: string | null } {
  try {
    const [texto, adjunto] = JSON.parse(firma) as unknown[];
    return { texto: typeof texto === "string" ? texto : "", adjunto: typeof adjunto === "string" ? adjunto : null };
  } catch {
    return { texto: "", adjunto: null };
  }
}

/** El nombre del archivo que llevaba el intento, si llevaba. */
export const adjuntoDelIntento = (intento: Intento): string | null => partesDe(intento.firma).adjunto;

/** ¿El mensaje de ese intento ya está en el chat? Con adjunto, el cuerpo guardado es «[Foto: nombre] texto». */
export function llegoElIntento(intento: Intento, mensajes: { direction: string; sender_type: string; body: string | null; created_at: string }[]): boolean {
  const { texto, adjunto } = partesDe(intento.firma);
  if (!texto && !adjunto) return false;
  return mensajes.some((m) => {
    if (m.direction !== "saliente" || m.sender_type !== "admin") return false;
    if (intento.despuesDe && !(Date.parse(m.created_at) > Date.parse(intento.despuesDe))) return false;
    const cuerpo = (m.body ?? "").trim();
    return adjunto ? cuerpo.startsWith("[") && cuerpo.endsWith(`: ${adjunto.slice(0, 200)}]${texto ? ` ${texto}` : ""}`) : cuerpo === texto;
  });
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
