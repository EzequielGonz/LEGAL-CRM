import test from "node:test";
import assert from "node:assert/strict";
import { TEXTO_TELEFONO_INVALIDO, telefonoEditado } from "@/lib/phone";
import { TEXTO_MONTO_INVALIDO, montoEscrito } from "@/lib/marketing/monto";

test("teléfono editado: argentino al formato de WhatsApp; el de otro país, sin anteponer 549", () => {
  const casos: [string, string | null, string | null][] = [
    ["11 2345-6789", null, "5491123456789"],
    ["011 15 2345-6789", null, "5491123456789"],
    ["+54 9 11 2345-6789", null, "5491123456789"],
    ["5491123456789", null, "5491123456789"],
    ["+598 99 123 456", null, "59899123456"],
    ["00598 99 123 456", null, "59899123456"],
    ["+1 (305) 555-0100", null, "13055550100"],
    // El que ya estaba no se toca, aunque sea de otro país y venga sin «+».
    ["59899123456", "59899123456", "59899123456"],
    ["+598 99 123 456", "59899123456", "59899123456"],
    ["", "5491123456789", null],
  ];
  for (const [escrito, guardado, esperado] of casos) assert.deepEqual(telefonoEditado(escrito, guardado), { phone: esperado }, escrito);
  assert.deepEqual(telefonoEditado(null, "5491123456789"), { phone: null });
});

test("teléfono editado: lo que no se entiende con seguridad se pide de nuevo, no se adivina", () => {
  for (const mal of ["12345678", "59899123456", "0351 15 123-4567", "+12", "hola", 1123456789]) {
    assert.deepEqual(telefonoEditado(mal, "5491123456789"), { error: TEXTO_TELEFONO_INVALIDO }, String(mal));
  }
});

test("total del presupuesto: el punto separa miles solo en grupos de tres", () => {
  const casos: [string, number | undefined][] = [["", undefined], ["350.000", 350000], ["1.500,50", 1500.5], ["1500,50", 1500.5], ["1500.50", 1500.5], ["1500", 1500], ["$350.000", 350000], ["USD 1500.5", 1500.5], ["1.234.567", 1234567]];
  for (const [texto, monto] of casos) assert.deepEqual(montoEscrito(texto), { monto }, texto);
  for (const mal of ["350 mil", "1,500", "1.50.000", "$", "-20", "1500.505.1"]) assert.deepEqual(montoEscrito(mal), { error: TEXTO_MONTO_INVALIDO }, mal);
});
