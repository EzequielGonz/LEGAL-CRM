// Guardar en tandas que se achican solas cuando la base está lenta (26/12).
import test from "node:test";
import assert from "node:assert/strict";
import { CORTE_POR_TIEMPO, guardarEnTandas } from "../../src/lib/base/tandas";

/** Una base de mentira: corta por tiempo las tandas de más de `aguanta` filas. */
function base(aguanta: number, msPorFila = 0) {
  const guardadas: number[] = [];
  const tandas: number[] = [];
  let reloj = 0;
  return {
    guardadas,
    tandas,
    ahora: () => reloj,
    guardar: async (t: number[]) => {
      tandas.push(t.length);
      reloj += t.length * msPorFila;
      if (t.length > aguanta) return { code: CORTE_POR_TIEMPO, message: "canceling statement due to statement timeout" };
      guardadas.push(...t);
      return null;
    },
  };
}
const filas = (n: number) => Array.from({ length: n }, (_, i) => i);

test("con la base lenta guarda todo, una sola vez y en orden", async () => {
  for (const aguanta of [500, 120, 33, 20]) {
    const b = base(aguanta);
    assert.equal(await guardarEnTandas(filas(1502), b.guardar, { ahora: b.ahora }), null, `aguanta ${aguanta}`);
    assert.deepEqual(b.guardadas, filas(1502), `aguanta ${aguanta}`);
  }
});

test("si la base anda bien agranda la tanda, y si se pone lenta la achica antes de que corte", async () => {
  const rapida = base(500, 0.5);
  await guardarEnTandas(filas(2000), rapida.guardar, { ahora: rapida.ahora });
  assert.deepEqual(rapida.tandas, [250, 500, 500, 500, 250]);
  const lenta = base(500, 15);
  await guardarEnTandas(filas(1000), lenta.guardar, { ahora: lenta.ahora });
  assert.ok(Math.max(...lenta.tandas.slice(2)) <= 125, lenta.tandas.join(","));
  assert.equal(lenta.guardadas.length, 1000);
});

test("otra falla no se repite, y si ni la tanda más chica entra, se corta con el error", async () => {
  let veces = 0;
  const red = await guardarEnTandas(filas(300), async () => (veces++, { message: "upstream request timeout" }));
  assert.deepEqual([veces, red?.message], [1, "upstream request timeout"], "no se sabe si se guardó");
  const muerta = base(0);
  assert.equal((await guardarEnTandas(filas(300), muerta.guardar))?.code, CORTE_POR_TIEMPO);
  assert.ok(muerta.tandas.length < 10);
  assert.equal(await guardarEnTandas([], muerta.guardar), null);
});
