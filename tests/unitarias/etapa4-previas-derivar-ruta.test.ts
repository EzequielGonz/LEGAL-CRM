/**
 * Etapa 4 (plano 05, lote 5A) · aserciones mudadas sin cambiar qué comprueban desde:
 * `resumen-lista-verdad-2512.test.ts`.
 * Datos inventados.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as reglas from "../../src/lib/resumen/lista-reglas";

const leer = (p: string) => readFileSync(p, "utf8");

test("si ya estaba derivado o descartado, no dice que quedó anotado · ruta", () => {
  assert.match(leer("src/app/api/oportunidades/[id]/route.ts"), /derivation_state === "derivado"\) return NextResponse\.json\(\{ ok: true, sin_cambios: true \}\)/, "así lo contesta el servidor");
});

test("los campos sirven para los cuatro rubros y respetan los topes del servidor · ruta", () => {
  const { derivar, descartar } = reglas.CAMPOS_ACCION;
  const ruta = leer("src/app/api/oportunidades/[id]/route.ts");
  assert.equal(derivar.tope, Number(ruta.match(/body\.destinatario\.trim\(\)\.slice\(0, (\d+)\)/)![1]));
  assert.equal(descartar.tope, Number(ruta.match(/body\.motivo\.trim\(\)\.slice\(0, (\d+)\)/)![1]));
});
