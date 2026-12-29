/**
 * Fallas del sistema (13/11). Decisión de la responsable: «la falla del
 * sistema, intentá ubicar dónde avisarnos, pero separado». Son problemas
 * nuestros (mensajes que no salieron, seguimientos trabados, el bot que no
 * pudo contestar, archivos sin guardar, eventos retenidos), no de la persona:
 * por eso no van con las incidencias. Cada perfil ve las suyas y, aparte, las
 * de todo el sistema. Solo lee.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { RUBRO_IDS } from "@/lib/rubros";
import { FILTRO_POSIBLE_CLIENTE, filtroRetenidosDelPerfil } from "@/lib/definiciones/retenidos";
import { rutaDePerfil } from "@/lib/perfil-ruta";
import { enlaceEsperan } from "@/lib/cifras";
import { FallaDeBase, contarSiExiste } from "@/lib/base/resultado";
import type { SlugPerfil } from "@/lib/marca";
import { DETALLE_FIRMA_DISTINTA, DETALLE_SIN_NUMERO, DETALLE_SIN_SECRETO, resumirSinNumero } from "@/lib/wasender/retenidos";

export interface Falla {
  clave: string;
  /** Qué pasó, en palabras. */
  titulo: string;
  cantidad: number;
  /** Qué hacer. */
  accion: string;
  href: string;
  alcance: "perfil" | "sistema";
  /** 26/12: renglones para leer en Salud (lo que no se ve en ninguna otra pantalla). No viajan en el aviso al celular. */
  detalle?: string[];
}

const AREAS: Record<SlugPerfil, string[]> = { juridico: ["civil", "penal"], agencia_0km: ["agencia_0km"], coberturas_medicas: ["coberturas_medicas"], marketing: ["marketing"] };

