/**
 * Definición única de «mensajes retenidos» (22/11, hallazgos 15 §3 ítems 2 y 7; pendiente 15d y 15f).
 *
 * - Un mensaje retenido es un evento de webhook que no se pudo procesar y que nadie revisó todavía
 *   (`reviewed_at` vacío), sin tope de horas: lo mismo cuenta Revisión, la barra de Salud y las fallas.
 *   Antes Salud contaba solo las últimas 24 h («sin cuarentena») y Fallas todo lo pendiente («4 retenidos»).
 * - Cada retenido guarda el perfil (rubro) de la línea por la que llegó. Cada panel muestra solo los
 *   suyos. Los que no tienen rubro (anteriores a la migración 0637, o de una línea que no está asignada
 *   a ningún perfil) se ven únicamente en Jurídico, que es el panel base, rotulados «sin perfil».
 *   Nunca se muestran en Coberturas, Autos ni Marketing.
 * - 25/12: un estado de entrega o un aviso de cuenta retenido no es un cliente esperando. Las cifras cuentan
 *   solo lo que es, o podría ser, un mensaje de una persona (`tipoDeRetenido`, `FILTRO_POSIBLE_CLIENTE`).
 *   Los técnicos no se borran: siguen en la lista de Incidencias.
 * Pura: se prueba sola.
 */
import { AREA_TO_RUBRO_ID, RUBRO_IDS } from "@/lib/rubros";
import type { SlugPerfil } from "@/lib/marca";

/** Rubro de un retenido a partir del área de la línea por la que llegó (null si no se conoce). */
export function rubroDeRetenidoPorArea(area: string | null | undefined): string | null {
  if (!area) return null;
  return AREA_TO_RUBRO_ID[area] ?? null;
}

/** ¿El retenido se muestra en el panel de ese perfil? */
export function retenidoEsDelPerfil(rubroId: string | null | undefined, slug: SlugPerfil): boolean {
  if (!rubroId) return slug === "juridico";
  return rubroId === RUBRO_IDS[slug];
}

/** Filtro PostgREST para la consulta de retenidos pendientes de un perfil (misma regla que `retenidoEsDelPerfil`). */
export function filtroRetenidosDelPerfil(slug: SlugPerfil): { tipo: "eq"; valor: string } | { tipo: "or"; valor: string } {
  const id = RUBRO_IDS[slug];
  return slug === "juridico" ? { tipo: "or", valor: `rubro_id.eq.${id},rubro_id.is.null` } : { tipo: "eq", valor: id };
}

/** Texto del rótulo del perfil de un retenido. */
export function rotuloPerfilDeRetenido(rubroId: string | null | undefined): string {
  if (!rubroId) return "Sin perfil asignado";
  const slug = (Object.entries(RUBRO_IDS).find(([, id]) => id === rubroId)?.[0] ?? null) as SlugPerfil | null;
  return slug === "juridico" ? "Jurídico" : slug === "agencia_0km" ? "Autos 0 km" : slug === "coberturas_medicas" ? "Coberturas" : slug === "marketing" ? "Marketing" : "Sin perfil asignado";
}

/**
 * - `entrada`: trae al menos un mensaje.  - `estado`: solo estados de entrega.
 *   El toque de un botón en Instagram o Facebook también: lo hizo una persona.
 * - `aviso`: otro evento de Meta (cuenta, plantilla, lectura).
 * - `sin_clasificar`: guardado recortado o con otro formato. No se sabe qué es: cuenta como posible cliente.
 */
export type TipoRetenido = "entrada" | "estado" | "aviso" | "sin_clasificar";

// Se comparan como el operador `@>` de la base: así la cuenta en la base y la de acá usan la misma regla.
const CON_ENTRADAS = { entry: [{}] };
const CON_MENSAJE_WHATSAPP = { entry: [{ changes: [{ value: { messages: [{}] } }] }] };
const CON_MENSAJE_META = { entry: [{ messaging: [{ message: {} }] }] };
const CON_BOTON_META = { entry: [{ messaging: [{ postback: {} }] }] };
const CON_ESTADO = { entry: [{ changes: [{ value: { statuses: [{}] } }] }] };

