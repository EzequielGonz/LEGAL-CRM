/**
 * Puente motor de la empresa → escena del edificio (11/12): pisos, estados y cuándo se usa el motor.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { estadoDeAgenteMotor, estadoEdificioDesdeMotor, PISO_DE_MOTOR } from "../../src/lib/oficina/edificio-motor";
import { estadoEmpresaSinBase } from "../../src/lib/oficina/empresa/tipos";
import { estadoEmpresaDesdeTareas, PISOS } from "../../src/lib/oficina/edificio-datos";

const respaldo = estadoEmpresaDesdeTareas([], null, new Date("2026-12-11T20:00:00Z"));

test("los seis pisos del motor tienen su piso en la escena", () => {
  assert.deepEqual(Object.values(PISO_DE_MOTOR).sort(), [...PISOS].sort());
});

test("estados del motor → estados de la escena", () => {
  assert.equal(estadoDeAgenteMotor("listo", null), "esperando_ok");
  assert.equal(estadoDeAgenteMotor("trabajando", "produce"), "trabajando");
  assert.equal(estadoDeAgenteMotor("trabajando", "revisa"), "revisando");
  assert.equal(estadoDeAgenteMotor("en_cola", null), "en_pausa");
  assert.equal(estadoDeAgenteMotor("libre", null), "en_pausa");
});

test("sin motor, o con la empresa apagada y sin nada en marcha, se ve el trabajo de la Oficina", () => {
  assert.equal(estadoEdificioDesdeMotor(null, respaldo), respaldo);
  const apagada = estadoEmpresaSinBase(new Date("2026-12-11T20:00:00Z"));
  assert.equal(estadoEdificioDesdeMotor(apagada, respaldo), respaldo);
});

test("con la empresa encendida, la escena muestra sus agentes, con el Director en su despacho", () => {
  const base = estadoEmpresaSinBase(new Date("2026-12-11T20:00:00Z"));
  if (base.agentes.length === 0) return; // sin organigrama no hay nada que traducir
  const m = { ...base, migracionAplicada: true, encendida: true };
  const e = estadoEdificioDesdeMotor(m, respaldo);
  assert.equal(e.origen, "motor");
  assert.equal(e.pisos.length, 6);
  assert.ok(e.agentes.every((a) => PISOS.includes(a.piso)));
  const director = e.agentes.find((a) => a.director);
  assert.ok(director, "hay un Director");
  assert.equal(director!.piso, "direccion");
  assert.equal(director!.sala, "despacho");
  assert.ok(e.agentes.every((a) => a.sala !== "para-tu-ok"));
});
