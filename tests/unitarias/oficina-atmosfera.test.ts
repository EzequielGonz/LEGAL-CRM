import { test } from "node:test";
import assert from "node:assert/strict";
import { Group } from "three";
import { marcarDestino } from "@/components/oficina/atmosfera-3d";

test("Oficina: la marca sigue el destino y se oculta al pausar o dejar de caminar", () => {
  const marca = new Group();
  marcarDestino(marca, [-3, 5], false, false, 0.2);
  assert.equal(marca.visible, true);
  assert.equal(marca.position.x, -3);
  assert.equal(marca.position.z, 5);
  assert.ok(marca.scale.x > 1);
  marcarDestino(marca, [2, 1], false, true, 0.2);
  assert.equal(marca.scale.x, 1);
  assert.equal(marca.position.x, 2);
  marcarDestino(marca, [2, 1], true, false, 0.2);
  assert.equal(marca.visible, false);
  marcarDestino(marca, null, false, false, 0.2);
  assert.equal(marca.visible, false);
});
