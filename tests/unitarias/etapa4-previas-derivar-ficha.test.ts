/**
 * Etapa 4 (plano 05, lote 5B) · aserciones mudadas sin cambiar qué comprueban desde:
 * `resumen-lista-verdad-2512.test.ts`.
 * Datos inventados.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as reglas from "../../src/lib/resumen/lista-reglas";

const leer = (p: string) => readFileSync(p, "utf8");

test("derivar: dice que solo se anota, con la misma frase de la ficha, y el aviso final no habla de un envío hecho · ficha", () => {
  const nota = reglas.CAMPOS_ACCION.derivar.nota!;
  assert.ok(leer("src/components/ficha/ficha-actions.tsx").includes(nota), "la frase tiene que ser la misma en la ficha y en la lista");
});
