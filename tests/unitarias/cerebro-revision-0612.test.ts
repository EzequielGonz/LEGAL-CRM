import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/** Revisión de Ingeniería del 06/12: controles sobre el código que no se pueden probar sin la base ni el navegador. */
const leer = (r: string) => readFileSync(join(__dirname, "../..", r), "utf8");

test("seguimientos: se cuentan con count exact (sin leer filas ni chocar con max_rows)", () => {
  const s = leer("src/lib/cerebro/vivo-servidor.ts");
  assert.doesNotMatch(s, /limit\(5000\)/);
  assert.match(s, /count: "exact", head: true/);
  assert.match(s, /const quedan = /);
});

test("pendientes y arreglos: el foco va a la confirmación y vuelve al cerrar", () => {
  const t = leer("src/components/cerebro/tablero-pendientes.tsx");
  assert.match(t, /enfocar\("grupo"\)/);
  assert.match(t, /enfocar\("estado"\)/);
  assert.match(t, /ref=\{marcarPrimero\}/);
  assert.match(t, /ref=\{estadoRef\} tabIndex=\{-1\}/);
  const f = leer("src/components/cerebro/cerebro-funciona.tsx");
  assert.match(f, /aria-describedby=\{tituloId\}/);
  assert.match(f, /enfocar\("si"\)/);
  assert.doesNotMatch(f, /<span className="cz-sr">\{item\.titulo\}<\/span>/);
});

test("visor de la memoria: los números de línea no se tabulan y tienen contraste AA", () => {
  const a = leer("src/app/cerebro/archivo/page.tsx");
  assert.match(a, /tabIndex=\{-1\}/);
  assert.match(a, /text-slate-400/);
  assert.doesNotMatch(a, /text-right text-slate-500/);
});
