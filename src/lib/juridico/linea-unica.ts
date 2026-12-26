/**
 * Jurídico: una sola línea de Meta, sin unificar Penal en la base. Pura.
 *
 * Historia:
 * - 27/11 (plan A4, 05/12): se pensó unir Penal a Civil (una línea, un bot, Penal archivado en la base con la
 *   migración 0666).
 * - 10/12 (orden 18 del dueño, reemplaza la anterior): en Meta queda una sola línea, la de Civil, y su agente
 *   responde también lo penal. **Penal NO se unifica ni se archiva en la base** y la 0666 no se aplica.
 *
 * Qué queda de cada idea:
 * - La LÍNEA de Meta de Penal está en desuso: lo que llegue por su número, su página o su cuenta entra en Civil
 *   (`areaDeEntradaMeta`), el bot no le contesta por ahí (`decidirLineaArchivada`) y su conexión no se ofrece
 *   para plantillas ni para asignar.
 * - El ÁREA Penal sigue viva: sus datos, su vista, su agente, sus horarios, sus bases y sus filtros se ven y se
 *   usan como antes (`AREAS_ARCHIVADAS` vacío; `areasParaElegir` no saca nada).
 * - «Penal» como TEMA de consulta: lo atiende el agente de Civil y lo marca como penal (ver `rama-penal.ts`).
 */
import type { Area } from "@/lib/supabase/database.types";

/** El área que usa hoy Jurídico para lo que entra por Meta (su única línea). */
export const AREA_JURIDICO: Area = "civil";

/** 10/12 (orden 18): ninguna área está archivada. Penal se ve y se usa; solo su línea de Meta quedó sin uso. */
export const AREAS_ARCHIVADAS: readonly string[] = [];

/** Áreas cuya línea de Meta ya no se usa (orden 18, 10/12): lo que llegue por ellas entra en Civil. */
export const LINEAS_META_EN_DESUSO: readonly string[] = ["penal"];

export function esAreaArchivada(area: string | null | undefined): boolean {
  return AREAS_ARCHIVADAS.includes(String(area ?? ""));
}

/** ¿La línea de Meta de esta área está en desuso? (Penal, orden 18). */
export function esLineaMetaEnDesuso(area: string | null | undefined): boolean {
  return LINEAS_META_EN_DESUSO.includes(String(area ?? ""));
}

/**
 * Área con la que se atiende lo que entra por Meta (WhatsApp, Facebook, Instagram, landing): lo que llega por la
 * línea de Penal (en desuso) lo atiende Civil, que sabe también lo penal. Solo para la entrada por Meta: los datos
 * que se cargan a mano (bases, estudios, agentes, horarios) conservan el área que se eligió.
 */
export function areaDeEntradaMeta<T extends string>(area: T): T | "civil" {
  return esLineaMetaEnDesuso(area) ? "civil" : area;
}

/** De una lista de áreas (para leer), las que se ofrecen para elegir. 10/12: todas (Penal incluida). */
export function areasParaElegir<T extends string>(areas: readonly T[]): T[] {
  return areas.filter((a) => !esAreaArchivada(a));
}

/** ¿La conexión o la línea es la de Penal (línea de Meta en desuso)? Por nombre de la conexión o rótulo. */
export function esLineaPenal(l: { area?: string | null; label?: string | null; credential_key?: string | null }): boolean {
  return (
    esLineaMetaEnDesuso(l.area) ||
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
  if (typeof linea !== "string" || !esLineaMetaEnDesuso(linea)) return null;
  return {
    responder: false,
    motivo: "linea_archivada",
    nota: "Llegó al número de Penal (línea de Meta sin uso)",
    aviso:
      "Llegó un mensaje al número de Penal (línea de Meta sin uso desde el 10/12). El bot no contesta: desde el número de Civil la respuesta no le llegaría. Lo atiende una persona. Conviene desconectar o redirigir ese número en Meta.",
  };
}

// ---------------------------------------------------------------------
// Líneas archivadas: no se reactivan (revisión de Ingeniería de plantillas-arreglos, 06/12)

/** Áreas que se ofrecen para crear una línea nueva en un perfil. 10/12: todas (Penal incluida). */
export function areasParaLineaNueva<T extends string>(areasDelPerfil: readonly T[]): T[] {
  return areasParaElegir(areasDelPerfil);
}

/**
 * ¿Se puede pedir `active = true` sobre esta línea? Una línea con fecha de archivo (columna que agregaba la 0666,
 * que no se aplica: hoy ninguna la tiene) no vuelve a activarse desde el panel: quedaría habilitada para campañas y se mandarían mensajes reales desde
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
