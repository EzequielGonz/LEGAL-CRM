import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rotuloParaTuOk } from "@/lib/oficina/panel";

/**
 * Auditoría de Codex (12/12): la Oficina mostraba «Para tu OK» aunque no hubiera nada esperando al dueño.
 * Las entregas de la empresa las aprueba su comité de auditoría; el pedido de decisión solo va cuando de
 * verdad hay algo esperando.
 */

test("para tu OK: con cero no se pide el OK", () => {
  const r = rotuloParaTuOk(0);
  assert.equal(r.titulo, "Nada espera tu OK");
  assert.equal(r.cuenta, null);
  assert.equal(r.resumen, "nada espera tu OK");
  assert.ok(!/Para tu OK/.test(r.titulo));
});

test("para tu OK: con entregas, el título y la cantidad", () => {
  assert.deepEqual(rotuloParaTuOk(1), { titulo: "Para tu OK", cuenta: 1, resumen: "1 entrega para tu OK" });
  assert.deepEqual(rotuloParaTuOk(3), { titulo: "Para tu OK", cuenta: 3, resumen: "3 entregas para tu OK" });
});

test("para tu OK: valores raros cuentan como cero", () => {
  for (const n of [-2, Number.NaN, Number.POSITIVE_INFINITY]) assert.equal(rotuloParaTuOk(n).cuenta, null);
  assert.equal(rotuloParaTuOk(2.7).cuenta, 2);
});

/** Pantallas que mostraban el rótulo fijo. Ninguna puede volver a escribir «Para tu OK» sin mirar la cantidad. */
const PANTALLAS = [
  "src/components/oficina/edificio-oficina.tsx",
  "src/components/oficina/tablero-tareas.tsx",
  "src/components/cerebro/oficina-visual.tsx",
  "src/components/cerebro/oficina-reel-mundo.tsx",
  "src/app/oficina/page.tsx",
  "src/components/oficina/torre-oficina.tsx",
  "src/components/oficina/torre-3d.tsx",
];
const FIJO = [
  />\s*Para tu OK\s*</, // texto suelto en JSX: <h3>Para tu OK <span>
  /(titulo|etiqueta|texto)="[^"]*Para tu OK"/, // props fijas
  /"Cerebro · Para tu OK"/, // pantalla 3D
  /fillText\("Para tu OK"/, // carteles dibujados
  /está siempre en «Para tu OK»/, // texto de la página
];

test("para tu OK: ninguna pantalla muestra el rótulo fijo", () => {
  for (const archivo of PANTALLAS) {
    const fuente = readFileSync(archivo, "utf8");
    for (const re of FIJO) assert.ok(!re.test(fuente), `${archivo} todavía muestra «Para tu OK» fijo (${re})`);
  }
  // El tablero arma sus pestañas desde una tabla de títulos: la de «Para tu OK» tiene que pasar por el rótulo.
  assert.match(readFileSync("src/components/oficina/tablero-tareas.tsx", "utf8"), /rotuloParaTuOk\(/);
});
