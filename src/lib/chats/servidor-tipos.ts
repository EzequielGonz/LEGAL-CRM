/**
 * Piezas comunes de las lecturas de los grupos (25/12, plano 04 · 4A). Solo del servidor; sin lecturas acá.
 */
import { CHATS_DEL_CONTACTO, chatParaContestar, type ChatDelContacto, type SigueEnOtroChat } from "@/lib/cifras/formulario-web";
import { listaDeChats } from "@/lib/hoy/piden-persona";
import { estaMarcadaPenal } from "@/lib/juridico/rama-penal";
import type { SlugPerfil } from "@/lib/marca";
import { COLUMNA_AVISOS, COLUMNA_BAJAS, type ConFreno } from "./freno";
import type { FilaGrupo } from "./tipos";

/** Lo que devuelve cada lectura de grupo: la lista completa, sin páginas. */
export interface LecturaDeGrupo {
  filas: FilaGrupo[];
  /** Fuentes que no se pudieron leer, en palabras para la pantalla. Vacía: se leyó todo. */
  sinLeer: string[];
}

/** La parte de la oportunidad que usan Captados y Prioritarios, con `soloFrenos`. El teléfono no se lee. `!inner`: solo las que tienen chat. */
export const columnasOportunidad = (chat: "" | "!inner" = "") =>
  `id, contact_id, conversation_id, area, contacts!inner(full_name, qualification_data, area, ${COLUMNA_BAJAS}, ${CHATS_DEL_CONTACTO}), conversations!opportunities_conversation_id_fkey${chat}(ai_enabled, area, channels(type)), ${COLUMNA_AVISOS}`;

export interface OportunidadLeida extends ConFreno {
  id: string;
  contact_id: string | null;
  conversation_id: string | null;
  area: string | null;
  contacts: { full_name: string | null; qualification_data: Record<string, unknown> | null; area?: string | null; chats?: ChatDelContacto[]; bajas?: { created_at: string }[] } | null;
  conversations: { ai_enabled: boolean; area: string | null; channels?: { type: string } | null } | null;
  /** El chat que tiene guardado, si `conSuChat` lo cambió. */
  chat_atras?: string | null;
}

/** Las oportunidades con el chat donde sigue la charla, si no es el que tienen (`leerQuienesSiguenEnOtroChat`). Pura. */
export function conSuChat<T extends OportunidadLeida>(oportunidades: T[], enOtroChat: SigueEnOtroChat[]): T[] {
  const chatDe = new Map(enOtroChat.map((f) => [f.oportunidadId, f.chat]));
  return oportunidades.map((o) => {
    // Del formulario web siempre se sale, aunque en el otro chat no haya movimiento reciente.
    const chat = chatDe.get(o.id) ?? chatParaContestar(o);
    return chat ? { ...o, conversation_id: chat.id, conversations: chat, chat_atras: o.conversation_id } : o;
  });
}

/** Una consulta penal puede entrar por la línea de Civil: vale el área o la marca del contacto. */
export function esPenal(o: Pick<OportunidadLeida, "area" | "contacts" | "conversations"> | undefined): boolean {
  return o?.area === "penal" || o?.conversations?.area === "penal" || estaMarcadaPenal(o?.contacts?.qualification_data);
}

/** El chat o, si no tiene, la ficha. `/conversacion/ID` no sirve: redirige y pierde `panel`. */
export function enlaceDeFila(perfil: SlugPerfil, f: Pick<FilaGrupo, "conversationId" | "contactId">): string {
  if (f.conversationId) return `${listaDeChats(perfil)}/${f.conversationId}`;
  return f.contactId ? `/ficha/${f.contactId}` : listaDeChats(perfil);
}
