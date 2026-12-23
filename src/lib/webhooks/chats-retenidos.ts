import type { SlugPerfil } from "@/lib/marca";
import { AREA_TO_RUBRO_ID, RUBRO_IDS } from "@/lib/rubros";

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
  conversations: { area: string } | null;
};

// Solo el formato de un mensaje individual que arma processWhatsAppPayload
// después de validar la firma. Nunca enlazar por texto, teléfono o nombre.
export function idDeEntrada(q: Evento, slug: SlugPerfil): string | null {
  if (q.source !== "whatsapp" || q.reason !== "error_procesamiento" || q.rubro_id !== RUBRO_IDS[slug]) return null;
  const entries = q.payload?.entry;
  const changes = entries?.[0]?.changes;
  const value = changes?.[0]?.value;
  if (entries?.length !== 1 || changes?.length !== 1 || value?.messages?.length !== 1) return null;
  if (!q.account_id || q.account_id !== value?.metadata?.phone_number_id) return null;
  const id = value.messages[0]?.id;
  return typeof id === "string" && /^[a-zA-Z0-9._+=/-]{1,255}$/.test(id) ? id : null;
}

export function chatGuardado(q: Evento, slug: SlugPerfil, entradas: EntradaGuardada[]): string | null {
  const id = idDeEntrada(q, slug);
  if (!id) return null;
  const matches = entradas.filter(e => e.external_message_id === id && e.linea === q.account_id &&
    e.conversations && AREA_TO_RUBRO_ID[e.conversations.area] === RUBRO_IDS[slug]);
  return matches.length === 1 ? matches[0].conversation_id : null;
}
