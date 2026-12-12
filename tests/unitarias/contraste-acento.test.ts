/**
 * El acento como texto (`--d-acento-texto` = paso 700 de la paleta del perfil) pasa AA en los cuatro perfiles y
 * en los dos modos. En oscuro la escala se invierte (`tema-premium.css`); en claro manda `renovacion.css`.
 * Comprobado también en producción el 11/12: oscuro 217 194 140 (10,7:1 sobre la tarjeta), claro 128 101 44.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { leerRgb, pasaAA, razonContraste, type Rgb } from "@/lib/diseno/contraste";

const TARJETA_OSCURA: Rgb = [18, 18, 25];
const FONDO_OSCURO: Rgb = [8, 8, 11];
const BLANCO: Rgb = [255, 255, 255];
const PERFILES = ["juridico", "coberturas_medicas", "agencia_0km", "marketing"];

function paso(css: string, selector: string, n: number): Rgb {
  const i = css.indexOf(selector);
  assert.ok(i >= 0, `falta el bloque ${selector}`);
  const bloque = css.slice(i, css.indexOf("}", i));
  const m = bloque.match(new RegExp(`--c-gold-${n}:\\s*([0-9 ]+);`));
  assert.ok(m, `falta --c-gold-${n} en ${selector}`);
  const rgb = leerRgb(m[1]);
  assert.ok(rgb);
  return rgb;
}

test("la razón de contraste coincide con WCAG", () => {
  assert.equal(Math.round(razonContraste([0, 0, 0], BLANCO)), 21);
  assert.equal(razonContraste(BLANCO, BLANCO), 1);
  assert.equal(leerRgb("1 2"), null);
  assert.deepEqual(leerRgb("217, 194, 140"), [217, 194, 140]);
});

test("acento como texto en oscuro: AA sobre la tarjeta y el fondo, en los cuatro perfiles", () => {
  const css = readFileSync("src/app/tema-premium.css", "utf8");
  for (const p of PERFILES) {
    const c = paso(css, `html[data-modo="oscuro"] [data-tema="${p}"]`, 700);
    assert.ok(pasaAA(c, TARJETA_OSCURA), `${p}: ${razonContraste(c, TARJETA_OSCURA).toFixed(2)}:1 sobre la tarjeta`);
    assert.ok(pasaAA(c, FONDO_OSCURO), `${p}: ${razonContraste(c, FONDO_OSCURO).toFixed(2)}:1 sobre el fondo`);
  }
});

test("acento como texto en claro: AA sobre blanco, en los cuatro perfiles", () => {
  const css = readFileSync("src/app/renovacion.css", "utf8");
  for (const p of PERFILES) {
    const c = paso(css, `[data-tema="${p}"] {`.replace('[data-tema="juridico"] {', ':root, [data-tema="juridico"] {'), 700);
    assert.ok(pasaAA(c, BLANCO), `${p}: ${razonContraste(c, BLANCO).toFixed(2)}:1 sobre blanco`);
  }
});
