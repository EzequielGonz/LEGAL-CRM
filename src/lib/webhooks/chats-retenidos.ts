import type { SlugPerfil } from "@/lib/marca";
import { idDeBoton, tipoDeEventoMeta } from "@/lib/webhooks/meta-eventos";
import { AREA_TO_RUBRO_ID, RUBRO_IDS } from "@/lib/rubros";
import type { createAdminClient } from "@/lib/supabase/admin";

type Evento = {
  source: string;
  reason: string;
  rubro_id?: string | null;
  account_id?: string | null;
  payload: any;
};

export type EntradaGuardada = {
  external_message_id: string | null;
  conversation_id: string;
  linea: string | null;
  /** Página o cuenta por la que llegó (Instagram y Facebook). */
  pagina?: string | null;
  conversations: { area: string } | null;
};

// Solo el formato de un mensaje individual que arman processWhatsAppPayload
// y processMetaPayload después de validar la firma. Nunca enlazar por texto, teléfono o nombre.
export function idDeEntrada(q: Evento, slug: SlugPerfil): string | null {
  if (q.reason !== "error_procesamiento" || q.rubro_id !== RUBRO_IDS[slug]) return null;
  const entries = q.payload?.entry;
  if (q.source === "meta") {
    const eventos = entries?.[0]?.messaging;
    if (entries?.length !== 1 || eventos?.length !== 1 || !q.account_id || q.account_id !== entries[0].id) return null;
    return idValido(tipoDeEventoMeta(eventos[0]) === "boton" ? idDeBoton(entries[0].id, eventos[0]) : eventos[0]?.message?.mid);
  }
  if (q.source !== "whatsapp") return null;
  const changes = entries?.[0]?.changes;
  const value = changes?.[0]?.value;
  if (entries?.length !== 1 || changes?.length !== 1 || value?.messages?.length !== 1) return null;
  if (!q.account_id || q.account_id !== value?.metadata?.phone_number_id) return null;
  return idValido(value.messages[0]?.id);
}

function idValido(id: unknown): string | null {
  return typeof id === "string" && /^[a-zA-Z0-9._+=/-]{1,255}$/.test(id) ? id : null;
}

export function chatGuardado(q: Evento, slug: SlugPerfil, entradas: EntradaGuardada[]): string | null {
  const id = idDeEntrada(q, slug);
  if (!id) return null;
  const matches = entradas.filter(e => e.external_message_id === id && (q.source === "meta" ? e.pagina : e.linea) === q.account_id &&
    e.conversations && AREA_TO_RUBRO_ID[e.conversations.area] === RUBRO_IDS[slug]);
  return matches.length === 1 ? matches[0].conversation_id : null;
}

export type ComprobacionDeChat =
  | { estado: "guardado"; conversationId: string; perfil: SlugPerfil }
  /** El identificador ya está guardado, pero no en un chat de este mismo perfil y línea. */
  | { estado: "guardado_sin_enlace" }
  | { estado: "no_guardado" }
  | { estado: "sin_comprobar" }
  /** No es un mensaje individual verificado: no hay chat para buscar. */
  | { estado: "no_aplica" };

/** La misma comprobación que hace la pantalla, para repetirla en el servidor justo antes de reprocesar. Solo lee. */
export async function comprobarChatGuardado(supabase: ReturnType<typeof createAdminClient>, q: Evento): Promise<ComprobacionDeChat> {
  const perfil = (Object.keys(RUBRO_IDS) as SlugPerfil[]).find((s) => RUBRO_IDS[s] === q.rubro_id);
  const id = perfil ? idDeEntrada(q, perfil) : null;
  if (!perfil || !id) return { estado: "no_aplica" };
  const { data, error } = await supabase
    .from("messages")
    .select("external_message_id, conversation_id, linea:metadata->>phone_number_id, pagina:metadata->>page_id, conversations!inner(area)")
    .eq("direction", "entrante")
    .is("duplicate_of", null)
    .eq("external_message_id", id);
  if (error) return { estado: "sin_comprobar" };
  const entradas = (data ?? []) as unknown as EntradaGuardada[];
  if (!entradas.length) return { estado: "no_guardado" };
  const conversationId = chatGuardado(q, perfil, entradas);
  return conversationId ? { estado: "guardado", conversationId, perfil } : { estado: "guardado_sin_enlace" };
}
