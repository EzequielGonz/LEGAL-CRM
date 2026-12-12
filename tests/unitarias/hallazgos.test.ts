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

import { validarPedidoCampana } from "@/lib/campanas/perfil-campana";

test("02 editar o archivar requiere perfil coincidente", () => {
  const req = new Request("https://example.test/api/campaigns/a");
  assert.equal(validarPedidoCampana("civil", req, null)?.status, 400);
  assert.equal(validarPedidoCampana("civil", req, { perfil: "marketing" })?.status, 403);
  assert.equal(validarPedidoCampana("civil", req, { perfil: "juridico" }), null);
});

import { verificarTanda } from "@/lib/campaign-recipients";

test("03 una tanda fallida interrumpe el cálculo aunque las anteriores estén completas", () => {
  assert.throws(() => [null, { message: "fallo" }].forEach(verificarTanda), /Volvé a intentar/);
});
