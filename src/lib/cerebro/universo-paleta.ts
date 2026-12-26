/**
 * Paleta del universo del Cerebro (12/12). Oscuro con el dorado del 22/11, el que le gusta al dueño:
 * los dorados salen de la escala `--c-gold-*` del panel (globals.css); el resto son tonos cálidos y
 * profundos (ámbar, cobre, bronce, champán). Nada de pasteles ni neón cian o violeta. Viven acá, en
 * números, porque los usa la escena 3D (Three.js no lee variables de CSS).
 */
export const PALETA_UNIVERSO = {
  /** Fondo del espacio: casi negro, apenas cálido. */
  fondo: 0x050508,
  /** --c-gold-300 / 400 / 500 / 600 / 700. */
  oro300: 0xdcc88e,
  oro400: 0xd0b56e,
  oro500: 0xc9a85a,
  oro600: 0xad8c42,
  oro700: 0x7a6029,
  /** Centro del núcleo, casi blanco cálido. */
  brasa: 0xfff1cf,
  ambar: 0xd98a3a,
  cobre: 0xa8603a,
  bronce: 0x8a6a42,
  champan: 0xe9d6ad,
  /** Lo apagado o sin dato: gris cálido, sin brillo. */
  apagado: 0x4b463d,
  /** Orden rechazada o fallida: cobre oscuro (siempre con palabra en el panel, nunca solo color). */
  frenada: 0xb4533a,
  estrella: 0xf4ead2,
} as const;

/** Tono de cada planeta (siempre cálido; la marca va en el nombre, no en el fondo). */
export const TONO_PLANETA = {
  juridico: { base: PALETA_UNIVERSO.oro500, brillo: PALETA_UNIVERSO.oro300 },
  marketing: { base: PALETA_UNIVERSO.ambar, brillo: PALETA_UNIVERSO.oro400 },
  coberturas_medicas: { base: PALETA_UNIVERSO.champan, brillo: PALETA_UNIVERSO.brasa },
  agencia_0km: { base: PALETA_UNIVERSO.cobre, brillo: PALETA_UNIVERSO.ambar },
} as const;

/** Tono de cada grupo de órganos. */
export const TONO_GRUPO = {
  memoria: PALETA_UNIVERSO.champan,
  gobierno: PALETA_UNIVERSO.oro400,
  manos: PALETA_UNIVERSO.ambar,
} as const;
