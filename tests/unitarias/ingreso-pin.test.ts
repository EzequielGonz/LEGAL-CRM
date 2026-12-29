import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { limpiarPin, pinValido } from "@/components/acceso/usar-ingreso-pin";

test("ingreso: acepta seis u ocho dígitos y rechaza las demás longitudes", () => {
  for (let cantidad = 0; cantidad <= 9; cantidad++) {
    assert.equal(pinValido("0".repeat(cantidad)), cantidad === 6 || cantidad === 8);
  }
  assert.equal(pinValido(" ".padEnd(8, "0")), false);
  assert.equal(pinValido("０".repeat(8)), false);
});

test("ingreso: al editar conserva solo los primeros ocho dígitos", () => {
  assert.equal(limpiarPin("a 0-1"), "01");
  assert.equal(limpiarPin("0".repeat(9) + "b"), "0".repeat(8));
});

test("ingreso: tras un rechazo el foco vuelve al PIN, también en la pantalla plana", () => {
  const ingreso = readFileSync("src/components/acceso/ingreso-pin.tsx", "utf8");
  assert.match(ingreso, /if \(huboFallo && document\.hasFocus\(\)\) campo\.current\?\.focus\(\{ preventScroll: true \}\);/);
});