/** ¿`dato` contiene a `molde`? Mismo criterio que `jsonb @>` para objetos y listas. */
function contiene(dato: unknown, molde: unknown): boolean {
  if (Array.isArray(molde)) return Array.isArray(dato) && molde.every((m) => dato.some((d) => contiene(d, m)));
  if (molde && typeof molde === "object") {
    return !!dato && typeof dato === "object" && !Array.isArray(dato) && Object.entries(molde).every(([k, m]) => contiene((dato as Record<string, unknown>)[k], m));
  }
  return dato === molde;
}

export function tipoDeRetenido(payload: unknown): TipoRetenido {
  if ([CON_MENSAJE_WHATSAPP, CON_MENSAJE_META, CON_BOTON_META].some((molde) => contiene(payload, molde))) return "entrada";
  if (contiene(payload, CON_ESTADO)) return "estado";
  return contiene(payload, CON_ENTRADAS) ? "aviso" : "sin_clasificar";
}

/** ¿Puede haber una persona esperando? Ante la duda, sí. */
export function esPosibleCliente(tipo: TipoRetenido): boolean {
  return tipo === "entrada" || tipo === "sin_clasificar";
}

const enFiltro = (molde: unknown) => `"${JSON.stringify(molde).replace(/"/g, '\\"')}"`;

/**
 * Lo mismo que `esPosibleCliente(tipoDeRetenido(payload))`, como filtro para `.or(...)`: cuenta en la base sin
 * traer los cuerpos. Se suma al filtro del perfil (dos `.or` se cumplen los dos).
 */
export const FILTRO_POSIBLE_CLIENTE = [
  `payload.cs.${enFiltro(CON_MENSAJE_WHATSAPP)}`,
  `payload.cs.${enFiltro(CON_MENSAJE_META)}`,
  `payload.cs.${enFiltro(CON_BOTON_META)}`,
  `payload.not.cs.${enFiltro(CON_ENTRADAS)}`,
].join(",");

export interface RetenidoMinimo {
  rubro_id: string | null;
  reviewed_at: string | null;
  detail?: string | null;
  reason?: string | null;
  /** Si no viene, cuenta (la consulta ya filtró o no se sabe qué es). */
  tipo?: TipoRetenido;
}

/** Cuántos retenidos pendientes que pueden ser clientes tiene un perfil y el motivo del más reciente (lista en orden de llegada, el último primero). */
export function resumenRetenidosDelPerfil(rows: RetenidoMinimo[], slug: SlugPerfil): { cantidad: number; motivo: string | null } {
  const mios = rows.filter((r) => !r.reviewed_at && (!r.tipo || esPosibleCliente(r.tipo)) && retenidoEsDelPerfil(r.rubro_id, slug));
  return { cantidad: mios.length, motivo: mios[0] ? mios[0].detail ?? mios[0].reason ?? null : null };
}

/**
 * Aviso de mensajes retenidos sin revisar (11/12, QA B6). Pura.
 *
 * Qué pasaba: con el 402 de Gemini, 18 mensajes entrantes quedaron retenidos y nadie se enteró: la cifra estaba solo
 * dentro de Salud y de Incidencias. Ahora se avisa arriba de Hoy y de Salud, junto al aviso de Gemini sin crédito,
 * con el enlace a la pestaña donde se revisan. Solo avisa: nada se reprocesa solo.
 * `porFalla` = cuántos son por error al procesar (por ejemplo, el bot sin crédito), no por firma.
 */
export function avisoDeRetenidos(slug: SlugPerfil, c: { cantidad: number; porFalla: number }): { titulo: string; detalle: string; href: string } | null {
  if (!c.cantidad || c.cantidad <= 0) return null;
  const uno = c.cantidad === 1;
  const titulo = `${c.cantidad.toLocaleString("es-AR")} ${uno ? "evento retenido sin revisar" : "eventos retenidos sin revisar"}`;
  const porQue =
    c.porFalla > 0
      ? `${c.porFalla === c.cantidad ? (uno ? "Llegó por WhatsApp y no se pudo procesar" : "Llegaron por WhatsApp y no se pudieron procesar") : `${c.porFalla.toLocaleString("es-AR")} no se pudieron procesar`} (por ejemplo, cuando el bot se quedó sin crédito): ${uno ? "esa persona puede estar esperando" : "esas personas pueden estar esperando"} una respuesta.`
      : `${uno ? "Puede ser un mensaje" : "Pueden ser mensajes"} de una persona. Revisá el origen antes de actuar.`;
  return { titulo, detalle: `${porQue} Revisalos y decidí qué hacer con cada uno: no se reprocesa solo.`, href: `/incidencias?perfil=${slug}&vista=retenidos` };
}
