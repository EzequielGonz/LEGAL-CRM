/**
 * Orden 18 (10/12): el filtro «Penal» de Chats encuentra también las consultas penales que entraron por Civil.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { esFiltroPenal, expresionFiltroPenal, MAX_CONTACTOS_PENALES_EN_FILTRO } from "@/lib/juridico/filtro-penal";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";

test("sin contactos marcados, solo el área Penal", () => {
  assert.equal(expresionFiltroPenal([]), "area.eq.penal");
});

test("con contactos marcados, también las de Civil con la marca penal", () => {
  assert.equal(expresionFiltroPenal([A, B, A]), `area.eq.penal,and(area.eq.civil,contact_id.in.(${A},${B}))`);
});

test("lo que no es UUID no entra en la expresión", () => {
  assert.equal(expresionFiltroPenal(["x),area.eq.civil", A]), `area.eq.penal,and(area.eq.civil,contact_id.in.(${A}))`);
  assert.equal(expresionFiltroPenal(["no-es-un-id"]), "area.eq.penal");
});

test("con tope de contactos", () => {
  const muchos = Array.from({ length: MAX_CONTACTOS_PENALES_EN_FILTRO + 20 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`);
  const expr = expresionFiltroPenal(muchos);
  assert.equal((expr.match(/,/g) ?? []).length, MAX_CONTACTOS_PENALES_EN_FILTRO + 1);
});

test("solo el perfil Jurídico con Civil y Penal usa la consulta extra", () => {
  assert.equal(esFiltroPenal("penal", ["civil", "penal"]), true);
  assert.equal(esFiltroPenal("civil", ["civil", "penal"]), false);
  assert.equal(esFiltroPenal("penal", ["coberturas_medicas"]), false);
  assert.equal(esFiltroPenal(null, ["civil", "penal"]), false);
});

test("Chats: la ruta de la lista usa el filtro «Penal» con los contactos marcados del rubro", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync("src/app/api/inbox/route.ts", "utf8");
  assert.match(src, /esFiltroPenal\(area, areasPerfil\)/);
  assert.match(src, /qualification_data->>rama", "penal"/);
  assert.match(src, /exprPenal \? query\.or\(exprPenal\)/);
});
