import { test } from "node:test";
import assert from "node:assert/strict";
import { Group } from "three";
import { cantidadMotas, distribuirMotas, marcarDestino } from "@/components/oficina/atmosfera-3d";
import { ALTO_TECHO, PLANTA } from "@/lib/oficina/torre";

test("Oficina: sin partículas con movimiento reducido o calidad baja", () => {
  for (const c of ["alta", "media", "baja"] as const) assert.equal(cantidadMotas(c, true), 0);
  assert.equal(cantidadMotas("baja", false), 0);
});

test("Oficina: al bajar el detalle se conservan las posiciones junto a las ventanas", () => {
  const a = distribuirMotas(cantidadMotas("alta", false));
  const b = distribuirMotas(cantidadMotas("media", false));
  assert.ok(a.fase.length > b.fase.length && b.fase.length > 0);
  assert.deepEqual(a.posiciones.slice(0, b.posiciones.length), b.posiciones);
  assert.deepEqual(a.fase.slice(0, b.fase.length), b.fase);
  for (let i = 0; i < a.posiciones.length; i += 3) {
    const [x, y, z] = a.posiciones.subarray(i, i + 3);
    assert.ok(x > PLANTA.x0 + 0.21 && x < PLANTA.x1 - 0.21);
    assert.ok(y > 0.145 && y < ALTO_TECHO - 0.145);
    assert.ok(z > PLANTA.z0 + 0.12 && z < PLANTA.z1 - 0.12);
  }
});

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
