/**
 * Cada rubro separado en las rutas del asistente (26/12). Cada función devuelve la respuesta lista (403 si es de
 * otro perfil, 500 si no se pudo comprobar) o null si puede seguir. Las reglas son las de separacion-perfiles.ts.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { SLUGS_PERFIL, type SlugPerfil } from "@/lib/marca";
import { perfilQuePide, rechazoDeOtroPerfil, type Dueno } from "@/lib/separacion-perfiles";

/** Lo que junta los cuatro perfiles (la charla y los planes generales). */
export const LOS_CUATRO: Dueno[] = SLUGS_PERFIL.map((perfil) => ({ perfil }));

/** Solo la página de origen: ni lo que declara el pedido ni el último perfil recordado. */
function soloLaPantalla(request: Request): Request {
  const referer = request.headers.get("referer");
  return new Request(new URL("/", request.url), { headers: referer ? { referer } : {} });
}

/** El perfil de la pantalla desde la que se pide; null en una pantalla general o si no se sabe. */
export const perfilDeLaPantalla = (request: Request): SlugPerfil | null => perfilQuePide(soloLaPantalla(request));

export const rechazoDesdeLaPantalla = (request: Request, duenos: Dueno | Dueno[]) => rechazoDeOtroPerfil(soloLaPantalla(request), duenos);

/** La lista de charlas pedida: la de un perfil o, sin perfil, la general de los cuatro. */
export const rechazoDeLista = (request: Request, perfil: SlugPerfil | null) => rechazoDesdeLaPantalla(request, perfil ? { perfil } : LOS_CUATRO);

export function noSeComprobo(donde: string, detalle: unknown): Response {
  console.error(`[asistente/separacion] ${donde}`, detalle);
  return Response.json({ error: "No se pudo comprobar de qué perfil es, así que no se hizo nada. Probá de nuevo." }, { status: 500 });
}

/**
 * Jarvis flotante con «Los cuatro perfiles» elegido: la persona pidió trabajar sobre los cuatro desde la pantalla en la
 * que está, así que sus confirmaciones y descartes no se comparan con esa pantalla.
 */
export function eligioLosCuatro(request: Request, cuerpo?: unknown): boolean {
  return (cuerpo as { alcance?: unknown } | null | undefined)?.alcance === "todos" || new URL(request.url).searchParams.get("alcance") === "todos";
}

/** La propuesta guardada dice su rubro. Si no existe, contesta la ruta como siempre. */
export async function rechazoDePropuesta(request: Request, id: string, cuerpo?: unknown): Promise<Response | null> {
  const { data, error } = await createAdminClient().from("asistente_acciones" as any).select("rubro_id").eq("id", id).maybeSingle();
  if (error) return noSeComprobo("propuesta", error.message);
  return data ? rechazoDeOtroPerfil(request, { rubroId: (data as any).rubro_id }, cuerpo) : null;
}

/** La charla guardada dice de qué lista es. Si no existe, contesta la ruta como siempre. */
export async function rechazoDeCharla(request: Request, id: string, cuerpo?: unknown): Promise<Response | null> {
  const { data, error } = await createAdminClient().from("asistente_charlas" as any).select("perfil").eq("id", id).maybeSingle();
  if (error) return noSeComprobo("charla", error.message);
  if (!data) return null;
  const perfil = (data as any).perfil as SlugPerfil | null;
  return rechazoDeLista(request, perfil) ?? (perfil ? rechazoDeOtroPerfil(request, { perfil }, cuerpo) : null);
}
