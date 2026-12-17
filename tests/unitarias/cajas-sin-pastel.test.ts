import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// 4/12 · auditoría, orden del dueño «sin pastel»: las cajas de cifras usan la superficie del panel y el acento del rubro.
test("cajas de cifras: la superficie es neutra y el color del rubro va solo en el anillo y la barra más alta", () => {
  const css = readFileSync("src/app/vivo.css", "utf8");
  const tramo = css.slice(css.lastIndexOf("«sin pastel»"));
  assert.match(tramo, /html \.vv-celda \{[^}]*--vv-fondo: #1b1d26;[^}]*--vv-tinta: #f3f4fa;/s);
  assert.match(tramo, /html\[data-modo="claro"\] \.vv-celda \{[^}]*--vv-fondo: #ffffff;/s);
  assert.match(tramo, /\.pm-anillo__arco \{ stroke: rgb\(var\(--c-gold-400\)\) !important;/);
  // Ningún color pastel dentro del bloque nuevo.
  assert.doesNotMatch(tramo, /--vv-(violeta|rosa|amarillo|agua|lila|celeste)|#bcb9d2|#d6c4cc|#bdd1cb|#d9d1ba|#c0ceda/);
});
