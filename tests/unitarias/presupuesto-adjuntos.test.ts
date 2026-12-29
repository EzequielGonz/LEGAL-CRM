import { test } from "node:test";
import assert from "node:assert/strict";
import { adjuntoPasado, avisoSobrantes, limitarSeleccion, textoAdjuntoPasado } from "../../src/lib/marketing/adjuntos-presupuesto";

const MB = 1024 * 1024;

test("adjuntoPasado: foto de más de 5 MB y video de más de 16 MB", () => {
  assert.equal(adjuntoPasado([{ name: "a.jpg", size: 5 * MB, type: "image/jpeg" }]), null);
  assert.deepEqual(adjuntoPasado([{ name: "a.jpg", size: 5 * MB + 1, type: "image/jpeg" }]), { nombre: "a.jpg", limiteMb: 5 });
  assert.equal(adjuntoPasado([{ name: "v.mp4", size: 16 * MB, type: "video/mp4" }]), null);
  assert.deepEqual(adjuntoPasado([{ name: "v.mp4", size: 17 * MB, type: "video/mp4" }]), { nombre: "v.mp4", limiteMb: 16 });
});

test("adjuntoPasado: nombra el primero que sobra", () => {
  const r = adjuntoPasado([
    { name: "ok.png", size: MB, type: "image/png" },
    { name: "grande.png", size: 9 * MB, type: "image/png" },
  ]);
  assert.equal(r?.nombre, "grande.png");
  assert.match(textoAdjuntoPasado(r!), /grande\.png supera 5 MB.*Quitalo/);
});

test("limitarSeleccion avisa cuántos quedan afuera", () => {
  const r = limitarSeleccion(Array.from({ length: 12 }, (_, i) => i));
  assert.equal(r.elegidos.length, 10);
  assert.equal(r.sobran, 2);
  assert.equal(limitarSeleccion([1, 2]).sobran, 0);
  assert.match(avisoSobrantes(12), /Elegiste 12 archivos: solo se cargan los primeros 10/);
});
