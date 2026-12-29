import { test } from "node:test";
import assert from "node:assert/strict";
import { PASOS_GUIA, decidirAplicacion, decidirPorVersion, type CandidataParaCandado } from "@/lib/laboratorio/candado";

const base: CandidataParaCandado = { version: 3, soloEstePerfil: true, vetada: false, veredicto: { gano: true, motivo: "Ganó 8 de 8." } };

test("candado: solo se aplica una candidata de un perfil que ganó la batería", () => {
  assert.equal(decidirAplicacion(base).ok, true);
});

test("candado: sin batería corrida no se aplica", () => {
  const d = decidirAplicacion({ ...base, veredicto: null });
  assert.equal(d.ok, false);
  assert.match(d.motivo, /batería/);
});

test("candado: si no ganó, no se aplica y se explica por qué", () => {
  const d = decidirAplicacion({ ...base, veredicto: { gano: false, motivo: "Falló un caso crítico." } });
  assert.equal(d.ok, false);
  assert.match(d.motivo, /No ganó/);
  assert.match(d.motivo, /caso crítico/);
});

test("candado: versión vetada o de varios perfiles no se aplica aunque tenga veredicto", () => {
  assert.equal(decidirAplicacion({ ...base, vetada: true }).ok, false);
  assert.equal(decidirAplicacion({ ...base, soloEstePerfil: false }).ok, false);
});

test("candado: una versión que no es candidata (o no existe) no se aplica", () => {
  assert.equal(decidirAplicacion(null).ok, false);
  assert.equal(decidirAplicacion(undefined).ok, false);
  assert.equal(decidirPorVersion([base], 99).ok, false);
  assert.equal(decidirPorVersion([base], 3).ok, true);
});

test("guía: tres pasos que llevan a las secciones existentes", () => {
  assert.deepEqual(PASOS_GUIA.map((p) => p.ancla), ["simulador", "roles", "bateria"]);
  assert.deepEqual(PASOS_GUIA.map((p) => p.titulo), ["Probá el bot", "Pedí el cambio en palabras", "Compará"]);
});
