import { readFileSync } from "node:fs";

/** 20/12 · una sola capa: las 12 hojas globales quedaron fundidas en esta, en el mismo orden. */
export const HOJA_PANEL = "src/app/panel-base.css";
const RAYA = "=".repeat(96);

/**
 * Texto de una sección de `panel-base.css`, por el nombre de la hoja que era antes (p. ej. «retoque»).
 * Las pruebas que miraban una hoja siguen mirando solo su parte, así no confunden reglas de otra sección.
 */
export function seccionCss(hoja: string): string {
  const css = readFileSync(HOJA_PANEL, "utf8");
  const marca = `(antes «${hoja}.css»;`;
  const i = css.indexOf(marca);
  if (i < 0) throw new Error(`falta la sección de ${hoja}.css en ${HOJA_PANEL}`);
  const desde = css.indexOf("*/", i) + 2;
  const fin = css.indexOf(`\n/* ${RAYA}`, desde);
  return css.slice(desde, fin < 0 ? undefined : fin);
}
