/**
 * Dónde cae la pantalla de la pared en las fotos de la sala (26/12): sin 3D, las cifras se dibujan encima con la misma
 * perspectiva. Las esquinas (arriba izquierda, arriba derecha, abajo derecha, abajo izquierda) salen de la cámara con
 * que se sacó cada foto. Si se rehacen las fotos con otro encuadre, cambian acá.
 */
type Punto = readonly [number, number];
export type FotoSala = { ancho: number; alto: number; pared: readonly [Punto, Punto, Punto, Punto] };

export const FOTO_ANCHA: FotoSala = { ancho: 2100, alto: 900, pared: [[1204.7, 269.2], [1625.9, 253.7], [1610.9, 506.4], [1201.4, 472.5]] };
export const FOTO_ALTA: FotoSala = { ancho: 780, alto: 1688, pared: [[333.4, 649.7], [697.7, 643.4], [690.4, 858.6], [334.6, 842.2]] };

/** Las mismas condiciones y posiciones que `background-image` y `background-position` en sala.css. */
export function fotoPara(ancho: number, alto: number): { foto: FotoSala; y: number } {
  if (ancho > 760 && ancho > alto) return { foto: FOTO_ANCHA, y: 0.5 };
  return { foto: FOTO_ALTA, y: ancho > 480 ? 0.3 : alto <= 720 ? 0.5 : 0.1 };
}

/** Las cuatro esquinas de la pared en pantalla, con la foto cubriendo `ancho` × `alto`. Pura. */
export function esquinasDePared(ancho: number, alto: number): Punto[] {
  const { foto, y } = fotoPara(ancho, alto);
  const k = Math.max(ancho / foto.ancho, alto / foto.alto);
  return foto.pared.map(([px, py]) => [(ancho - foto.ancho * k) * 0.5 + px * k, (alto - foto.alto * k) * y + py * k]);
}

/** `matrix3d` que lleva un rectángulo de `w` × `h`, con origen arriba a la izquierda, a esas cuatro esquinas. Pura. */
export function matrizHacia(w: number, h: number, [a, b, c, d]: readonly Punto[]): string {
  const dx1 = b[0] - c[0], dx2 = d[0] - c[0], dx3 = a[0] - b[0] + c[0] - d[0];
  const dy1 = b[1] - c[1], dy2 = d[1] - c[1], dy3 = a[1] - b[1] + c[1] - d[1];
  const det = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / det;
  const i = (dx1 * dy3 - dx3 * dy1) / det;
  const n = [(b[0] - a[0] + g * b[0]) / w, (b[1] - a[1] + g * b[1]) / w, 0, g / w, (d[0] - a[0] + i * d[0]) / h, (d[1] - a[1] + i * d[1]) / h, 0, i / h, 0, 0, 1, 0, a[0], a[1], 0, 1];
  return `matrix3d(${n.map((x) => +x.toFixed(8)).join(",")})`;
}
