/** La ficha muestra el estado de la cita en palabras, no la clave cruda (auditoría de interfaz, 11/12). */
import test from "node:test";
import assert from "node:assert/strict";
import { estadoCitaLegible } from "@/lib/agenda-vista";

test("estados conocidos en palabras", () => {
  assert.equal(estadoCitaLegible("realizada"), "Asistió");
  assert.equal(estadoCitaLegible("ausente"), "No asistió");
  assert.equal(estadoCitaLegible("CONFIRMADA"), "Confirmada");
});

test("desconocidos o vacíos, legibles igual", () => {
  assert.equal(estadoCitaLegible("en_espera"), "En espera");
  assert.equal(estadoCitaLegible(null), "Sin estado");
});
