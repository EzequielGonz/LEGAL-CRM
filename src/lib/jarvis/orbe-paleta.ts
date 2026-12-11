/**
 * Colores del orbe de Jarvis (11/12 · revisión Emil #12). Antes era violeta, cian y rosa en los cuatro
 * perfiles: lo único fuera de la paleta de cada marca y el sello típico de lo «hecho por IA». Ahora todo
 * sale del acento del perfil (`--c-gold-500`: dorado VITA, naranja Marketing, verde Compara Tu Obra
 * Social…), aclarado u oscurecido. Función pura: la usa el lienzo y la prueba.
 */
export type Rgb = [number, number, number];

const BLANCO: Rgb = [255, 255, 255];
const NOCHE: Rgb = [8, 8, 11];

/** Mezcla `a` hacia `b` en la proporción `t` (0 = a, 1 = b). */
export function mezclar(a: Rgb, b: Rgb, t: number): Rgb {
  const k = Math.max(0, Math.min(1, t));
  return [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * k)) as Rgb;
}

export interface PaletaOrbe {
  /** El acento tal cual. */
  acento: Rgb;
  /** Acento aclarado: brillos y la segunda onda. */
  claro: Rgb;
  /** Acento apagado: la tercera mancha. */
  hondo: Rgb;
  /** Fondo del orbe, del centro al borde: el acento hundido en el negro del panel. */
  fondo: [Rgb, Rgb, Rgb];
}

export function paletaOrbe(acento: Rgb): PaletaOrbe {
  return {
    acento,
    claro: mezclar(acento, BLANCO, 0.45),
    hondo: mezclar(acento, NOCHE, 0.35),
    fondo: [mezclar(acento, NOCHE, 0.45), mezclar(acento, NOCHE, 0.78), mezclar(acento, NOCHE, 0.94)],
  };
}
