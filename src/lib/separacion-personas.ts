/**
 * Cada rubro separado, para las rutas que reciben solo el id de una cosa de una persona (25/12): busca de qué
 * perfil es con una lectura mínima y aplica el control común de `separacion-perfiles`, antes de leer el resto,
 * escribir o llamar a un proveedor. Si el pedido no dice desde qué perfil viene, no hace ninguna lectura.
 */
import { respuestaErrorInterno } from "@/lib/error-publico";
import { perfilDeArea, perfilQuePide, rechazoDeOtroPerfil } from "@/lib/separacion-perfiles";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * De cada tabla, solo lo que dice de qué perfil es la fila. Un chat (y sus mensajes) es del perfil de la persona,
 * como lo abren las pantallas; el área del chat queda de respaldo.
 */
const COLUMNAS_DE_PERFIL = {
  appointments: "area",
  contacts: "area, rubro_id",
  conversations: "area, contacts(area)",
  message_attachments: "area, rubro_id",
  messages: "conversations(area, contacts(area))",
} as const;

/**
 * 403 si la fila es de otro perfil, 500 si no se pudo comprobar, o null si la ruta puede seguir (también cuando
 * la fila no existe: eso lo contesta la ruta como siempre).
 */
export async function rechazoPorFila(request: Request, tabla: keyof typeof COLUMNAS_DE_PERFIL, id: string, cuerpo?: unknown): Promise<Response | null> {
  const pide = perfilQuePide(request, cuerpo);
  if (!pide) return null;
  const { data, error } = await (createAdminClient() as any).from(tabla).select(COLUMNAS_DE_PERFIL[tabla]).eq("id", id).maybeSingle();
  // 22P02: la base no reconoce el identificador, así que no hay ninguna fila que cuidar.
  if (error) return error.code === "22P02" ? null : respuestaErrorInterno(error, `separación de perfiles: ${tabla}`, 500);
  const fila = tabla === "messages" ? data?.conversations : data;
  if (!fila) return null;
  // Las listas agrupan por rubro y el chat y la ficha por área: si en una fila vieja no coinciden, pasan los dos,
  // así no queda nada que se vea en una pantalla y no se pueda abrir.
  const area = fila.contacts?.area ?? fila.area;
  return rechazoDeOtroPerfil(request, perfilDeArea(area) === pide ? { area } : { area, rubroId: fila.rubro_id }, cuerpo);
}
