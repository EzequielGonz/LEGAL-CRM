import test from "node:test";
import assert from "node:assert/strict";
import { detectColumns, resolveRowFields } from "@/lib/bases/mapping";
import { parseSpreadsheetFile } from "@/lib/bases/parse-file";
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

test("importación: un CSV guardado por Excel en Windows conserva tildes y eñes", async () => {
  const csv = "Nombre,Teléfono\r\nJOSÉ NÚÑEZ,11 3333-4444\r\n";
  for (const [como, bytes] of [["Windows-1252", Buffer.from(csv, "latin1")], ["UTF-8", Buffer.from(csv)], ["UTF-8 con marca", Buffer.from("\uFEFF" + csv)]] as const) {
    const filas = await parseSpreadsheetFile(new File([new Uint8Array(bytes)], "base.csv"));
    assert.deepEqual(filas, [{ Nombre: "JOSÉ NÚÑEZ", Teléfono: "11 3333-4444" }], como);
    assert.equal(detectColumns(headersOf(filas)).phone, "Teléfono", como);
  }
});
