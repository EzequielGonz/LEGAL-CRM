/**
 * 11/12 (Dirección): agujeros de datos personales que integración «a» dejó pendientes.
 * - taparDatosEnTexto: DNI y teléfonos con puntos, espacios dobles o paréntesis.
 * - anonimizarTexto (entrenamiento semanal): el nombre que abre la oración seguido de un verbo.
 * Datos inventados: ningún caso es de un prospecto real.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { taparDatosEnTexto } from "../../src/lib/bases/datos-excel";
import { anonimizarTexto, quedanDatos } from "../../src/lib/agentes/anonimizar";

test("taparDatosEnTexto tapa DNI y teléfonos con puntos, espacios o paréntesis", () => {
  for (const t of [
    "DNI 30.123.456",
    "dni 8.123.456",
    "DNI 30. 123. 456",
    "tel 11.4444.5555",
    "tel 11 4444 5555",
    "tel 11  4444  5555",
    "tel (011) 4444-5555",
    "cel +54 9 11 4444-5555",
  ]) {
    const r = taparDatosEnTexto(t);
    assert.match(r, /\[número\]/, t);
    assert.doesNotMatch(r, /\d{3}/, `${t} → ${r}`);
  }
});

test("taparDatosEnTexto deja los números cortos", () => {
  assert.equal(taparDatosEnTexto("edad 45 años, auto 2019"), "edad 45 años, auto 2019");
  assert.equal(taparDatosEnTexto("plan 210, km 3500"), "plan 210, km 3500");
});

test("anonimizarTexto tapa el nombre que abre la oración seguido de un verbo o pronombre", () => {
  assert.equal(anonimizarTexto("Yamila pregunta por el plan"), "[nombre] pregunta por el plan");
  assert.equal(anonimizarTexto("Josefa necesita un abogado"), "[nombre] necesita un abogado");
  assert.equal(anonimizarTexto("Hola. Brenda me dijo que llame"), "Hola. [nombre] me dijo que llame");
  assert.equal(anonimizarTexto("Ximena consulta por la prepaga"), "[nombre] consulta por la prepaga");
});

test("anonimizarTexto no tapa palabras comunes que abren la oración", () => {
  for (const t of ["Ayer me llamaron", "Recién te escribí", "Hay cobertura?", "Quiero saber del plan", "Mi hija quiere info", "Toyota tiene planes?"]) {
    assert.equal(anonimizarTexto(t), t);
  }
});

test("anonimizarTexto tapa DNI y teléfonos con puntos y no deja datos", () => {
  for (const t of ["Mi DNI es 30.123.456", "llamame al 11.4444.5555", "llamame al 11 4444 5555"]) {
    const r = anonimizarTexto(t);
    assert.ok(!quedanDatos(r), `${t} → ${r}`);
  }
});
