import test from "node:test";
import assert from "node:assert/strict";
import { detectColumns, resolveRowFields } from "@/lib/bases/mapping";
import { headersOf, validateRows } from "@/lib/bases/validate";

test("importación: con la columna propuesta vacía se usa la otra columna conocida de esa fila", () => {
  const filas = [
    { Nombre: "ANA PRUEBA", Telefono: "11 3333-4444", Celular: "", DNI: "11111111", CUIL: "" },
    { Nombre: "", "Nombre completo": "LUIS PRUEBA", Telefono: "", Celular: "1155556666", DNI: "", CUIL: "20-22222222-0" },
  ];
  const propuesta = detectColumns(headersOf(filas));
  assert.deepEqual(propuesta, { phone: "Telefono", name: "Nombre", dni: "DNI" });
  assert.equal(validateRows(filas, propuesta).invalidas, 0);
  const segunda = resolveRowFields(filas[1], propuesta);
  assert.deepEqual([segunda.phone_raw, segunda.full_name, segunda.dni_cuil], ["1155556666", "LUIS PRUEBA", "20-22222222-0"]);
  assert.equal(resolveRowFields(filas[0], propuesta).phone_raw, "11 3333-4444");
});

test("importación: si la columna se cambió a mano, no se completa con otra", () => {
  const fila = { Nombre: "ANA PRUEBA", Telefono: "11 3333-4444", Celular: "" };
  assert.equal(resolveRowFields(fila, { phone: "Celular" }).phone_raw, null);
});
