/**
 * 11/12 (Dirección): lanzar, pausar y volver a la cola los limitados por Meta (131049) tocan una campaña por su
 * id. Sabiendo el id, desde un perfil se podía tocar la campaña de otro rubro. Estas reglas puras sacan el perfil
 * del pedido (cuerpo, `?perfil=` o la página desde la que se pidió) y comprueban que el área de la campaña sea de
 * ese perfil. Sin perfil, no se toca (400); de otro perfil, 403.
 */
import { AREAS_DE_PERFIL_CAMPANA } from "./areas-perfil";
import { perfilDeReferente } from "@/lib/perfil-ruta";
import { esSlugPerfil, type SlugPerfil } from "@/lib/marca";

export { AREAS_DE_PERFIL_CAMPANA };

/** Perfil del pedido: primero el cuerpo, después `?perfil=`, después la página que lo pidió (mismo sitio). */
export function perfilDelPedido(entrada: { cuerpo?: unknown; url: string; referer?: string | null }): SlugPerfil | null {
  const delCuerpo = (entrada.cuerpo as { perfil?: unknown } | null | undefined)?.perfil;
  if (typeof delCuerpo === "string" && esSlugPerfil(delCuerpo)) return delCuerpo;
  let origen = "";
  try {
    const u = new URL(entrada.url);
    origen = u.origin;
    const q = u.searchParams.get("perfil");
    if (q && esSlugPerfil(q)) return q;
  } catch {
    return null;
  }
  return perfilDeReferente(entrada.referer ?? null, origen);
}

/** ¿La campaña (por su área) es de ese perfil? */
export function campanaEsDelPerfil(area: string | null | undefined, perfil: SlugPerfil): boolean {
  return !!area && (AREAS_DE_PERFIL_CAMPANA[perfil] ?? []).includes(area);
}

/** Respuesta para la ruta: null si puede seguir, o el error con su código. */
export function controlPerfilCampana(area: string | null | undefined, perfil: SlugPerfil | null): { status: 400 | 403; error: string } | null {
  if (!perfil) return { status: 400, error: "Falta el perfil: abrí la campaña desde su perfil y probá de nuevo." };
  if (!campanaEsDelPerfil(area, perfil)) return { status: 403, error: "Esa campaña es de otro perfil: desde acá no se toca." };
  return null;
}

export function validarPedidoCampana(area: string | null, request: Request, cuerpo: unknown) {
  return controlPerfilCampana(area, perfilDelPedido({ cuerpo, url: request.url, referer: request.headers.get("referer") }));
}
