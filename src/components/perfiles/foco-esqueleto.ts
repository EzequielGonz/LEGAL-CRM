/**
 * El foco del teclado, cuando las tarjetas reales reemplazan al esqueleto (25/12, etapa 1C). El cambio puede pasar
 * antes de que React se active, así que lo anota un script chico de la propia página: qué enlace del esqueleto tenía
 * el foco. Las tarjetas reales tienen los mismos enlaces (misma dirección y mismo nombre).
 */
export const SCRIPT_FOCO_ESQUELETO = `document.addEventListener("focusin",function(e){var t=e.target,a=t&&t.closest&&t.closest("[data-esqueleto-tarjetas] a");window.__focoPerfil=a?{href:a.getAttribute("href"),nombre:a.getAttribute("aria-label")}:null},true)`;

export interface FocoGuardado {
  href: string | null;
  nombre: string | null;
}

/** Devuelve el foco al enlace equivalente, solo si quedó perdido (en el cuerpo de la página). */
export function devolverFoco(lista: ParentNode, activo: Element | null, cuerpo: Element | null, guardado: FocoGuardado | null | undefined): boolean {
  if (!guardado?.href || (activo && activo !== cuerpo)) return false;
  const enlace = Array.from(lista.querySelectorAll("a")).find((a) => a.getAttribute("href") === guardado.href && a.getAttribute("aria-label") === guardado.nombre);
  enlace?.focus();
  return !!enlace;
}
