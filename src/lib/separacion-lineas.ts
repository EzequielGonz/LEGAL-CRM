/**
 * Cada rubro separado, para las rutas que reciben solo el id de una línea de Meta (25/12): busca de qué perfil es y
 * aplica el control común de `separacion-perfiles` antes de leer el resto, escribir o llamar a Meta. Si el pedido
 * no dice desde qué perfil viene, no hace ninguna lectura.
 */
import { respuestaErrorInterno } from "@/lib/error-publico";
import { perfilQuePide, rechazoDeOtroPerfil } from "@/lib/separacion-perfiles";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * 403 si la línea es de otro perfil, 500 si no se pudo comprobar, o null si la ruta puede seguir (también cuando
 * la línea no existe: eso lo contesta la ruta como siempre).
 */
export async function rechazoPorLinea(request: Request, lineId: string, cuerpo?: unknown): Promise<Response | null> {
  if (!perfilQuePide(request, cuerpo)) return null;
  const { data, error } = await createAdminClient().from("profile_lines").select("rubro_id, area").eq("id", lineId).maybeSingle();
  // 22P02: la base no reconoce el identificador, así que no hay ninguna línea que cuidar.
  if (error) return error.code === "22P02" ? null : respuestaErrorInterno(error, "separación de perfiles: profile_lines", 500);
  return data ? rechazoDeOtroPerfil(request, { rubroId: data.rubro_id, area: data.area }, cuerpo) : null;
}
