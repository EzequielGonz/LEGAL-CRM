import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

/**
 * Arnés de diseño (12/12, cerebro/diseno-panel.md §8): estas cuentas no pueden subir.
 * Cuando una baja por un arreglo, se baja el tope en la misma entrega (el número nuevo queda fijo).
 */
const TOPES = {
  tamanosAMano: 84, // text-[13px] y parecidos en componentes
  coloresSueltos: 518, // #rrggbb dentro de .tsx
  outlineNone: 5, // outline: none / 0 en las hojas de estilo
  familiasDeLetra: 16, // declaraciones font-family distintas
  importantes: 319, // !important en las hojas de estilo
};

function archivos(dir: string, ext: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const r = join(dir, n);
    if (statSync(r).isDirectory()) archivos(r, ext, out);
    else if (r.endsWith(ext)) out.push(r);
  }
  return out;
}
const contar = (textos: string[], re: RegExp) => textos.reduce((n, t) => n + (t.match(re)?.length ?? 0), 0);

const tsx = archivos("src", ".tsx").map((f) => readFileSync(f, "utf8"));
const css = readdirSync("src/app").filter((f) => f.endsWith(".css")).map((f) => readFileSync(join("src/app", f), "utf8"));

test("diseño: no suben los tamaños de letra puestos a mano", () => {
  assert.ok(contar(tsx, /text-\[[0-9.]+(px|rem)\]/g) <= TOPES.tamanosAMano);
});
test("diseño: no suben los colores sueltos en componentes", () => {
  const hex = archivos("src/components", ".tsx").concat(archivos("src/app", ".tsx")).map((f) => readFileSync(f, "utf8"));
  assert.ok(contar(hex, /#[0-9a-fA-F]{6}\b/g) <= TOPES.coloresSueltos);
});
test("diseño: no se saca el foco sin reemplazo nuevo", () => {
  assert.ok(contar(css, /outline:\s*(none|0)/g) <= TOPES.outlineNone);
});
test("diseño: no se suman familias de letra", () => {
  const familias = new Set(css.flatMap((t) => t.match(/font-family:[^;]+/g) ?? []));
  assert.ok(familias.size <= TOPES.familiasDeLetra);
});
test("diseño: no suben los !important", () => {
  assert.ok(contar(css, /!important/g) <= TOPES.importantes);
});
