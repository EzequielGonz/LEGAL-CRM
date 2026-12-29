import test from "node:test";
import assert from "node:assert/strict";
import { normalizePhoneAR, telefonoDeFormulario, telefonoEditado, telefonoEscrito, TEXTO_TELEFONO_CON_54, TEXTO_TELEFONO_INVALIDO } from "@/lib/phone";
import { checkRow } from "@/lib/bases/validate";
import { POST } from "@/app/api/landing/route";
import { fetchFalso } from "./soporte/base-falsa";

// Lo que ya se leía bien (y lo que quedó guardado) tiene que seguir dando exactamente lo mismo.
const SIGUEN_IGUAL: [string, string][] = [
  ["11 3333-4444", "5491133334444"],
  ["011 3333-4444", "5491133334444"],
  ["011 15 3333-4444", "5491133334444"],
  ["11 15 3333 4444", "5491133334444"],
  ["9 11 3333 4444", "5491133334444"],
  ["+54 9 11 3333-4444", "5491133334444"],
  ["+54 11 3333-4444", "5491133334444"],
  ["+11 3333-4444", "5491133334444"],
  ["+9 11 3333-4444", "5491133334444"],
  ["+351 612 3456", "5493516123456"],
  ["+297 456-7890", "5492974567890"],
  ["5491133334444", "5491133334444"],
  ["541133334444", "5491133334444"],
  ["(0351) 612-3456", "5493516123456"],
  ["0221/456-7890", "5492214567890"],
  ["2966 45-6789", "5492966456789"],
  ["Cel: 11 3333-4444", "5491133334444"],
];

test("teléfono: lo que ya se leía bien da el mismo número en la carga, el formulario y los avisos", () => {
  for (const [escrito, esperado] of SIGUEN_IGUAL) {
    assert.deepEqual(normalizePhoneAR(escrito), { phone: esperado, confidence: "alta", original: escrito }, escrito);
    assert.deepEqual(telefonoEscrito(escrito), { phone: esperado, confidence: "alta", original: escrito }, escrito);
    assert.deepEqual(telefonoDeFormulario(escrito), { phone: esperado }, escrito);
  }
  // normalizePhoneAR también compara contra lo guardado y contra la función de la base: no cambia ni en los casos raros.
  for (const [guardado, esperado] of [["59899123456", "54959899123456"], ["54959899123456", "54959899123456"], ["1533334444", "5491533334444"], ["12345678", null], ["", null]] as const) {
    assert.equal(normalizePhoneAR(guardado).phone, esperado, guardado);
  }
});

test("carga: un teléfono sin código de área o con varios números no termina en un número inexistente", () => {
  const casos: [string, string | null, "alta" | "revisar"][] = [
    ["15-3333-4444", null, "revisar"],
    ["0800 555 1234", null, "revisar"],
    ["59899123456", null, "revisar"],
    ["11 3333-4444 / 11 5555-6666", "5491133334444", "alta"],
    ["4444-5555 / 11 5555-6666", "5491155556666", "alta"],
    ["1133334444; 1155556666", "5491133334444", "alta"],
    ["11 3333-4444 y 11 5555-6666", "5491133334444", "alta"],
    ["11 3333-4444 - 11 5555-6666", "5491133334444", "alta"],
    ["11 3333-4444 int. 12", "5491133334444", "alta"],
    ["1133334444 1155556666", null, "revisar"],
    ["0054 9 11 3333 4444", "5491133334444", "alta"],
    ["054 11 3333 4444", "5491133334444", "alta"],
    ["0351 15 123-4567", "5493511234567", "revisar"],
    ["02966 15 45-6789", "5492966456789", "revisar"],
    ["+598 99 123 456", "59899123456", "alta"],
    ["00598 99 123 456", "59899123456", "alta"],
    ["+34 612 345 678", "34612345678", "alta"],
    ["+354 612 3456", "3546123456", "alta"],
  ];
  for (const [escrito, phone, confidence] of casos) assert.deepEqual(telefonoEscrito(escrito), { phone, confidence, original: escrito }, escrito);
  assert.equal(checkRow({ Telefono: "15-3333-4444" }, 1).problem, "telefono_irreconocible");
  assert.equal(checkRow({ Telefono: "11 3333-4444 / 11 5555-6666" }, 1).phone, "5491133334444");
});

test("formulario: se pide de nuevo solo si la página sabe mostrar el motivo", async (t) => {
  for (const mal of ["15-3333-4444", "3333-4444", "11 3333-444", "hola"]) assert.deepEqual(telefonoDeFormulario(mal), { error: TEXTO_TELEFONO_INVALIDO }, mal);
  assert.deepEqual(telefonoDeFormulario("0351 15 123-4567"), { phone: "5493511234567" });
  const { pedidos } = fetchFalso(t);
  const r = await POST(
    new Request("https://prueba.invalid/api/landing?perfil=marketing", {
      method: "POST",
      body: JSON.stringify({ nombre: "Persona de Prueba", telefono: "15-3333-4444", tipo: "Consulta", puede_corregir: true }),
    })
  );
  assert.equal(r.status, 400);
  assert.deepEqual(await r.json(), { error: TEXTO_TELEFONO_INVALIDO });
  assert.equal(pedidos.length, 0);
});

test("ficha: uno de otro país con 10 cifras se acepta con «+» si el código y el largo existen", () => {
  const casos: [string, string][] = [
    ["+354 612 3456", "3546123456"],
    ["00354 612 3456", "3546123456"],
    ["00 354 612 3456", "3546123456"],
    ["(+354) 612-3456", "3546123456"],
    ["+297 561 2345", "2975612345"],
    ["+32 2 555 12 34", "3225551234"],
    ["+3225551234", "3225551234"],
    ["+36 1 234 5678", "3612345678"],
    ["+351 912 345 678", "351912345678"],
  ];
  for (const [escrito, esperado] of casos) assert.deepEqual(telefonoEditado(escrito, null), { phone: esperado }, escrito);
});

test("ficha: un número argentino mal escrito con «+» se pide de nuevo", () => {
  for (const mal of ["+11 2345-6789", "+351 612 3456", "+221 456-7890", "+297 456-7890", "+291 456-7890", "+3546 45-6789", "+3546456789", "+3541 45-6789", "+351 15 612 3456"]) {
    assert.deepEqual(telefonoEditado(mal, null), { error: TEXTO_TELEFONO_CON_54 }, mal);
  }
  assert.deepEqual(telefonoEditado("+30 1234 5678", null), { error: TEXTO_TELEFONO_INVALIDO });
  assert.match(TEXTO_TELEFONO_CON_54, /separá el código del país/);
});
