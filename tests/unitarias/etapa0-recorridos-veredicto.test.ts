import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

/** Etapa 0C: cómo decide el corredor de recorridos si algo anda, si es una falla nueva o una ya conocida. */
const { resumir, destinosReales, cifraDe } = createRequire(import.meta.url)("../laboratorio/recorridos/veredicto.cjs");

const c = (ok: boolean, conocida?: string) => ({ recorrido: "r", vista: "pc", paso: "p", esperado: "e", observado: "o", ok, ...(conocida ? { conocida } : {}) });

test("todo en verde: sale con 0", () => {
  const r = resumir([c(true), c(true)]);
  assert.deepEqual([r.codigo, r.pasaron, r.nuevas.length, r.conocidas.length], [0, 2, 0, 0]);
});

test("una falla nueva sale con 1, aunque haya conocidas", () => {
  const r = resumir([c(false, "ya se sabe"), c(false)]);
  assert.deepEqual([r.codigo, r.nuevas.length, r.conocidas.length], [1, 1, 1]);
});

test("solo fallas conocidas: sale con 2, nunca con 0", () => {
  assert.equal(resumir([c(true), c(false, "ya se sabe")]).codigo, 2);
});

test("una conocida que ahora pasa queda anotada para sacarle la marca", () => {
  const r = resumir([c(true, "ya se sabe")]);
  assert.deepEqual([r.codigo, r.arregladas.length], [0, 1]);
});

test("sin ningún paso no es un éxito", () => {
  assert.equal(resumir([]).codigo, 1);
});

test("un recorrido que no llegó a comprobar nada no pasa: la vista sin pasos es falla", () => {
  const r = resumir([c(true)], { esperados: [["r", "pc"], ["r", "cel"]] });
  assert.equal(r.codigo, 1);
  assert.match(r.nuevas[0].observado, /no comprobó nada/);
});

test("salidas: cualquier línea es un intento a un destino real; vacío es cero", () => {
  assert.deepEqual(destinosReales(""), []);
  assert.deepEqual(destinosReales("2026-12-25T10:00:00Z fetch graph.facebook.com\n\n2026-12-25T10:00:01Z conexión api.example.com\n"), ["graph.facebook.com", "api.example.com"]);
});

test("cifra de un texto: la primera, con separador de miles; sin número es null y no cero", () => {
  assert.equal(cifraDe("10 esperan respuesta"), 10);
  assert.equal(cifraDe("(1.204 en total)"), 1204);
  assert.equal(cifraDe("No se pudo contar"), null);
  assert.equal(cifraDe(null), null);
});
