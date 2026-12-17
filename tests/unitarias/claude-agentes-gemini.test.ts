/**
 * Agentes Gemini dentro de /claude (12/12): el catálogo de roles y el mensaje
 * que se le arma al asistente del perfil. Puras.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { AGENTES_GEMINI, agenteGeminiPorId, mensajeAgenteGemini, pedidoCompletoAgenteGemini } from "@/lib/claude/agentes-gemini";

test("hay cuatro roles, cada uno con id único y nombre", () => {
  assert.equal(AGENTES_GEMINI.length, 4);
  const ids = AGENTES_GEMINI.map((a) => a.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const a of AGENTES_GEMINI) {
    assert.ok(a.nombre.length > 0);
    assert.ok(a.rol.length > 0);
  }
});

test("agenteGeminiPorId encuentra por id y no inventa uno que no existe", () => {
  assert.equal(agenteGeminiPorId("redactor")?.nombre, "Redactor de respuestas");
  assert.equal(agenteGeminiPorId("no-existe"), undefined);
});

test("el redactor necesita persona: sin ella, pide a la primera que espera", () => {
  const redactor = agenteGeminiPorId("redactor")!;
  const sinPersona = mensajeAgenteGemini(redactor, "", "");
  assert.match(sinPersona, /primera persona que espera respuesta/);
  const conPersona = mensajeAgenteGemini(redactor, "más breve", "Juan P.");
  assert.match(conPersona, /Es para: Juan P\./);
  assert.match(conPersona, /Indicación: más breve/);
});

test("el resumen no necesita persona ni pedido obligatorio", () => {
  const resumen = agenteGeminiPorId("resumen")!;
  const msj = mensajeAgenteGemini(resumen, "", "");
  assert.match(msj, /usá tu criterio/);
  assert.doesNotMatch(msj, /Es para:/);
});

test("todo mensaje deja en claro que lo que cambia algo queda como propuesta", () => {
  for (const a of AGENTES_GEMINI) {
    assert.match(mensajeAgenteGemini(a, "x", "y"), /propuesta/);
  }
});

test("recorta pedido y persona muy largos, y no deja pasar etiquetas de más", () => {
  const revisor = agenteGeminiPorId("revisor")!;
  const largo = "a".repeat(5000);
  const msj = mensajeAgenteGemini(revisor, largo, "");
  assert.ok(msj.length < 2500);
});

test("pedidoCompletoAgenteGemini exige persona para el redactor y pedido para ideas y revisor", () => {
  const redactor = agenteGeminiPorId("redactor")!;
  const resumen = agenteGeminiPorId("resumen")!;
  const ideas = agenteGeminiPorId("ideas")!;
  assert.equal(pedidoCompletoAgenteGemini(redactor, "", ""), false);
  assert.equal(pedidoCompletoAgenteGemini(redactor, "", "Juan"), true);
  assert.equal(pedidoCompletoAgenteGemini(resumen, "", ""), true);
  assert.equal(pedidoCompletoAgenteGemini(ideas, "", ""), false);
  assert.equal(pedidoCompletoAgenteGemini(ideas, "5 ideas", ""), true);
});
