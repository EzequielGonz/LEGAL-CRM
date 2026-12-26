/**
 * Dónde entra Jarvis en la pantalla (plano 02, 3.3). Puro.
 *  - `columna`: al costado, sin bloquear el resto · `ficha`: ocupa el lugar de la ficha del chat
 *  - `hoja`: encima, con el foco adentro · `entera`: toda la pantalla (celular)
 */
export type LugarJarvis = "columna" | "ficha" | "hoja" | "entera";

export const ANCHO_JARVIS = 380;
/** Con menos que esto, el contenido de al lado queda ilegible. */
export const MINIMO_CONTENIDO = 760;
const CELULAR = 768;
const CON_FICHA = 1280;

/** `anchoContenido` es lo que ocupa el contenido hoy, sin el menú. `conFicha`: es un chat con la ficha al lado. */
export function lugarDeJarvis(o: { anchoPantalla: number; anchoContenido: number; conFicha: boolean }): LugarJarvis {
  if (o.anchoPantalla < CELULAR) return "entera";
  if (o.conFicha && o.anchoPantalla >= CON_FICHA) return "ficha";
  return o.anchoContenido - ANCHO_JARVIS >= MINIMO_CONTENIDO ? "columna" : "hoja";
}
