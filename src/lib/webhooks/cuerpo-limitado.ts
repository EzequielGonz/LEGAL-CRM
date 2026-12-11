/**
 * 11/12 (auditoría B, C5 y C6): lo que llega sin firma válida (o para una
 * línea que no existe) lo puede mandar cualquiera desde afuera. Se guarda
 * para revisar, pero como máximo unos pocos KB: si es más grande queda
 * recortado y marcado, así nadie puede llenar la base con un POST anónimo.
 * Funciones puras.
 */

/** Tope de lo que se guarda de un cuerpo sin firma válida. */
export const LIMITE_CUERPO_SIN_FIRMA_BYTES = 4 * 1024;

/** Forma con la que queda guardado un cuerpo que pasó el tope. */
export interface CuerpoRecortado {
  __recortado: true;
  /** Tamaño del cuerpo original, en bytes (JSON). */
  bytes_originales: number;
  /** Comienzo del cuerpo original, como texto, hasta el tope. */
  extracto: string;
  aviso: string;
}

export const AVISO_RECORTADO = "Llegó sin firma válida y era más grande que el tope: se guardó solo el comienzo, recortado.";

/** El cuerpo como texto JSON (si no se puede pasar a JSON, su texto). */
function comoTexto(payload: unknown): string {
  if (typeof payload === "string") return payload;
  try {
    return JSON.stringify(payload) ?? "";
  } catch {
    return String(payload);
  }
}

/** Tamaño en bytes del cuerpo tal como se guardaría. */
export function bytesDelCuerpo(payload: unknown): number {
  return Buffer.byteLength(comoTexto(payload), "utf8");
}

/** Corta un texto a `max` bytes sin dejar un carácter partido al final. */
export function cortarABytes(texto: string, max: number): string {
  const buf = Buffer.from(texto, "utf8");
  if (buf.byteLength <= max) return texto;
  return buf.subarray(0, Math.max(0, max)).toString("utf8").replace(/�+$/, "");
}

/**
 * Lo que se guarda de un cuerpo sin firma válida: el mismo cuerpo si entra en
 * el tope, o un extracto marcado como recortado si no.
 */
export function limitarCuerpoSinFirma(payload: unknown, limite = LIMITE_CUERPO_SIN_FIRMA_BYTES): unknown {
  const texto = comoTexto(payload);
  const bytes = Buffer.byteLength(texto, "utf8");
  if (bytes <= limite) return payload ?? null;
  // El extracto deja lugar para la marca: la fila entera queda en el orden del tope.
  const recortado: CuerpoRecortado = { __recortado: true, bytes_originales: bytes, extracto: cortarABytes(texto, Math.max(256, limite - 512)), aviso: AVISO_RECORTADO };
  return recortado;
}

/** ¿Este cuerpo guardado es un extracto recortado (y no el original)? */
export function estaRecortado(payload: unknown): payload is CuerpoRecortado {
  return !!payload && typeof payload === "object" && (payload as any).__recortado === true;
}

/**
 * 11/12 noche: además del tamaño, la cantidad. Cuerpos sin firma que se
 * guardan por hora en cada tabla (retenidos o eventos de Wasender); pasado
 * eso, solo se cuenta en el registro del servidor, sin guardar el cuerpo.
 */
export const MAXIMO_SIN_FIRMA_POR_HORA = 120;

/**
 * ¿Se guarda otro cuerpo sin firma? Si no se pudo contar (null), sí: ya va
 * recortado a 4 KB y no se pierde lo que quizás sea un aviso legítimo. Pura.
 */
export function debeGuardarSinFirma(cantidadUltimaHora: number | null | undefined, limite: number = MAXIMO_SIN_FIRMA_POR_HORA): boolean {
  if (cantidadUltimaHora === null || cantidadUltimaHora === undefined || !Number.isFinite(cantidadUltimaHora)) return true;
  return cantidadUltimaHora < limite;
}
