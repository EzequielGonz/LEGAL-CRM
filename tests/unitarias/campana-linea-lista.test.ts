import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { renglonLineaQueEnvia } from "@/lib/campanas/linea-lista";

// 4/12 · auditoría: el detalle de campaña tildaba «Línea que envía» con el token rechazado.
const linea = { label: "AGENCIA 0KM", phone_display: null };

test("línea de la campaña: sin tilde si Meta rechaza el token, y dice por qué", () => {
  const r = renglonLineaQueEnvia(linea, { ok: false, estado: "token_invalido", etiqueta: "Token inválido o vencido" });
  assert.equal(r.ok, false);
  assert.equal(r.texto, "AGENCIA 0KM · no puede enviar: token inválido o vencido");
});

test("línea de la campaña: tilde solo con la línea confirmada; sin comprobar no se da por lista", () => {
  assert.deepEqual(renglonLineaQueEnvia(linea, { ok: true, estado: "conectada" }), { ok: true, texto: "AGENCIA 0KM" });
  assert.equal(renglonLineaQueEnvia(linea, { ok: false, estado: "no_comprobado" }).ok, false);
  assert.equal(renglonLineaQueEnvia(linea, null).ok, false);
  assert.deepEqual(renglonLineaQueEnvia(null, null), { ok: false, texto: "sin asignar" });
  assert.equal(renglonLineaQueEnvia({ label: "Línea QR", phone_display: "11" }, null, { wasender: true }).ok, true);
});

test("el detalle de campaña usa el renglón comprobado", () => {
  const codigo = readFileSync("src/components/campanas/campaign-detail-view.tsx", "utf8");
  assert.match(codigo, /renglonLineaQueEnvia\(/);
  assert.doesNotMatch(codigo, /<Marca ok=\{!!line\} \/>/);
});
