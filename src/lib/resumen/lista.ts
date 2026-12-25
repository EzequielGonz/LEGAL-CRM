import { createAdminClient } from "@/lib/supabase/admin";
import { indicadorPorClave, listarIndicador, rubroIdDe } from "@/lib/indicadores";
import { AREAS_DE_PERFIL } from "@/lib/cartera-servidor";
import { enlaceConversacion } from "@/lib/cartera";
import { propuestasPendientes } from "@/lib/jarvis/servidor";
import { leerSaludCompleta } from "@/lib/salud/completa";
import { itemsDelPerfil } from "@/lib/salud/por-perfil";
import type { ItemSalud } from "@/lib/salud/reglas";
import { leerSaludWasender } from "@/lib/wasender/salud";
import { startOfArgentinaDay } from "@/lib/horario";
import type { SlugPerfil } from "@/lib/marca";
import { leerQuienesEsperan } from "@/lib/cifras/servidor";
import { etiquetaDeEspera } from "@/lib/cifras";
import { responsablesDeCaptacion } from "@/lib/captacion/lista";
import { detalleSinDerivar, haceCuanto, nombreCorto, type ClaveLista, type ItemLista } from "@/lib/resumen/lista-reglas";

const MAX = 8;

/**
 * Lista corta de quiénes hay detrás de una cifra del Resumen (22/11). Solo lectura, de un perfil por vez.
 * Devuelve nombre corto y un texto breve: nunca teléfonos ni el contenido de los mensajes.
 * `total` en null = no se pudo comprobar: la pantalla no dice «no queda nadie» (25/12).
 */
export async function leerListaCorta(slug: SlugPerfil, clave: ClaveLista, ahora = new Date()): Promise<{ items: ItemLista[]; total: number | null }> {
  const rubroId = rubroIdDe(slug);
  if (!rubroId) return { items: [], total: null };
  const areas = AREAS_DE_PERFIL[slug] ?? [slug];
  switch (clave) {
    case "esperan": {
      // 05/12 · cifras únicas: la cifra y la lista salen de la misma lectura («Esperan respuesta»), la que usan
      // Hoy, Perfiles, Activos y Chats. Antes contaba «Esperan a una persona» y Hoy otra cosa.
      const { lista } = await leerQuienesEsperan(rubroId, areas);
      return {
        total: lista ? lista.length : null,
        items: (lista ?? []).slice(0, MAX).map((p) => ({
          id: p.clave,
          nombre: nombreCorto(p.nombre),
          detalle: `${etiquetaDeEspera(p)}${haceCuanto(p.desde, ahora) ? ` · ${haceCuanto(p.desde, ahora)}` : ""}`,
          oportunidadId: p.oportunidadId ?? null,
          conversationId: p.conversationId ?? null,
          contactId: p.contactId ?? null,
          chatHref: p.conversationId ? enlaceConversacion(slug, p.conversationId) : null,
          fichaHref: p.contactId ? `/ficha/${p.contactId}` : null,
        })),
      };
    }
    case "sinDerivar": {
      const r = await listarIndicador(rubroId, indicadorPorClave("captado_sin_derivar")!, { orden: "reciente" });
      const filas = (r.filas ?? []).slice(0, MAX);
      // 19/12: quién cerró cada captación (solo el rol del evento vigente, nunca la frase de la persona).
      const cierres = await responsablesDeCaptacion(rubroId, filas.map((o: any) => o.id));
      return {
        total: r.total,
        items: filas.map((o: any) => ({
          id: o.id,
          nombre: nombreCorto(o.contacts?.full_name),
          detalle: detalleSinDerivar(o.captured_at, cierres.actores.get(o.id), ahora, cierres.leido),
          oportunidadId: o.id,
          conversationId: o.conversation_id ?? null,
          contactId: o.contact_id ?? null,
          chatHref: o.conversation_id ? enlaceConversacion(slug, o.conversation_id) : null,
          fichaHref: o.contact_id ? `/ficha/${o.contact_id}` : null,
        })),
      };
    }
    case "citasHoy": {
      const desde = startOfArgentinaDay(ahora);
      const hasta = new Date(desde.getTime() + 86_400_000);
      const { data, count, error } = await createAdminClient()
        .from("appointments")
        .select("id, starts_at, contact_id, contacts(full_name)", { count: "exact" })
        .in("area", areas)
        .gte("starts_at", desde.toISOString())
        .lt("starts_at", hasta.toISOString())
        .neq("status", "cancelada")
        .order("starts_at", { ascending: true })
        .limit(MAX);
      return {
        total: error ? null : count,
        items: ((data ?? []) as any[]).map((a) => ({
          id: a.id,
          nombre: nombreCorto(a.contacts?.full_name),
          detalle: `Hoy ${new Date(a.starts_at).toLocaleTimeString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })}`,
          contactId: a.contact_id ?? null,
          fichaHref: a.contact_id ? `/ficha/${a.contact_id}` : null,
        })),
      };
    }
    case "propuestas": {
      const [{ visibles }, total] = await Promise.all([propuestasPendientes(slug, ahora), contarPropuestas(rubroId, ahora)]);
      return {
        // La lista también llega vacía cuando la base falla: si el conteo encontró algo, no se sabe cuántas quedan.
        total: visibles.length === 0 && total !== 0 ? null : total,
        items: visibles.slice(0, MAX).map((p) => ({
          id: p.id,
          nombre: p.titulo,
          detalle: p.resumen,
          propuesta: { id: p.id, tipo: p.tipo, titulo: p.titulo, resumen: p.resumen, estado: p.estado, detalle: p.detalle },
        })),
      };
    }
    case "alertas": {
      const avisos = (salud: ItemSalud[]) => itemsDelPerfil(salud, slug).filter((i) => i.estado === "rojo" || i.estado === "amarillo");
      let items: ItemSalud[] | null = avisos(await leerSaludCompleta());
      // `leerSaludCompleta` da por vacías las líneas por QR que no pudo leer: antes de mostrar el cero se leen aparte, con el error a la vista.
      if (items.length === 0) items = await leerSaludWasender().then(avisos, () => null);
      return {
        total: items ? items.length : null,
        items: (items ?? []).slice(0, MAX).map((i) => ({ id: i.clave, nombre: i.titulo, detalle: i.accion ?? i.detalle, chatHref: null, fichaHref: i.href ?? `/salud?perfil=${encodeURIComponent(slug)}` })),
      };
    }
  }
}

/** Cuántas propuestas hay de verdad: lo mismo que lee `propuestasPendientes`, que trae hasta 30. Null si no se pudo contar. */
export async function contarPropuestas(rubroId: string, ahora: Date): Promise<number | null> {
  const { count, error } = await createAdminClient()
    .from("asistente_acciones" as any)
    .select("id", { count: "exact", head: true })
    .eq("rubro_id", rubroId)
    .eq("estado", "propuesta")
    .gte("created_at", new Date(ahora.getTime() - 7 * 86_400_000).toISOString());
  return error ? null : count;
}
