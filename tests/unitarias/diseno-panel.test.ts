import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { contraste, mezclar } from "@/lib/premium/contraste";

const css = readFileSync("src/app/retoque.css", "utf8");
const panel = ":is(.marco-panel, .sala-perfil, .cl-pagina)";
function colores(selector: string): Record<string, string> {
  const bloque = css.split(selector + " {")[1]?.split("}")[0];
  assert.ok(bloque, selector);
  return Object.fromEntries(Array.from(bloque.matchAll(/--e-([a-z0-9-]+): (#[0-9a-f]{6});/gi), ([, nombre, valor]) => [nombre, valor]));
}
const claro = colores(`html[data-modo] ${panel}`);
const oscuro = { ...claro, ...colores(`html[data-modo="oscuro"] ${panel}`) };

for (const [modo, c] of Object.entries({ claro, oscuro })) {
  test(`panel ${modo} · contraste del texto, acciones, bordes y foco`, () => {
    const fondos = [c.fondo, c.superficie, c["superficie-2"], c["oro-suave"]];
    // Peor caso de la deriva nocturna, un punto blanco en su máxima opacidad.
    if (modo === "oscuro") fondos.push(mezclar("#ffffff", 0.22, c.fondo));
    for (const fondo of fondos) {
      function comprobar(token: string, minimo: number) {
        const relacion = contraste(c[token], fondo);
        assert.ok(relacion >= minimo, `${token} sobre ${fondo} da ${relacion.toFixed(2)} (mínimo ${minimo})`);
      }
      comprobar("texto", 7);
      for (const token of ["texto-2", "oro-texto", "error", "ok", "aviso", "info"]) comprobar(token, 4.5);
      for (const token of ["control", "aro-fuerte"]) comprobar(token, 3);
    }
    assert.ok(contraste(c["tinta-oro"], c.oro) >= 7);
  });
}

test("panel · la deriva se activa solo si se permite el movimiento", () => {
  const reglas = css.match(/@keyframes deriva-estelar \{([\s\S]*?)\n\}/)?.[1];
  assert.ok(reglas);
  assert.deepEqual([...new Set(Array.from(reglas.matchAll(/([a-z-]+):/g), m => m[1]))].sort(), ["opacity", "transform"]);
  assert.match(css, /@media \(prefers-reduced-motion: no-preference\)\s*\{\s*html\[data-modo="oscuro"\][^{]+::before\s*\{\s*animation: deriva-estelar (?:[6-9]\d|1[01]\d|120)s /);
  assert.equal(css.split("animation: deriva-estelar").length - 1, 1);
});
