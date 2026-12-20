import { test } from "node:test";
import assert from "node:assert/strict";
import { contraste } from "@/lib/premium/contraste";
import { seccionCss } from "./apoyo-hoja-panel";

const css = seccionCss("retoque");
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

test("panel · de noche no hay capa de estrellas ni deriva infinita (20/12, una sola capa)", () => {
  // Guía única §5 y §9: nada que se mueva solo mientras se lee, ni fondos encimados. De día queda la bruma quieta.
  assert.doesNotMatch(css, /deriva-estelar/);
  assert.match(css, /html\[data-modo="oscuro"\] :is\(\.marco-panel, \.sala-perfil, \.cl-pagina\)::before \{ content: none; \}/);
  assert.doesNotMatch(css.replace(/\/\*[\s\S]*?\*\//g, ""), /cl-pagina\)::before\s*\{[^}]*animation:/);
});
