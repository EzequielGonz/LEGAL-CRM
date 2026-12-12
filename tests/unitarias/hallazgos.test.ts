import { test } from "node:test";
import assert from "node:assert/strict";
import { validarSeleccion } from "@/lib/campaign-recipients";
import { RUBRO_IDS } from "@/lib/rubros";

test("01 rechaza el lote mixto o incompleto y admite repetidos del rubro", () => {
  const filas = [{ id: "a", rubro_id: RUBRO_IDS.juridico }, { id: "b", rubro_id: RUBRO_IDS.marketing }];
  assert.throws(() => validarSeleccion(["a", "b"], filas, "civil"));
  assert.throws(() => validarSeleccion(["a", "c"], filas, "civil"));
  validarSeleccion(["a", "a"], filas, "penal");
});
