/**
 * Cada rubro separado en campañas y seguimiento (25/12): busca de qué perfil es cada cosa nombrada con una
 * lectura mínima y aplica el control común de `separacion-perfiles`, antes de leer el resto o escribir. Si el
 * pedido no dice desde qué perfil viene, no hace ninguna lectura.
 */
import { respuestaErrorInterno } from "@/lib/error-publico";
import { perfilQuePide, rechazoDeOtroPerfil, type Dueno } from "@/lib/separacion-perfiles";
import { createAdminClient } from "@/lib/supabase/admin";

/** De cada tabla, solo lo que dice de qué perfil es la fila. */
const COLUMNAS_DE_PERFIL = {
  agent_roles: "rubro_id",
  campaigns: "area",
  channels: "area",
  followup_tasks: "rubro_id",
  imported_bases: "area",
  profile_lines: "rubro_id, area",
  wasender_lineas: "rubro_id",
  wasender_plantillas: "rubro_id",
} as const;

export type Cosa = [tabla: keyof typeof COLUMNAS_DE_PERFIL, id: unknown];

/**
 * 403 si alguna de las cosas es de otro perfil, 500 si no se pudo comprobar, o null si la ruta puede seguir
 * (también cuando una no vino o no existe: eso lo contesta la ruta como siempre).
 */
export async function rechazoPorCosas(request: Request, cosas: Cosa[], cuerpo?: unknown): Promise<Response | null> {
  if (!perfilQuePide(request, cuerpo)) return null;
  const supabase = createAdminClient() as any;
  const duenos: Dueno[] = [];
  for (const [tabla, id] of cosas) {
    if (!id) continue;
    // Como texto, igual que lo arma la consulta de la ruta: así se comprueba la misma fila que ella leería.
    const { data, error } = await supabase.from(tabla).select(COLUMNAS_DE_PERFIL[tabla]).eq("id", String(id)).maybeSingle();
    if (error) {
      // 22P02: la base no reconoce el identificador, así que no hay ninguna fila que cuidar.
      if (error.code === "22P02") continue;
      return respuestaErrorInterno(error, `separación de perfiles: ${tabla}`, 500);
    }
    if (data) duenos.push({ area: data.area, rubroId: data.rubro_id });
  }
  return rechazoDeOtroPerfil(request, duenos, cuerpo);
}
