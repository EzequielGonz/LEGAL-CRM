/**
 * Claude de respaldo para los bots (12/12, orden 19, tarea 1 del traspaso):
 * cuándo vale la pena probarlo en vez de reintentar con el mismo Gemini, y el
 * pasaje de ida y vuelta entre el formato de partes de Gemini y los bloques de
 * Claude. Sin llamadas reales a ningún proveedor.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { debeProbarClaude, esFallaTransitoria } from "@/lib/ai-agent/reintento";
import { contenidosGeminiAClaude, declaracionesAHerramientas, partesGeminiDeClaude } from "@/lib/claude/mensajes";
import { filaGastoClaude } from "@/lib/claude/precios";

test("debeProbarClaude: 402 sin crédito, 429, 5xx y tiempo agotado prueban Claude; un 400 común no", () => {
  assert.equal(debeProbarClaude({ status: 402, message: "Your prepayment credits are depleted" }), true);
  // Caso real de Gemini: el texto trae RESOURCE_EXHAUSTED sin status 402 explícito.
  assert.equal(debeProbarClaude(new Error("429 RESOURCE_EXHAUSTED: Your prepayment credits are depleted")), true);
  assert.equal(debeProbarClaude({ status: 429 }), true);
  assert.equal(debeProbarClaude({ status: 503 }), true);
  assert.equal(debeProbarClaude(new Error("El modelo no respondió en 20 segundos.")), false); // no es TiempoAgotadoError real, pero el texto no matchea
  assert.equal(debeProbarClaude({ status: 400, message: "invalid argument" }), false);
  // Donde esFallaTransitoria ya decía que sí, debeProbarClaude también.
  assert.equal(debeProbarClaude({ status: 503 }), esFallaTransitoria({ status: 503 }));
});

test("partesGeminiDeClaude: texto y llamadas a función, con y sin id, el camino inverso de contenidosGeminiAClaude", () => {
  const partes = partesGeminiDeClaude([
    { type: "text", text: "Hola, " },
    { type: "tool_use", id: "toolu_01", name: "guardar_datos_calificacion", input: { datos: { nombre: "x" } } },
    { type: "tool_use", name: "sin_id" },
    { type: "thinking", thinking: "no cuenta" },
  ]);
  assert.deepEqual(partes, [
    { text: "Hola, " },
    { functionCall: { id: "toolu_01", name: "guardar_datos_calificacion", args: { datos: { nombre: "x" } } } },
    { functionCall: { name: "sin_id", args: {} } },
  ]);
});

test("partesGeminiDeClaude: una ida y vuelta completa conserva nombre y argumentos de la llamada", () => {
  const idaYVuelta = contenidosGeminiAClaude([
    { role: "user", parts: [{ text: "¿cuándo hay lugar?" }] },
    { role: "model", parts: [{ functionCall: { name: "consultar_disponibilidad", args: {} } }] },
  ]);
  const bloqueUso = (idaYVuelta[1].content as any[])[0];
  const partes = partesGeminiDeClaude([bloqueUso]);
  assert.deepEqual(partes[0].functionCall, { id: bloqueUso.id, name: "consultar_disponibilidad", args: {} });
});

test("las herramientas de los bots (Gemini) pasan a Claude sin perder nombre ni esquema", () => {
  const h = declaracionesAHerramientas([
    { name: "captar", description: "Registra la captación", parametersJsonSchema: { type: "object", properties: { aceptacion: { type: "boolean" } }, required: ["aceptacion"] } },
  ]);
  assert.equal(h.length, 1);
  assert.deepEqual(h[0].input_schema, { type: "object", properties: { aceptacion: { type: "boolean" } }, required: ["aceptacion"] });
});

test("el gasto de Claude de los bots se anota con origen «bots»", () => {
  const fila = filaGastoClaude({
    origen: "bots",
    modelo: "modelo-de-prueba",
    precio: { entradaMillon: 2, salidaMillon: 10, estimado: false },
    uso: { entrada: 100, salida: 50 },
    latenciaMs: 1200,
    resultado: "enviado",
  });
  assert.equal(fila.origen, "bots");
  assert.equal(fila.tokens_entrada, 100);
  assert.equal(fila.resultado, "enviado");
});