/** Arma la lista a partir de los conteos. Pura: se prueba sola. */
export function armarFallas(slug: SlugPerfil, c: { fallidos24h: number; seguimientos: number; bot24h: number; archivos: number; retenidos: number; audios24h?: number; wasender24h?: number; mensajesDeCita?: number; sinNumero?: { cantidad: number; detalle: string[] }; firma?: { cantidad: number; lineas: string[] } }): Falla[] {
  const n = (x: number, uno: string, varios: string) => (x === 1 ? uno : varios.replace("{n}", x.toLocaleString("es-AR")));
  const lista: Falla[] = [];
  if (c.fallidos24h > 0) lista.push({ clave: "fallidos", titulo: n(c.fallidos24h, "1 mensaje no salió en las últimas 24 horas", "{n} mensajes no salieron en las últimas 24 horas"), cantidad: c.fallidos24h, accion: "Ver las campañas", href: rutaDePerfil(slug, "campanas"), alcance: "perfil" });
  if (c.seguimientos > 0) lista.push({ clave: "seguimientos", titulo: n(c.seguimientos, "1 seguimiento no pudo salir", "{n} seguimientos no pudieron salir"), cantidad: c.seguimientos, accion: "Ver el seguimiento", href: rutaDePerfil(slug, "seguimiento"), alcance: "perfil" });
  // 25/12: recordatorios e inicios de cita que no salieron solos y esperan a una persona. No los veía nadie.
  const deCita = c.mensajesDeCita ?? 0;
  if (deCita > 0) lista.push({ clave: "mensajes_cita", titulo: n(deCita, "1 mensaje de una cita quedó para que lo mires", "{n} mensajes de citas quedaron para que los mires"), cantidad: deCita, accion: "Ver la agenda", href: rutaDePerfil(slug, "agenda"), alcance: "perfil" });
  if (c.bot24h > 0) lista.push({ clave: "bot", titulo: n(c.bot24h, "El bot no pudo contestar 1 vez en las últimas 24 horas", "El bot no pudo contestar {n} veces en las últimas 24 horas"), cantidad: c.bot24h, accion: "Ver quiénes esperan respuesta", href: enlaceEsperan(slug, `/salud?perfil=${slug}`), alcance: "perfil" });
  // 13/11: audios que no se pudieron pasar a texto por un problema nuestro (no los largos ni los que no se entienden).
  const audios = c.audios24h ?? 0;
  if (audios > 0) lista.push({ clave: "audios", titulo: n(audios, "1 audio no se pudo pasar a texto en las últimas 24 horas", "{n} audios no se pudieron pasar a texto en las últimas 24 horas"), cantidad: audios, accion: "Ver quiénes esperan respuesta", href: enlaceEsperan(slug, `/salud?perfil=${slug}`), alcance: "perfil" });
  if (c.archivos > 0) lista.push({ clave: "archivos", titulo: n(c.archivos, "1 archivo recibido todavía no se guardó", "{n} archivos recibidos todavía no se guardaron"), cantidad: c.archivos, accion: "Guardarlos", href: `/incidencias?perfil=${slug}&vista=adjuntos`, alcance: "perfil" });
  if (c.retenidos > 0) lista.push({ clave: "retenidos", titulo: n(c.retenidos, "1 mensaje entrante quedó retenido por seguridad", "{n} mensajes entrantes quedaron retenidos por seguridad"), cantidad: c.retenidos, accion: "Revisarlos", href: `/incidencias?perfil=${slug}&vista=retenidos`, alcance: "perfil" });
  // 4/12 · auditoría: entrantes de una línea por QR que fallaron al procesarse. Quedaban en una tabla que nadie leía.
  const wasender = c.wasender24h ?? 0;
  if (wasender > 0) lista.push({ clave: "wasender_entrantes", titulo: n(wasender, "1 mensaje de una línea por QR no se pudo procesar en las últimas 24 horas", "{n} mensajes de líneas por QR no se pudieron procesar en las últimas 24 horas"), cantidad: wasender, accion: "Ver las líneas por QR", href: `/wasender?perfil=${slug}`, alcance: "perfil" });
  // 26/12: lo que las líneas por QR retienen. Con firma inválida no se muestra contenido: solo cuántos y en qué línea.
  const sinNumero = c.sinNumero?.cantidad ?? 0;
  if (sinNumero > 0) lista.push({ clave: "wasender_sin_numero", titulo: n(sinNumero, "1 mensaje de una línea por QR llegó sin número y quedó retenido", "{n} mensajes de líneas por QR llegaron sin número y quedaron retenidos"), cantidad: sinNumero, detalle: c.sinNumero!.detalle, accion: "Ver las líneas por QR", href: `/wasender?perfil=${slug}`, alcance: "perfil" });
  const firma = c.firma?.cantidad ?? 0;
  if (firma > 0) {
    const cuales = c.firma!.lineas.map((l) => `«${l}»`).join(", ");
    lista.push({ clave: "wasender_firma", titulo: `${c.firma!.lineas.length > 1 ? "Las líneas por QR" : "La línea por QR"} ${cuales} ${c.firma!.lineas.length > 1 ? "están" : "está"} recibiendo avisos que no validan (${n(firma, "1 aviso", "{n} avisos")}): lo que traen no se procesa`, cantidad: firma, accion: "Ver las líneas por QR", href: `/wasender?perfil=${slug}`, alcance: "perfil" });
  }
  return lista;
}

/** Mensajes salientes fallidos de un perfil en las últimas 24 horas. Una sola cuenta: la usan Salud y Hoy. */
export async function contarFallidos24h(areas: string[], ahora: Date = new Date()): Promise<number | null> {
  const s = createAdminClient();
  const desde = new Date(ahora.getTime() - 24 * 3_600_000).toISOString();
  const r: any = await (s.from("messages") as any).select("id, conversations!inner(area)", { count: "exact", head: true }).eq("direction", "saliente").eq("delivery_status", "fallido").gte("created_at", desde).in("conversations.area", areas);
  return r.error ? null : r.count ?? 0;
}

