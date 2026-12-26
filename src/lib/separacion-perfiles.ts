/**
 * Cada rubro separado, del lado del servidor (25/12): una ruta que toca algo de un perfil comprueba que quien
 * pide esté en ese perfil. Civil y Penal son el mismo perfil (Jurídico). Pura: se prueba sola.
 *
 * El perfil de quien pide sale de lo que manda la pantalla (cuerpo), de la dirección (`?perfil=`) o de la página
 * de origen. El último perfil recordado (cookie) solo se usa si el pedido no viene de ninguna página: una página
 * que no dice su perfil (una ficha, un chat por id, Perfiles o Salud) puede convivir con otra pestaña que dejó
 * otro recordado, y ahí adivinar trabaría a la persona. Sin ningún dato (tareas programadas, avisos) no hay
 * contra qué comparar y el pedido sigue.
 */
import { AREAS_DE_PERFIL_CAMPANA } from "@/lib/campanas/areas-perfil";
import { perfilDelPedido } from "@/lib/campanas/perfil-campana";
import { esSlugPerfil, type SlugPerfil } from "@/lib/marca";
import { COOKIE_PERFIL } from "@/lib/perfil-ruta";
import { RUBRO_IDS } from "@/lib/rubros";

export const TEXTO_DE_OTRO_PERFIL = "Eso es de otro perfil: desde acá no se ve ni se toca. Abrilo desde su perfil.";

/** De qué es la cosa: por área (`civil`, `marketing`…), por rubro (id) o directamente por perfil. */
export interface Dueno {
  area?: string | null;
  rubroId?: string | null;
  perfil?: string | null;
}

export function perfilDeArea(area: string | null | undefined): SlugPerfil | null {
  if (!area) return null;
  const par = Object.entries(AREAS_DE_PERFIL_CAMPANA).find(([, areas]) => areas.includes(area));
  return par ? (par[0] as SlugPerfil) : null;
}

export function perfilDeRubroId(id: string | null | undefined): SlugPerfil | null {
  const par = Object.entries(RUBRO_IDS).find(([, valor]) => valor === id);
  return par ? (par[0] as SlugPerfil) : null;
}

/** El perfil de una cosa. El rubro manda sobre el área; null si no es de ningún perfil. */
export function perfilDelDueno(dueno: Dueno): SlugPerfil | null {
  if (dueno.perfil && esSlugPerfil(dueno.perfil)) return dueno.perfil;
  return perfilDeRubroId(dueno.rubroId) ?? perfilDeArea(dueno.area);
}

function perfilRecordado(cookie: string | null): SlugPerfil | null {
  const valor = new RegExp(`(?:^|;\\s*)${COOKIE_PERFIL}=([^;]+)`).exec(cookie ?? "")?.[1];
  return valor && esSlugPerfil(valor) ? valor : null;
}

/** Las pantallas del teléfono viven en `/telefono/<perfil>`. */
function perfilDelTelefono(referer: string | null, url: string): SlugPerfil | null {
  if (!referer) return null;
  try {
    const u = new URL(referer);
    if (u.origin !== new URL(url).origin) return null;
    const slug = /^\/telefono\/([^/]+)/.exec(u.pathname)?.[1];
    return slug && esSlugPerfil(slug) ? slug : null;
  } catch {
    return null;
  }
}

/** Pantallas que juntan los cuatro aunque la dirección traiga `?perfil=`: no dicen de qué perfil se pide. */
function esPantallaDeLosCuatro(referer: string | null): boolean {
  try {
    return !!referer && new URL(referer).pathname === "/asistente";
  } catch {
    return false;
  }
}

/** Desde qué perfil se pide, o null si el pedido no lo dice. */
export function perfilQuePide(request: Request, cuerpo?: unknown): SlugPerfil | null {
  const referer = request.headers.get("referer");
  const pagina = esPantallaDeLosCuatro(referer) ? null : referer;
  const dicho = perfilDelPedido({ cuerpo, url: request.url, referer: pagina }) ?? perfilDelTelefono(pagina, request.url);
  if (dicho) return dicho;
  return referer ? null : perfilRecordado(request.headers.get("cookie"));
}

/**
 * ¿Se pide desde otro perfil? Devuelve la respuesta 403 lista (sin ningún dato de la cosa), o null si puede
 * seguir. Con varios dueños (por ejemplo, un contacto y su cita) tienen que coincidir todos.
 */
export function rechazoDeOtroPerfil(request: Request, duenos: Dueno | Dueno[], cuerpo?: unknown): Response | null {
  const pide = perfilQuePide(request, cuerpo);
  if (!pide) return null;
  const ajeno = [duenos].flat().some((d) => {
    const perfil = perfilDelDueno(d);
    return perfil !== null && perfil !== pide;
  });
  return ajeno ? Response.json({ error: TEXTO_DE_OTRO_PERFIL }, { status: 403 }) : null;
}
