/**
 * Movimiento del panel (12/12): lo que comparten el componente `Movimiento` y la hoja `movimiento.css`.
 *
 * Las cifras de tiempo son las mismas de los tokens `--mv-*` de la hoja (una prueba las compara). Todo el
 * panel se mueve con una sola familia: 120 a 240 ms, solo transform y opacity.
 */

/** Tiempos en ms, iguales a los tokens de `movimiento.css`. */
export const MV = {
  instantaneo: 120,
  rapido: 160,
  base: 200,
  lento: 240,
  escena: 480,
  /** Pausa entre piezas de una cascada. */
  paso: 30,
  pasoFila: 20,
} as const;

/** Cuántas piezas cuentan en una cascada: de la siguiente en adelante entran todas juntas. */
export const TOPE_TARJETAS = 5;
export const TOPE_FILAS = 7;

/** Cuánto tiempo, después de navegar, se vigilan piezas que llegan tarde (la pantalla carga en partes). */
export const VENTANA_LLEGADAS_MS = 10_000;
/** Si el observador no respondió, lo que está a la vista se muestra igual pasado este tiempo. */
export const RESCATE_MS = 2_500;

export type TipoAparece = "tarjeta" | "fila";

/** Lugar en la cascada (ya con el tope): es el valor de `--mv-i`. */
export function lugarEnCascada(indice: number, tipo: TipoAparece): number {
  const tope = tipo === "fila" ? TOPE_FILAS : TOPE_TARJETAS;
  if (!Number.isFinite(indice) || indice < 0) return 0;
  return Math.min(Math.floor(indice), tope);
}

/** Demora de una pieza en ms según su lugar. La cascada completa no pasa de 400 ms con la animación de 240. */
export function demoraMs(indice: number, tipo: TipoAparece): number {
  return lugarEnCascada(indice, tipo) * (tipo === "fila" ? MV.pasoFila : MV.paso);
}

/** Piezas que entran una a una cuando aparecen en pantalla. Solo las que no traen su propia entrada. */
export const SELECTOR_FILAS = [
  "table tbody tr:not(.ct-fila)",
  ":is(ul.divide-y, ul.hy-semana, ul.hy-decidir, ul.ac-fila, ul.cc-metricas) > li",
  ".cc-fila",
  ".ficha-cartera",
  ".czf-lista > li",
].join(", ");

export const SELECTOR_TARJETAS = [
  ".d-tarjeta",
  ".pm-tarjeta:not(.pm-aparece)",
  ".tarjeta-luz",
  ".card-lift",
  ".cc-ficha",
  ".rs-card",
  ".rs-hoy",
  ".rs-total",
  ".ct-citas-dia",
  "ul.grid > li",
  ".czf-ancho > :is(.czf-bloque-pag, .czf-cab)",
  ".czf-tarjetas > li",
  ".czf-secciones > li",
  ":is(section, article, form, details)[class*='rounded-xl'][class*='border']",
  ":is(section, article, form, details)[class*='rounded-2xl'][class*='border']",
  "div[class*='rounded-xl'][class*='border']",
  "div[class*='rounded-2xl'][class*='border']",
].join(", ");

/** Lo que nunca se anima por su cuenta: diálogos, hojas, el menú, el ingreso y lo que lo pide. */
export const SELECTOR_EXCLUIDOS = [
  "dialog",
  "[role='dialog']",
  "[aria-modal='true']",
  "[data-sin-movimiento]",
  "[data-sin-entrada]",
  "#menu-perfil",
  ".pin-tarjeta",
  ".entrada-ingreso",
  ".cc-hilo",
  "[aria-hidden='true']",
].join(", ");

/**
 * Script en línea del `<head>`: marca `data-oculto` mientras la pestaña no se ve, así las hojas pausan todas las
 * animaciones (la regla está en movimiento.css). Corto a propósito: corre antes de pintar.
 */
export const SCRIPT_VISIBILIDAD =
  '(function(){try{var d=document.documentElement,f=function(){if(document.hidden)d.setAttribute("data-oculto","1");else d.removeAttribute("data-oculto");};document.addEventListener("visibilitychange",f);f();}catch(e){}})();';
