import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Fotos, videos y PDF salientes (22/10; PDF 01/11): desde el chat y junto al presupuesto.
 * Se suben al depósito privado con un enlace firmado de un solo uso y Meta
 * los descarga con un enlace firmado temporal.
 */
export const BUCKET_SALIENTES = "chat-salientes";
/** Los presupuestos que carga el equipo. */
export const BUCKET_PRESUPUESTOS = "presupuestos";
/** Límites de WhatsApp: imágenes 5 MB, videos 16 MB. */
export const MAX_IMAGEN = 5 * 1024 * 1024;
export const MAX_VIDEO = 16 * 1024 * 1024;
/** PDF: WhatsApp admite hasta 100 MB, pero el depósito `chat-salientes` topa en 16 MB. */
export const MAX_DOCUMENTO = 16 * 1024 * 1024;

const EXT: Record<string, "image" | "video"> = { jpg: "image", jpeg: "image", png: "image", webp: "image", mp4: "video", "3gp": "video", mov: "video" };

/** Tipo de medio según el nombre del archivo (null si no se admite). Pura. No incluye PDF (ver tipoAdjunto). */
export function tipoMedio(nombre: string): "image" | "video" | null {
  const ext = (nombre.split(".").pop() ?? "").toLowerCase();
  return EXT[ext] ?? null;
}

/** Como tipoMedio, pero también admite PDF (se envía como documento de WhatsApp). Pura. */
export function tipoAdjunto(nombre: string): "image" | "video" | "document" | null {
  const ext = (nombre.split(".").pop() ?? "").toLowerCase();
  if (ext === "pdf") return "document";
  return EXT[ext] ?? null;
}

export const TEXTO_FORMATO_META = "WhatsApp oficial no acepta fotos WEBP ni videos MOV. Guardala como JPG o PNG, o el video como MP4, y volvé a adjuntar. No se envió nada.";

/** La línea oficial (Meta) rechaza WEBP y MOV después de aceptar el pedido: se avisa antes de subir (25/12). Pura. */
export function admitidoPorMeta(nombre: string): boolean {
  return !/\.(webp|mov)$/i.test(nombre.trim());
}

export async function urlSubidaSaliente(prefijo: string, nombre: string, bucket = BUCKET_SALIENTES) {
  if (!tipoAdjunto(nombre)) throw new Error("Formato no admitido: subí una foto (JPG, PNG o WEBP), un video (MP4) o un PDF.");
  const ext = (nombre.split(".").pop() ?? "").toLowerCase();
  const path = `${prefijo}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { data, error } = await createAdminClient().storage.from(bucket).createSignedUploadUrl(path);
  if (error || !data) throw new Error(`No se pudo preparar la subida: ${error?.message ?? "sin enlace"}`);
  return { path, token: (data as any).token as string, bucket };
}

export async function enlaceFirmado(path: string, bucket = BUCKET_SALIENTES) {
  const { data, error } = await createAdminClient().storage.from(bucket).createSignedUrl(path, 3600);
  if (error || !data?.signedUrl) throw new Error("No se pudo abrir el archivo subido.");
  return data.signedUrl;
}
