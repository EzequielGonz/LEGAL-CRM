/**
 * Adjuntos del chat de Claude (imágenes y PDF), 11/12. Pura.
 *
 * Viajan como bloques `image` y `document` en base64. El límite es claro y
 * chico a propósito: Vercel corta los pedidos de más de 4,5 MB y el base64 pesa
 * un tercio más, así que el tope por mensaje es de 3 MB de archivos. La pantalla
 * achica las fotos grandes antes de mandarlas.
 */

export const TIPOS_IMAGEN = ["image/jpeg", "image/png", "image/gif", "image/webp"] as const;
export const TIPO_PDF = "application/pdf";
/** Texto plano: Word, Excel, CSV y Markdown llegan convertidos a texto desde la pantalla (12/12). */
export const TIPO_TEXTO = "text/plain";
export const MAX_ADJUNTOS = 5;
/** Tope de archivos por mensaje, ya decodificados (3 MB). */
export const MAX_BYTES_ADJUNTOS = 3 * 1024 * 1024;
/** Cuántos adjuntos viejos se vuelven a mandar con el historial (los más nuevos). */
export const MAX_ADJUNTOS_EN_HISTORIAL = 6;
export const TEXTO_LIMITE_ADJUNTOS = "Hasta 5 archivos y 3 MB en total por mensaje: imágenes (JPG, PNG, GIF, WebP), PDF, Word, Excel, CSV y texto.";

export interface AdjuntoDatos {
  nombre: string;
  tipo: string;
  /** Base64 sin el prefijo `data:`. */
  datos: string;
}
export interface AdjuntoMeta {
  nombre: string;
  tipo: string;
  bytes: number;
}

const esImagen = (t: string) => (TIPOS_IMAGEN as readonly string[]).includes(t);

/** Bytes que pesa un base64 ya limpio. Pura. */
export function bytesDeBase64(b64: string): number {
  const relleno = b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((b64.length * 3) / 4) - relleno);
}

export function limpiarNombre(n: unknown): string {
  const s = typeof n === "string" ? n.replace(/[\u0000-\u001f<>"\\/]+/g, " ").replace(/\s+/g, " ").trim() : "";
  return (s || "adjunto").slice(0, 80);
}

export function formatoTamano(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function metaDeAdjuntos(a: AdjuntoDatos[]): AdjuntoMeta[] {
  return a.map((x) => ({ nombre: x.nombre, tipo: x.tipo, bytes: bytesDeBase64(x.datos) }));
}

/**
 * Valida lo que llega del navegador. Los tipos que el modelo no acepta se
 * rechazan con un texto claro (nunca se manda algo que daría 400). Pura.
 */
export function validarAdjuntos(v: unknown, acepta: { imagenes: boolean; pdf: boolean }): { ok: true; adjuntos: AdjuntoDatos[] } | { ok: false; error: string } {
  if (v === undefined || v === null) return { ok: true, adjuntos: [] };
  if (!Array.isArray(v)) return { ok: false, error: "Los adjuntos no son válidos." };
  if (v.length > MAX_ADJUNTOS) return { ok: false, error: `Podés adjuntar hasta ${MAX_ADJUNTOS} archivos por mensaje.` };
  const out: AdjuntoDatos[] = [];
  let total = 0;
  for (const x of v) {
    const tipo = typeof x?.tipo === "string" ? x.tipo.toLowerCase() : "";
    const nombre = limpiarNombre(x?.nombre);
    if (!esImagen(tipo) && tipo !== TIPO_PDF && tipo !== TIPO_TEXTO) return { ok: false, error: `«${nombre}»: solo se pueden adjuntar imágenes (JPG, PNG, GIF, WebP), PDF, Word, Excel, CSV y texto.` };
    if (esImagen(tipo) && !acepta.imagenes) return { ok: false, error: "Este modelo no lee imágenes. Elegí otro para adjuntarlas." };
    if (tipo === TIPO_PDF && !acepta.pdf) return { ok: false, error: "Este modelo no lee PDF. Elegí otro para adjuntarlos." };
    const datos = typeof x?.datos === "string" ? x.datos.replace(/^data:[^,]*,/, "").replace(/\s+/g, "") : "";
    if (!datos || !/^[A-Za-z0-9+/]+={0,2}$/.test(datos)) return { ok: false, error: `«${nombre}» no se pudo leer.` };
    total += bytesDeBase64(datos);
    if (total > MAX_BYTES_ADJUNTOS) return { ok: false, error: `Los archivos pesan demasiado: el máximo es ${formatoTamano(MAX_BYTES_ADJUNTOS)} por mensaje.` };
    out.push({ nombre, tipo, datos });
  }
  return { ok: true, adjuntos: out };
}

/** Bloques de la API para los adjuntos (primero los archivos, después el texto). Pura. */
export function bloquesDeAdjuntos(a: AdjuntoDatos[]): Record<string, unknown>[] {
  return a.map((x) =>
    x.tipo === TIPO_PDF
      ? { type: "document", source: { type: "base64", media_type: TIPO_PDF, data: x.datos } }
      : x.tipo === TIPO_TEXTO
        ? { type: "document", source: { type: "text", media_type: TIPO_TEXTO, data: textoDeBase64(x.datos) || "(archivo vacío)" }, title: x.nombre }
        : { type: "image", source: { type: "base64", media_type: x.tipo, data: x.datos } }
  );
}

/** Decodifica base64 a texto UTF-8 (sirve en el servidor y en el navegador). Pura. */
export function textoDeBase64(b64: string): string {
  try {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder("utf-8").decode(bytes);
  } catch {
    return "";
  }
}

/** Codifica texto UTF-8 a base64 (para mandar un Word o Excel ya convertido). Pura. */
export function base64DeTexto(t: string): string {
  const bytes = new TextEncoder().encode(t);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
