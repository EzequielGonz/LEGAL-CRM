/**
 * ¿Este chat es del negocio que dice el pedido? (25/12, plano 04 · 3.8). La usan todas las rutas del chat. Solo
 * servidor.
 *
 * El negocio viaja en el pedido y nunca sale de la cookie: con dos negocios abiertos en dos pestañas, la cookie
 * dice el último.
 */
import { exigir } from "@/lib/base/resultado";
import { esSlugPerfil } from "@/lib/marca";
import { esUuid } from "@/lib/rutas/comprobar";
import { createAdminClient } from "@/lib/supabase/admin";
// La de `navegacion` manda todo lo desconocido a Jurídico; acá un área que no se reconoce no es de nadie.
import { perfilDeArea } from "./reapertura";

export type ChatDelPerfil = { ok: true } | { ok: false; status: 400 | 404 | 500; error: string };

/** El mismo texto si no existe y si es de otro negocio: no revela que el chat existe. */
const NO_ESTA: ChatDelPerfil = { ok: false, status: 404, error: "Ese chat no existe en este negocio." };

/** Sin negocio en el pedido (`null`) sigue como hasta ahora, sin comprobar: la ficha todavía no lo manda. */
export async function chatDelPerfil(conversationId: string, perfil: string | null | undefined): Promise<ChatDelPerfil> {
  if (perfil === null || perfil === undefined) return { ok: true };
  if (!esSlugPerfil(perfil)) return { ok: false, status: 400, error: "El negocio indicado no es válido." };
  if (!esUuid(conversationId)) return { ok: false, status: 400, error: "Chat no válido." };
  try {
    const chat = exigir(
      await createAdminClient().from("conversations").select("id, contacts(area)").eq("id", conversationId).maybeSingle(),
      "chat: negocio de la conversación"
    ) as { contacts: { area: string | null } | null } | null;
    return perfilDeArea(chat?.contacts?.area) === perfil ? { ok: true } : NO_ESTA;
  } catch (err) {
    console.error("[chat] No se pudo comprobar de qué negocio es el chat:", err);
    return { ok: false, status: 500, error: "No se pudo comprobar el chat. Probá de nuevo." };
  }
}
