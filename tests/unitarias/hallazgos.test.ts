import { test } from "node:test";
import assert from "node:assert/strict";
import { validarSeleccion } from "@/lib/campaign-recipients";
import { RUBRO_IDS } from "@/lib/rubros";
import { invalidateSessionVersionCache, SESSION_COOKIE, signSession } from "@/lib/acceso/session";
import { baseMemoria } from "./soporte/base-memoria";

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

async function dbDeResultados() {
  const db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create type area_type as enum ('civil', 'penal', 'marketing');
    create table campaigns (id uuid primary key, area area_type, name text);
    create table contacts (id uuid primary key, full_name text, phone text);
    create table campaign_contacts (id uuid primary key, campaign_id uuid, contact_id uuid, status text, sent_at timestamptz);
    insert into campaigns values ('00000000-0000-0000-0000-000000000001', 'civil', 'A'), ('00000000-0000-0000-0000-000000000002', 'penal', 'B');
    insert into contacts values ('00000000-0000-0000-0000-000000000003', 'Persona ficticia', null);
    insert into campaign_contacts values
      (gen_random_uuid(), '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000003', 'enviado', '2026-12-01'),
      (gen_random_uuid(), '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'leido', '2026-12-02');
  `);
  await db.exec(readFileSync("supabase/migrations/0714_resultados_contactados.sql", "utf8"));
  return db;
}

test("05 dos envíos a una persona suman una persona y dos participaciones", async () => {
  const db = await dbDeResultados();
  try {
    assert.deepEqual((await db.query("select campana from resultados_contactados('{civil,penal}', '2026-12-01', '2026-12-03')")).rows, [{ campana: "B" }]);
    assert.equal((await db.query("select * from resultados_envios('{civil,penal}', '2026-12-01', '2026-12-03')")).rows.length, 2);
  } finally {
    await db.close();
  }
});

import { filasDeResultados } from "@/lib/resultados";

test("06 una lectura fallida de resultados es recuperable y distinta de una lista vacía", () => {
  assert.throws(() => filasDeResultados({ data: null, error: { message: "fallo" } }), /Volvé a intentar/);
  assert.deepEqual(filasDeResultados({ data: [], error: null }), []);
});

test("07 más de 3000 mensajes de un chat dejan lugar al otro chat en la siguiente página", async () => {
  const db = await dbDeResultados();
  try {
    await db.exec(`
      create table conversations (id uuid primary key, area area_type);
      create table messages (id uuid primary key, conversation_id uuid, created_at timestamptz, body text, direction text);
      insert into conversations values ('${RUBRO_IDS.juridico}', 'civil'), ('${RUBRO_IDS.marketing}', 'civil');
      insert into messages
      select gen_random_uuid(), '${RUBRO_IDS.juridico}', '2026-12-02'::timestamptz + i * interval '1 second', i::text, 'entrante'
      from generate_series(1, 3001) i;
      insert into messages values (gen_random_uuid(), '${RUBRO_IDS.marketing}', '2026-12-01', 'otro chat', 'entrante');
    `);
    await db.exec(readFileSync("supabase/migrations/0715_resultados_respondieron.sql", "utf8"));
    const q = "select body from resultados_respondieron('{civil}', '2026-12-01', '2026-12-03') order by created_at desc limit 1";
    assert.deepEqual((await db.query(q)).rows, [{ body: "3001" }]);
    assert.deepEqual((await db.query(q + " offset 1")).rows, [{ body: "otro chat" }]);
  } finally {
    await db.close();
  }
});

import { anuncioResultados } from "@/lib/paleta-busqueda";

test("08 el anuncio distingue una búsqueda fallida y conserva las opciones locales", () => {
  assert.match(anuncioResultados(0, false, true), /falló/);
  assert.match(anuncioResultados(2, false, true), /2 opciones locales/);
  assert.match(anuncioResultados(0, false), /No encontré/);
});

import { ultimosMensajes } from "@/lib/chat-mensajes";

test("09 un fallo al abrir el historial se propaga", async () => {
  const consulta = {
    select: () => consulta,
    eq: () => consulta,
    order: () => consulta,
    limit: () => consulta,
    returns: async <T>() => ({ data: null as T | null, error: { message: "fallo" } }),
  };
  await assert.rejects(ultimosMensajes({ from: () => consulta } as unknown as Parameters<typeof ultimosMensajes>[0], "chat-ficticio"), /No se pudo cargar el historial/);
});

test("10 quitar el logo devuelve null y lo guarda", async () => {
  const db = await dbDeMarca();
  try {
    const { rows } = await db.query("select editar_marca_panel($1, $2, null) as logo", [RUBRO_IDS.juridico, { logo_panel: null }]);
    assert.deepEqual(rows, [{ logo: null }]);
    assert.deepEqual((await db.query("select logo_panel from brand_briefs")).rows, [{ logo_panel: null }]);
  } finally {
    await db.close();
  }
});

import { esSlugPerfil } from "@/lib/marca";
test("11 solo los perfiles definidos se pueden usar para buscar un rubro", () => {
  for (const perfil of Object.keys(RUBRO_IDS)) assert.ok(esSlugPerfil(perfil));
  for (const perfil of [null, {}, "fuera-del-catalogo", ""]) assert.equal(esSlugPerfil(perfil), false);
  for (const ruta of ["roles", "probar-real"]) {
    assert.match(readFileSync("src/app/api/agentes/" + ruta + "/route.ts", "utf8"), /esSlugPerfil\(/);
  }
});

test("11 las rutas de roles y de probar el bot rechazan un perfil que no existe", async (t) => {
  const base = baseMemoria(t, { tablas: { access_pin: [{ id: true, session_version: 1 }] }, entorno: { SESSION_SECRET: "solo-pruebas-de-hallazgos" } });
  invalidateSessionVersionCache();
  t.after(() => invalidateSessionVersionCache());
  const cookie = `${SESSION_COOKIE}=${await signSession({ v: 1, iat: Math.floor(Date.now() / 1000), sid: "prueba-hallazgos" })}`;
  const pedir = (ruta: string, cuerpo?: object) => new Request("https://panel.prueba.invalid/api/agentes/" + ruta, { method: cuerpo ? "POST" : "GET", headers: { cookie }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  const roles = await import("@/app/api/agentes/roles/route");
  const probar = await import("@/app/api/agentes/probar-real/route");
  const respuestas = [
    await roles.GET(pedir("roles?perfil=fuera-del-catalogo")),
    await roles.POST(pedir("roles", { perfil: "fuera-del-catalogo", accion: "guardar" })),
    await probar.POST(pedir("probar-real", { perfil: "fuera-del-catalogo", mensajes: ["hola"] })),
  ];
  for (const r of respuestas) {
    assert.equal(r.status, 400);
    assert.deepEqual(await r.json(), { error: "Perfil no válido" });
  }
  assert.deepEqual([...new Set(base.pedidos.map((p) => p.tabla))], ["access_pin"], "solo se comprueba la sesión");
});

import { mapConTope } from "@/lib/concurrencia";
test("12 el texto tiempo es un resultado válido", async () => {
  const resultados = await mapConTope([1], async () => "tiempo", {
    tiempoMs: 100,
    sinTiempo: () => assert.fail("La tarea terminó antes del plazo"),
  });
  assert.deepEqual(resultados, ["tiempo"]);
});
