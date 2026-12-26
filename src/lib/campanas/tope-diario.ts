/**
 * Tope diario de envíos de una campaña (11/12, QA B4). Pura: se prueba sola.
 *
 * Qué pasaba: al llegar al tope del día, una campaña de Wasender frenaba solo ese día y seguía sola a la mañana
 * siguiente, pero una de Meta quedaba «pausada» con el motivo «Límite diario alcanzado» y nadie la reanudaba
 * (Coberturas quedó así desde el 09/12). Ahora las dos hacen lo mismo: el tope frena el día, no la campaña; al día
 * siguiente, dentro de la ventana de envío (lunes a sábado, horario de la campaña y calendario), sigue sola.
 *
 * No cambia ninguna otra pausa: 131042, la calidad roja de la línea y las pausas a mano del dueño siguen manuales.
 * (19/12: el 131049 ya no pausa nada; esas personas vuelven solas a la cola a los 4 días.)
 */

/** Motivo con el que el código viejo pausaba las campañas de Meta. Las que ya quedaron así las reanuda el dueño. */
export const MOTIVO_PAUSA_TOPE_DIARIO_VIEJO = "Límite diario alcanzado";

export interface TopeDiarioAlcanzado {
  /** Siempre false: el tope diario no pausa la campaña (ni en Meta ni en Wasender). */
  pausar: false;
  detalle: string;
}

/** null = todavía puede enviar hoy (o no tiene tope). */
export function topeDiarioDeCampana(e: { proveedor: "meta" | "wasender"; enviadosHoy: number | null | undefined; limite: number | null | undefined }): TopeDiarioAlcanzado | null {
  if (!e.limite || e.limite <= 0) return null;
  if (e.enviadosHoy == null || e.enviadosHoy < e.limite) return null;
  return { pausar: false, detalle: `La campaña llegó a su límite de ${e.limite} envíos por hoy. Mañana sigue sola.` };
}
