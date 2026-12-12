/**
 * Lectura de los mensajes de un hilo de chat (15/11, rendimiento). Solo lee.
 *
 * - Columnas: solo las que dibuja el hilo (`ConversationThread` y `AudioTexto`),
 *   en lugar de `*` (evita traer columnas que el hilo no usa).
 * - Cantidad: los últimos `LIMITE_HILO` mensajes, pedidos del más nuevo al más
 *   viejo y dados vuelta, para que el hilo siga en orden cronológico. Antes se
 *   traían todos los mensajes de la conversación.
 */
import type { Message } from "@/lib/supabase/database.types";

export const LIMITE_HILO = 300;

/** Columnas que usa el hilo: texto, tipo, adjuntos (metadata), entrega, duplicados y audio pasado a texto. */
export const COLUMNAS_HILO =
  "id, conversation_id, direction, sender_type, body, message_type, metadata, created_at, delivery_status, delivery_status_at, delivery_error, duplicate_of, audio_texto, audio_texto_estado, audio_texto_detalle";

/** Pone en orden cronológico una lista que llegó del más nuevo al más viejo. Pura. */
export function enOrdenCronologico<T>(desc: T[] | null | undefined): T[] {
  return (desc ?? []).slice().reverse();
}

/** Últimos mensajes de una conversación, en orden cronológico. Sirve con el cliente de servidor o el de servicio. */
type LecturaHilo = PromiseLike<{ data: Message[] | null; error: { message: string } | null }>;
type ClienteHilo = {
  from(tabla: "messages"): {
    select(columnas: typeof COLUMNAS_HILO): {
      eq(columna: "conversation_id", valor: string): {
        order(columna: "created_at", opciones: { ascending: boolean }): {
          limit(n: number): { returns<T>(): PromiseLike<{ data: T | null; error: { message: string } | null }> };
        };
      };
    };
  };
};

export async function ultimosMensajes(supabase: ClienteHilo, conversationId: string, limite = LIMITE_HILO): Promise<Message[]> {
  const consulta: LecturaHilo = supabase
    .from("messages")
    .select(COLUMNAS_HILO)
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(limite)
    .returns<Message[]>();
  const { data, error } = await consulta;
  if (error) throw new Error("No se pudo cargar el historial. Volvé a intentar.");
  return enOrdenCronologico(data);
}