/**
 * Mensajes fallidos de UNA campaña en las últimas 24 horas (05/12, plan A7). El cartel «Campaña con fallas»
 * de Hoy usaba los fallidos de todo el perfil (`contarFallidos24h`): una campaña sin un solo error podía
 * decir «17 no salieron» por fallas de otra campaña o de un seguimiento. Ahora cuenta solo los suyos.
 */
export async function contarFallidos24hDeCampana(campaignId: string, ahora: Date = new Date()): Promise<number | null> {
  const s = createAdminClient();
  const desde = new Date(ahora.getTime() - 24 * 3_600_000).toISOString();
  const r: any = await (s.from("messages") as any)
    .select("id", { count: "exact", head: true })
    .eq("direction", "saliente")
    .eq("delivery_status", "fallido")
    .eq("metadata->>campaign_id", campaignId)
    .gte("created_at", desde);
  return r.error ? null : r.count ?? 0;
}

/**
 * 26/12: un conteo que no se pudo leer ya no cuenta 0 («todo bien»): lanza, y Salud dice que no pudo leer las fallas.
 * Con `loQueSePueda` (los avisos al dueño) sigue con las que sí leyó, para no callar las demás.
 */
export async function leerFallas(slug: SlugPerfil, ahora: Date = new Date(), { loQueSePueda = false }: { loQueSePueda?: boolean } = {}): Promise<Falla[]> {
  const s = createAdminClient();
  const rubroId = RUBRO_IDS[slug];
  const desde = new Date(ahora.getTime() - 24 * 3_600_000).toISOString();
  const cuenta = async (q: PromiseLike<{ count: number | null; error: any }>) => {
    const r = await q;
    return loQueSePueda && r.error ? 0 : contarSiExiste(r, "contar las fallas");
  };
  // 26/12: retenidos de las líneas por QR de este perfil.
  const retenidosQr = async (columnas: string, detalles: string[]) => {
    const r: any = await (s.from("wasender_eventos" as any) as any)
      .select(columnas, { count: "exact" })
      .eq("resultado", "retenido")
      .in("detalle", detalles)
      .gte("created_at", desde)
      .eq("wasender_lineas.rubro_id", rubroId)
      .order("created_at", { ascending: false })
      .limit(500);
    if (r.error && !loQueSePueda) throw new FallaDeBase("leer lo retenido de las líneas por QR", r.error);
    return { filas: (r.error ? [] : r.data ?? []) as any[], total: Number(r.error ? 0 : r.count ?? 0) };
  };
  const [fallidos24h, seguimientos, bot24h, archivos, retenidos, audios24h, wasender24h, mensajesDeCita, sinNumero, firma] = await Promise.all([
    contarFallidos24h(AREAS[slug], ahora).then((n) => {
      if (n === null && !loQueSePueda) throw new FallaDeBase("contar los mensajes que no salieron", {});
      return n ?? 0;
    }),
    cuenta((s.from("followup_tasks") as any).select("id", { count: "exact", head: true }).eq("rubro_id", rubroId).in("status", ["fallida", "a_revisar", "conflicto", "pendiente"])),
    cuenta((s.from("agent_turn_logs") as any).select("id", { count: "exact", head: true }).eq("rubro_id", rubroId).eq("resultado", "error").gte("created_at", desde)),
    cuenta((s.from("message_attachments") as any).select("id", { count: "exact", head: true }).eq("rubro_id", rubroId).in("status", ["pendiente", "error"])),
    // 22/11: retenidos del perfil (definición única de `definiciones/retenidos.ts`).
    (async () => {
      const f = filtroRetenidosDelPerfil(slug);
      let q = (s.from("webhook_quarantine") as any).select("id", { count: "exact", head: true }).is("reviewed_at", null).or(FILTRO_POSIBLE_CLIENTE);
      q = f.tipo === "eq" ? q.eq("rubro_id", f.valor) : q.or(f.valor);
      return cuenta(q);
    })(),
    cuenta((s.from("messages") as any).select("id, conversations!inner(area)", { count: "exact", head: true }).eq("audio_texto_estado", "error").gte("audio_texto_at", desde).in("conversations.area", AREAS[slug])),
    // 4/12: errores al procesar entrantes de las líneas por QR de este perfil.
    cuenta((s.from("wasender_eventos" as any) as any).select("id, wasender_lineas!inner(rubro_id)", { count: "exact", head: true }).eq("resultado", "error").gte("created_at", desde).eq("wasender_lineas.rubro_id", rubroId)),
    // 25/12: solo de citas abiertas y desde hace una semana; al cerrar la cita, deja de contar.
    cuenta(
      (s.from("cita_tareas") as any)
        .select("id, appointments!inner(status)", { count: "exact", head: true })
        .eq("rubro_id", rubroId)
        .eq("status", "a_revisar")
        .in("appointments.status", ["pendiente", "confirmada"])
        .gte("appointments.starts_at", new Date(ahora.getTime() - 7 * 86_400_000).toISOString())
    ),
    retenidosQr("payload, wasender_lineas!inner(rubro_id, nombre)", [DETALLE_SIN_NUMERO]).then((r) => resumirSinNumero(r.filas)),
    retenidosQr("wasender_lineas!inner(rubro_id, nombre)", [DETALLE_FIRMA_DISTINTA, DETALLE_SIN_SECRETO]).then((r) => ({ cantidad: r.total, lineas: [...new Set(r.filas.map((f) => String(f.wasender_lineas?.nombre ?? "sin nombre")))] })),
  ]);
  return armarFallas(slug, { fallidos24h, seguimientos, bot24h, archivos, retenidos, audios24h, wasender24h, mensajesDeCita, sinNumero, firma });
}

