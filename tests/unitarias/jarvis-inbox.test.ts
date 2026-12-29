import { test } from "node:test";
import assert from "node:assert/strict";
import { leerAlcance, perfilDeHerramienta } from "../../src/lib/jarvis/alcance";
import { pantallaDeRuta, perfilDeRuta } from "../../src/lib/jarvis/pantallas";
import { perfilDeRuta as perfilDeNavegacion, rutaDePerfil } from "../../src/lib/perfil-ruta";
import { SLUGS_PERFIL } from "../../src/lib/marca";

test("la lista jurídica conserva su perfil aun con filtros o una consulta contradictoria", () => {
  for (const ruta of ["/inbox", "/inbox/", "/inbox?estado=espera#lista", "/inbox/?perfil=marketing", "/inbox#pendiente"]) {
    assert.deepEqual(pantallaDeRuta(ruta), { pantalla: "chats", perfilEnRuta: "juridico" }, ruta);
    for (const perfil of SLUGS_PERFIL) {
      assert.equal(leerAlcance({ perfil, ruta }).ok, perfil === "juridico", ruta + " " + perfil);
    }
  }
});

test("cada lista de chats admite únicamente su perfil en el alcance individual", () => {
  for (const esperado of SLUGS_PERFIL) {
    const ruta = rutaDePerfil(esperado, "chats");
    assert.equal(perfilDeNavegacion(ruta), esperado);
    for (const perfil of SLUGS_PERFIL) {
      assert.equal(leerAlcance({ alcance: "perfil", perfil, ruta }).ok, perfil === esperado, ruta + " " + perfil);
    }
  }
});

test("los detalles y las pantallas compartidas conservan el contexto explícito", () => {
  for (const ruta of ["/inbox/caso-ficticio", "/inbox/caso-ficticio?volver=/inbox", "/salud", "/inbox-archivo", "/campanas"]) {
    assert.equal(perfilDeRuta(ruta), null, ruta);
    assert.equal(leerAlcance({ ruta, perfil: "marketing" }).ok, true);
  }
  for (const ruta of ["/inbox/caso-ficticio?perfil=marketing", "/salud?perfil=marketing", "/panel/marketing/chats"]) {
    assert.equal(perfilDeRuta(ruta), "marketing");
    assert.equal(leerAlcance({ ruta, perfil: "juridico" }).ok, false);
  }
});

test("el alcance general sigue siendo explícito y exige perfil por herramienta", () => {
  const todos = leerAlcance({ alcance: "todos", ruta: "/inbox" });
  assert.ok(todos.ok);
  assert.equal(todos.valor.tipo, "todos");
  assert.equal(perfilDeHerramienta(todos.valor, undefined).ok, false);
  assert.equal(perfilDeHerramienta(todos.valor, "marketing").ok, true);
  assert.equal(leerAlcance({ ruta: "/inbox" }).ok, false);
});
