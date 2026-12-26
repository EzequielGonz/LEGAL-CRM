/**
 * Entrada animada solo en la primera carga de la sesión (11/12 · revisión Emil #10).
 *
 * Las pantallas de uso diario (Hoy, Chats, Contactos, Campañas) se abren decenas de veces por día: animarlas en
 * cada navegación hacía sentir lento el panel. Este script en línea marca `<html data-primera="1">` solo la primera
 * vez que se abre el panel en la pestaña (sessionStorage) y saca la marca apenas termina la entrada, así las
 * navegaciones de adentro y las recargas siguientes aparecen sin animación. Las hojas de estilo animan la entrada
 * solo bajo `html[data-primera]` y siempre dentro de `prefers-reduced-motion: no-preference`.
 */
export const CLAVE_PRIMERA_CARGA = "panel-primera-carga";
/** Lo que dura la marca: la entrada más larga es de 180 ms; queda margen para la primera pintura. */
export const DURACION_MARCA_MS = 900;
/** Duración de la entrada de pantalla, en ms (Emil: lo que se usa a cada rato, menos de 200 ms). */
export const DURACION_ENTRADA_MS = 170;

export const SCRIPT_PRIMERA_ENTRADA = `(function(){try{var d=document.documentElement;if(sessionStorage.getItem("${CLAVE_PRIMERA_CARGA}"))return;sessionStorage.setItem("${CLAVE_PRIMERA_CARGA}","1");d.setAttribute("data-primera","1");setTimeout(function(){d.removeAttribute("data-primera");},${DURACION_MARCA_MS});}catch(e){}})();`;
