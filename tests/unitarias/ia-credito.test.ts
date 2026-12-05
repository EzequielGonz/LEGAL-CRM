import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { AVISO_SIN_CREDITO_IA, esFaltaDeCreditoIA } from "@/lib/ia/credito";
import { explicarErrorIA } from "@/lib/salud/reglas";
import { respuestaSinIA } from "@/lib/jarvis/tablero";

// El texto real que devuelve Gemini con el saldo prepago agotado (visto en producción el 4/12).
const ERROR_402 =
  '{"error":{"code":402,"message":"Your prepayment credits are depleted. Please go to AI Studio to manage your project and billing.","status":"RESOURCE_EXHAUSTED"}}';

test("crédito: reconoce el 402 de saldo prepago agotado, como texto y como error", () => {
  assert.equal(esFaltaDeCreditoIA(ERROR_402), true);
  assert.equal(esFaltaDeCreditoIA(new Error(ERROR_402)), true);
  assert.equal(esFaltaDeCreditoIA(`falla_modelo ${ERROR_402}`), true);
});

test("crédito: no confunde un límite pasajero, una demora ni un número suelto", () => {
  assert.equal(esFaltaDeCreditoIA('{"error":{"code":429,"message":"Quota exceeded","status":"RESOURCE_EXHAUSTED"}}'), false);
  assert.equal(esFaltaDeCreditoIA("falla_modelo El modelo no respondió en 20 segundos."), false);
  assert.equal(esFaltaDeCreditoIA("Se enviaron 402 mensajes"), false);
  assert.equal(esFaltaDeCreditoIA(null), false);
  assert.equal(esFaltaDeCreditoIA(""), false);
});

test("crédito: Salud explica que falta saldo y que hay que contestar a mano, no «límite por un momento»", () => {
  const t = explicarErrorIA(`falla_modelo ${ERROR_402}`);
  assert.ok(t.includes(AVISO_SIN_CREDITO_IA));
  assert.match(t, /contestá a mano/);
  assert.doesNotMatch(t, /por un momento/);
});

test("crédito: Jarvis sin saldo dice por qué y no promete que reintentando anda", () => {
  const r = respuestaSinIA("Hola", null, "sin_credito");
  assert.match(r.texto, /crédito prepago de Gemini/);
  assert.match(r.texto, /AI Studio/);
  assert.doesNotMatch(r.texto, /Probá de nuevo/i);
});

test("crédito: las dos rutas de Jarvis y Salud usan la misma detección", () => {
  for (const ruta of ["src/app/api/jarvis/mensaje/route.ts", "src/app/api/asistente/general/route.ts", "src/lib/salud/reglas.ts"]) {
    assert.match(readFileSync(ruta, "utf8"), /esFaltaDeCreditoIA\(/, ruta);
  }
  assert.match(readFileSync("src/lib/salud/reglas.ts", "utf8"), /La IA está sin crédito: el agente no puede contestar/);
});
