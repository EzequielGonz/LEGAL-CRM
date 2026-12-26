/* ───────────── Tarjeta de perfil: colores de marca bien leídos (10/12) ─────────────
 * Retoque visual (plan C). La banda de cada tarjeta deja el «gradient mesh» de colores
 * inventados (rechazado: «ese fondo raro no») y usa la paleta propia de la marca, del
 * más oscuro al segundo, con una línea del acento. La placa del logo toma el fondo que
 * pide cada marca (`.claude/referencias/redes/marcas.md`). Puro y con pruebas.
 */
import { MARCAS, contraste, marcaDe, temaDe, type SlugPerfil } from "./marca";

/** Fondo de la placa del logo según la guía de cada marca. */
export const PLACA_LOGO: Record<SlugPerfil, string> = {
  juridico: "#0E1218", // noche: fondo del logo oficial de VITA sobre oscuro
  coberturas_medicas: "#003D3B", // verde oficial del logo
  agencia_0km: "#000521",
  marketing: "#1B1B1B",
};

export interface EstiloTarjeta {
  /** Fondo de la banda (degradé de `fondo` a `fondo2`). */
  fondo: string;
  fondo2: string;
  /** Línea fina del acento de la marca, debajo de la banda. */
  linea: string;
  /** Letra de la banda: clara u oscura, la que dé AA sobre los dos fondos. */
  texto: string;
  placa: string;
}

const HEX = /^#[0-9a-f]{6}$/i;
const CLARO = "#F6F4EE";
const OSCURO = "#0B0D12";

/** Colores de la banda y la placa de una tarjeta. `acentoPropio` es el color elegido con el lápiz, si hay. */
export function estiloTarjeta(slug: unknown, acentoPropio?: unknown): EstiloTarjeta {
  const s = temaDe(slug);
  const m = marcaDe(s);
  const fondo = m.paleta[0];
  const fondo2 = m.paleta[1] ?? m.paleta[0];
  const propio = typeof acentoPropio === "string" && HEX.test(acentoPropio.trim()) ? acentoPropio.trim() : null;
  const minimo = (t: string) => Math.min(contraste(t, fondo), contraste(t, fondo2));
  return {
    fondo,
    fondo2,
    linea: propio ?? MARCAS[s].acento,
    texto: minimo(CLARO) >= minimo(OSCURO) ? CLARO : OSCURO,
    placa: PLACA_LOGO[s],
  };
}
