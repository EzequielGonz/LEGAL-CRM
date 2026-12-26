import { test } from "node:test";
import assert from "node:assert/strict";
import { clasesInsignia, tonoDeEstadoConversacion } from "@/lib/diseno/insignias";

test("insignias · cada estado de conversación tiene su tono", () => {
  assert.equal(tonoDeEstadoConversacion("calificado"), "ok");
  assert.equal(tonoDeEstadoConversacion("cerrado_ganado"), "ok");
  assert.equal(tonoDeEstadoConversacion("esperando_respuesta_prospecto"), "aviso");
  assert.equal(tonoDeEstadoConversacion("cerrado_perdido"), "error");
  assert.equal(tonoDeEstadoConversacion("requiere_atencion_humana"), "error");
  assert.equal(tonoDeEstadoConversacion("en_conversacion"), "info");
  assert.equal(tonoDeEstadoConversacion("calificando"), "info");
  assert.equal(tonoDeEstadoConversacion("agendado"), "oro");
  assert.equal(tonoDeEstadoConversacion("nuevo"), "neutro");
  assert.equal(tonoDeEstadoConversacion("no_califica"), "neutro");
});

test("insignias · un estado desconocido o vacío queda neutro", () => {
  assert.equal(tonoDeEstadoConversacion("otro_estado"), "neutro");
  assert.equal(tonoDeEstadoConversacion(""), "neutro");
  assert.equal(tonoDeEstadoConversacion(null), "neutro");
  assert.equal(tonoDeEstadoConversacion(undefined), "neutro");
});

test("insignias · las clases comunes llevan el tono en data-tono", () => {
  assert.deepEqual(clasesInsignia("aviso"), { className: "d-insignia", "data-tono": "aviso" });
  assert.deepEqual(clasesInsignia(), { className: "d-insignia", "data-tono": "neutro" });
});
