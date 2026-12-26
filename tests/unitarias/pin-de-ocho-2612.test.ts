import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { limpiarPin, pinValido } from "@/components/acceso/usar-ingreso-pin";
import { isValidPinFormat } from "@/lib/acceso/pin";

/** 26/12: la pausa general cortaba el PIN en 6 números; con uno de 8 no se podía frenar desde el panel. */
const PIDEN_PIN = [
  "src/components/configuracion/pause-control.tsx",
  "src/components/seguimiento/followup-controls.tsx",
  "src/components/seguimiento/recontacto-control.tsx",
];

test("el PIN de 6 y el de 8 valen igual en la pantalla y en el servidor", () => {
  for (const pin of ["1", "12345", "123456", "1234567", "12345678", ""]) assert.equal(pinValido(pin), isValidPinFormat(pin), pin);
  assert.equal(limpiarPin("12 34-56.78 9"), "12345678");
});

test("la pausa, el seguimiento y el recontacto usan la misma regla que el ingreso", () => {
  for (const ruta of PIDEN_PIN) {
    const texto = readFileSync(ruta, "utf8");
    assert.match(texto, /maxLength=\{8\}/, ruta);
    assert.match(texto, /limpiarPin\(e\.target\.value\)/, ruta);
    assert.match(texto, /!pinValido\(pin\)/, ruta);
    assert.doesNotMatch(texto, /pin\.length|maxLength=\{6\}|slice\(0, 6\)/, ruta);
  }
});
