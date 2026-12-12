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

import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

async function dbDeMarca() {
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create table rubros (id uuid primary key, name text, settings_updated_at timestamptz);
    create table brand_briefs (rubro_id uuid primary key, nombre_publico text, colores jsonb, logo_panel text, updated_at timestamptz);
    insert into brand_briefs values ('${RUBRO_IDS.juridico}', 'Marca', '{"otro":"#889900"}', 'logo-anterior', now());
  `);
  await db.exec(readFileSync("supabase/migrations/0713_editar_marca_panel.sql", "utf8"));
  return db;
}

test("04 si falla el nombre interno se revierte la marca y se conserva la paleta", async () => {
  const db = await dbDeMarca();
  try {
    await assert.rejects(db.query("select editar_marca_panel($1, $2, $3)", [RUBRO_IDS.juridico, { color: "#123456" }, "Interno"]), /Rubro no encontrado/);
    assert.deepEqual((await db.query("select colores from brand_briefs")).rows, [{ colores: { otro: "#889900" } }]);
    await db.query("select editar_marca_panel($1, $2, null)", [RUBRO_IDS.juridico, { color: "#123456" }]);
    assert.deepEqual((await db.query("select colores from brand_briefs")).rows, [{ colores: { otro: "#889900", panel: "#123456" } }]);
  } finally {
    await db.close();
  }
});
