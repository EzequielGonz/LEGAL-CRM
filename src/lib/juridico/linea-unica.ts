/**
 * Jurídico con una sola línea y un solo bot (orden del dueño, 27/11; plan A4, 05/12). Pura.
 *
 * Penal deja de ser una línea, un canal y un bot aparte: todo lo de Jurídico entra y sale por Civil.
 * - Lo viejo marcado «penal» (contactos, chats, bases) se sigue viendo dentro de Jurídico: el valor
 *   queda en la base y en el tipo `Area`, pero ya no se ofrece para elegir ni se crea nada nuevo con él.
 * - «Penal» sigue existiendo como TEMA de consulta (tipo de consulta, conocimiento, laboratorio):
 *   eso no es una línea y no se toca acá.
 * - Nada se borra: la línea, el agente, los canales y los horarios de Penal se archivan con motivo
 *   (migración 0666).
 */
import type { Area } from "@/lib/supabase/database.types";

/** El área que usa hoy Jurídico para todo lo nuevo. */
export const AREA_JURIDICO: Area = "civil";

/** Áreas que quedaron archivadas: se leen (datos viejos) pero no se ofrecen ni se crean. */
export const AREAS_ARCHIVADAS: readonly string[] = ["penal"];

export const MOTIVO_PENAL_ARCHIVADO = "27/11: Penal unificado en Civil (una sola línea y un solo bot de Jurídico)";

export function esAreaArchivada(area: string | null | undefined): boolean {
  return AREAS_ARCHIVADAS.includes(String(area ?? ""));
}

/** Área con la que se crea o se responde hoy: lo que llegue como «penal» pasa a Civil. */
export function areaVigente<T extends string>(area: T): T | "civil" {
  return esAreaArchivada(area) ? "civil" : area;
}

/** De una lista de áreas (para leer), las que se ofrecen para elegir: sin las archivadas. */
export function areasParaElegir<T extends string>(areas: readonly T[]): T[] {
  return areas.filter((a) => !esAreaArchivada(a));
}

/** ¿La conexión o la línea es la de Penal (archivada)? Por nombre de la conexión o rótulo. */
export function esLineaPenal(l: { area?: string | null; label?: string | null; credential_key?: string | null }): boolean {
  return (
    esAreaArchivada(l.area) ||
    /(^|_)PENAL(_|$)/.test(String(l.credential_key ?? "").toUpperCase()) ||
    /^\s*penal\b/i.test(String(l.label ?? ""))
  );
}

/** ¿El texto de una consulta habla de un tema penal? Solo como tema: el área sigue siendo Civil. */
export function temaPenal(texto: string | null | undefined): boolean {
  return /penal/i.test(String(texto ?? ""));
}

// ---------------------------------------------------------------------
// Mensajes que llegan al número de Penal (archivado) · revisión de Ingeniería del 06/12

/** Marca que deja el webhook en el mensaje (`metadata.llego_por_linea_archivada`). */
export const MARCA_LINEA_ARCHIVADA = "llego_por_linea_archivada";

export interface DecisionLineaArchivada {
  responder: false;
  motivo: "linea_archivada";
  /** Nota corta para la atención humana (sin datos de la persona). */
  nota: string;
  /** Aviso del panel (sin datos de la persona). */
  aviso: string;
}

/**
 * ¿El bot contesta un mensaje que llegó por una línea archivada? Nunca. La ventana de 24 h de Meta es por número
 * de la empresa: la persona le escribió al número de Penal, así que el de Civil no tiene ventana abierta con ella y
 * la respuesta libre del bot fallaría (error de reenganche) o le llegaría desde un número que no conoce. El mensaje
 * se guarda en Civil y queda para una persona.
 */
export function decidirLineaArchivada(metadata: Record<string, unknown> | null | undefined): DecisionLineaArchivada | null {
  const linea = metadata?.[MARCA_LINEA_ARCHIVADA];
  if (typeof linea !== "string" || !esAreaArchivada(linea)) return null;
  return {
    responder: false,
    motivo: "linea_archivada",
    nota: "Llegó al número de Penal (archivado)",
    aviso:
      "Llegó un mensaje al número de Penal (archivado). El bot no contesta: desde el número de Civil la respuesta no le llegaría. Lo atiende una persona. Conviene desconectar o redirigir ese número en Meta.",
  };
}

// ---------------------------------------------------------------------
// Líneas archivadas: no se reactivan ni se crean (revisión de Ingeniería de plantillas-arreglos, 06/12)

/** Áreas que se ofrecen para crear una línea nueva en un perfil: sin las archivadas. */
export function areasParaLineaNueva<T extends string>(areasDelPerfil: readonly T[]): T[] {
  return areasParaElegir(areasDelPerfil);
}

/**
 * ¿Se puede pedir `active = true` sobre esta línea? Una línea archivada (Penal, 0666) no vuelve a
 * activarse desde el panel: quedaría habilitada para campañas y se mandarían mensajes reales desde
 * un número archivado. Devuelve el motivo del bloqueo o null si se puede.
 */
export function bloqueoReactivarLinea(
  linea: { archived_at?: string | null; archived_reason?: string | null } | null | undefined,
  pideActivar: boolean,
): string | null {
  if (!pideActivar || !linea?.archived_at) return null;
  const motivo = String(linea.archived_reason ?? "").trim();
  return `Esta línea está archivada${motivo ? ` (${motivo})` : ""}: no se puede volver a activar desde el panel.`;
}
