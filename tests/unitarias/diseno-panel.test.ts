import { test } from "node:test";
import assert from "node:assert/strict";
import { contraste, mezclar } from "@/lib/premium/contraste";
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
    // Peor caso de las estrellas de noche (quietas desde el 20/12): un punto blanco en su máxima opacidad.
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

test("panel · de noche las estrellas quedan quietas, sin deriva infinita (20/12, una sola capa)", () => {
  // Guía única §5: nada que se mueva solo mientras se lee. Plan rector 2.3: estrellas en oscuro, cielo en claro.
  const sinComentarios = css.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(sinComentarios, /deriva-estelar/);
  const noche = sinComentarios.split('html[data-modo="oscuro"] :is(.marco-panel, .sala-perfil, .cl-pagina)::before {')[1]?.split("}")[0];
  assert.ok(noche, "falta la capa de estrellas de noche");
  assert.match(noche, /background: url\("data:image\/svg\+xml/);
  assert.match(noche, /opacity: 0\.22;/);
  assert.doesNotMatch(sinComentarios, /cl-pagina\)::before\s*\{[^}]*animation:/);
});
