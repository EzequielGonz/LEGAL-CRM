import { kindFromMetaType } from "@/lib/adjuntos/modelo";

/** Qué se puede abrir de cada mensaje en el hilo del chat (25/12). Puro. */

interface MensajeConArchivo {
  direction: string;
  message_type?: string | null;
  metadata?: unknown;
}

const TIPOS_DE_ARCHIVO = new Set(["audio", "image", "video", "document", "sticker", "file"]);
const datos = (m: MensajeConArchivo) => (m.metadata && typeof m.metadata === "object" ? m.metadata : {}) as Record<string, unknown>;

/** Cuántos archivos se pueden abrir (Instagram y Facebook pueden traer varios). 0 si no hay ninguno guardado. */
export function archivosDelMensaje(m: MensajeConArchivo): number {
  if (!m.message_type || !TIPOS_DE_ARCHIVO.has(m.message_type)) return 0;
  const md = datos(m);
  // Lo que mandó el equipo: desde el panel queda la ruta del archivo; desde el celular, la marca de que se guardó.
  if (m.direction === "saliente") return typeof md.saliente_path === "string" || md.con_archivo === true ? 1 : 0;
  return Array.isArray(md.attachments) && md.attachments.length > 1 ? Math.min(md.attachments.length, 10) : 1;
}

/** Publicaciones, reels e historias que la persona compartió por Instagram o Facebook: no son un archivo, son un enlace. */
export function publicacionesCompartidas(m: MensajeConArchivo): { url: string; texto: string }[] {
  const lista = datos(m).attachments;
  if (!Array.isArray(lista)) return [];
  return lista.slice(0, 10).flatMap((a) => {
    const url = a?.payload?.url;
    if (kindFromMetaType(a?.type) || typeof url !== "string" || !/^https:\/\//i.test(url)) return [];
    return [{ url, texto: a.type === "story_mention" ? "Ver historia" : "Ver publicación" }];
  });
}
