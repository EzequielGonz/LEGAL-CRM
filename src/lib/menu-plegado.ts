/**
 * Menú lateral plegado (11/12 · revisión Emil #6). Antes el estado vivía solo en localStorage y se leía
 * después de montar: con el menú plegado, cada carga lo mostraba abierto y lo cerraba, y el contenido
 * saltaba unos 190 px de costado. Ahora se guarda también en una cookie que el servidor lee para pintar
 * el menú ya plegado. Sin dependencias del navegador ni de Next: lo usan el servidor y el cliente.
 */
export const COOKIE_MENU_PLEGADO = "menu-plegado";
/** Un año: es una preferencia de la persona, no una sesión. */
const UN_ANIO_S = 60 * 60 * 24 * 365;

/** El valor guardado («1» plegado) a booleano. Cualquier otra cosa, o nada, es desplegado. */
export function leerPlegado(valor: string | null | undefined): boolean {
  return valor === "1";
}

/** Texto para `document.cookie`. Sin datos personales: solo «0» o «1». */
export function cookiePlegado(plegado: boolean): string {
  return `${COOKIE_MENU_PLEGADO}=${plegado ? "1" : "0"}; path=/; max-age=${UN_ANIO_S}; samesite=lax`;
}
