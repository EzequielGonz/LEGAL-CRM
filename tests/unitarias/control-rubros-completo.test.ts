/**
 * Separación de rubros (25/12): ninguna ruta nueva entra sin que alguien mire a qué rubro deja llegar.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { RUTAS_CONOCIDAS } from "./soporte/rubros-todas";
import { CUBIERTAS as envios } from "./soporte/rubros-rutas-envios";
import { CUBIERTAS as personas } from "./soporte/rubros-rutas-personas";
import { CUBIERTAS as resto } from "./soporte/rubros-rutas-resto";

const enDisco = readdirSync("src/app/api", { recursive: true, encoding: "utf8" })
  .map((r) => r.replace(/\\/g, "/"))
  .filter((r) => r.endsWith("/route.ts"))
  .map((r) => r.slice(0, -"/route.ts".length))
  .sort();

test("toda ruta del panel está anotada: una nueva necesita su control de separación de rubros", () => {
  assert.ok(enDisco.length > 100, "se encuentran las rutas");
  const nuevas = enDisco.filter((r) => !RUTAS_CONOCIDAS.includes(r));
  assert.deepEqual(nuevas, [], "sumales su control en control-rubros-* y anotalas en soporte/rubros-todas.ts");
  assert.deepEqual(RUTAS_CONOCIDAS.filter((r) => !enDisco.includes(r)), [], "estas ya no existen: sacalas de la lista");
});

test("cada ruta con control figura una sola vez entre los tres grupos", () => {
  const todas = [...envios, ...personas, ...resto];
  assert.ok(todas.length > 50, "los tres grupos cargan");
  assert.deepEqual(todas.filter((r, i) => todas.indexOf(r) !== i), [], "repetidas");
  assert.deepEqual(todas.filter((r) => !RUTAS_CONOCIDAS.includes(r)), []);
});
