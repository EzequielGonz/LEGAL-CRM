/**
 * Contraste de color según WCAG 2.x (luminancia relativa y razón entre dos colores). Puro: sin DOM.
 * Lo usan las pruebas que vigilan que el acento como texto (`--d-acento-texto`) pase AA (4,5:1) en los
 * cuatro perfiles y en los dos modos.
 */
export type Rgb = readonly [number, number, number];

/** Lee «217 194 140» (el formato de las variables `--c-*` del panel) o «217, 194, 140». */
export function leerRgb(texto: string): Rgb | null {
  const partes = texto.trim().split(/[\s,]+/).map(Number);
  if (partes.length !== 3 || partes.some((n) => !Number.isFinite(n) || n < 0 || n > 255)) return null;
  return [partes[0], partes[1], partes[2]];
}

function canal(v: number): number {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function luminancia([r, g, b]: Rgb): number {
  return 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b);
}

/** Razón de contraste entre dos colores, de 1 a 21. */
export function razonContraste(a: Rgb, b: Rgb): number {
  const la = luminancia(a);
  const lb = luminancia(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** AA para texto normal (4,5:1) o grande (3:1). */
export function pasaAA(a: Rgb, b: Rgb, grande = false): boolean {
  return razonContraste(a, b) >= (grande ? 3 : 4.5);
}
