/**
 * Marca de «primera carga de la sesión» (11/12 · revisión Emil #10).
 *
 * 12/12: las pantallas, tarjetas y filas ahora entran en cada navegación con tiempos de 120 a 240 ms (ver
 * movimiento.css). Esta marca queda para lo que debe pasar una sola vez por sesión, como la cascada del menú
 * lateral. El script en línea marca `<html data-primera="1">` solo la primera vez que se abre el panel en la
 * pestaña (sessionStorage) y la saca apenas termina la entrada. Las hojas la usan siempre dentro de
 * `prefers-reduced-motion: no-preference`.
 */
export const CLAVE_PRIMERA_CARGA = "panel-primera-carga";
/** Lo que dura la marca: la entrada más larga es de 180 ms; queda margen para la primera pintura. */
export const DURACION_MARCA_MS = 900;
/** Duración de la entrada de pantalla, en ms (igual a `--mv-lento`). */
export const DURACION_ENTRADA_MS = 240;

export const SCRIPT_PRIMERA_ENTRADA = `(function(){try{var d=document.documentElement;if(sessionStorage.getItem("${CLAVE_PRIMERA_CARGA}"))return;sessionStorage.setItem("${CLAVE_PRIMERA_CARGA}","1");d.setAttribute("data-primera","1");setTimeout(function(){d.removeAttribute("data-primera");},${DURACION_MARCA_MS});}catch(e){}})();`;