/** `null` = no se pudo leer. */
export interface FallasDelSistema {
  asistente: number | null;
  audios: number | null;
  porQr: number | null;
}

/**
 * Las fallas del sistema de las últimas 24 horas para Chats › Incidencias (25/12). A diferencia de `leerFallas`, una
 * lectura fallida es `null` y no 0. Del asistente cuenta solo los turnos que terminaron en error: `error` también
 * viene escrito cuando calló a propósito (contestador automático) o cuando contestó con el aviso del tope, y eso no
 * es una falla. Tiene que tener chat: pasar un audio a texto se anota con el mismo uso, sin chat, y ya cuenta en `audios`.
 */
export async function leerFallasDelSistema(slug: SlugPerfil, ahora: Date = new Date()): Promise<FallasDelSistema> {
  const s = createAdminClient();
  const rubroId = RUBRO_IDS[slug];
  const desde = new Date(ahora.getTime() - 24 * 3_600_000).toISOString();
  const cuenta = async (q: PromiseLike<{ count: number | null; error: unknown }>) => {
    try {
      const r = await q;
      // Sin error y sin cantidad tampoco se sabe: en un pedido sin cuerpo, el cliente puede perder el error.
      return r.error ? null : r.count;
    } catch {
      return null;
    }
  };
  const [asistente, audios, porQr] = await Promise.all([
    cuenta((s.from("agent_turn_logs") as any).select("id", { count: "exact", head: true }).eq("rubro_id", rubroId).eq("uso", "conversacion").not("conversation_id", "is", null).eq("resultado", "error").gte("created_at", desde)),
    cuenta((s.from("messages") as any).select("id, conversations!inner(area)", { count: "exact", head: true }).eq("audio_texto_estado", "error").gte("audio_texto_at", desde).in("conversations.area", AREAS[slug])),
    cuenta((s.from("wasender_eventos" as any) as any).select("id, wasender_lineas!inner(rubro_id)", { count: "exact", head: true }).eq("resultado", "error").gte("created_at", desde).eq("wasender_lineas.rubro_id", rubroId)),
  ]);
  return { asistente, audios, porQr };
}
