import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { destinoSinTexto } from "../../src/lib/ai-agent/respuesta-vacia";

// 4/12 · auditoría (K062): si Gemini devolvía una respuesta vacía, la persona quedaba sin respuesta y nadie se enteraba.

const base = { texto: "", retenido: false, derivado: false, detencionPendiente: false, herramientasUsadas: 0 };

test("respuesta vacía: sin texto ni acciones se trata como falla del modelo (se reintenta)", () => {
  assert.equal(destinoSinTexto(base), "reintentar");
  assert.equal(destinoSinTexto({ ...base, texto: "   " }), "reintentar");
});

test("respuesta vacía: si el bot ya hizo acciones no se repite el turno, pasa a una persona", () => {
  assert.equal(destinoSinTexto({ ...base, herramientasUsadas: 2 }), "pedir_persona");
});

test("respuesta vacía: el silencio intencional se respeta", () => {
  assert.equal(destinoSinTexto({ ...base, texto: "Hola" }), "nada");
  assert.equal(destinoSinTexto({ ...base, retenido: true }), "nada");
  assert.equal(destinoSinTexto({ ...base, derivado: true, herramientasUsadas: 1 }), "nada");
  assert.equal(destinoSinTexto({ ...base, detencionPendiente: true, herramientasUsadas: 1 }), "nada");
});

test("respuesta vacía: el turno del bot usa la regla antes de registrar el resultado", () => {
  const agente = readFileSync(join(process.cwd(), "src/lib/ai-agent/agent.ts"), "utf8");
  const regla = agente.indexOf("destinoSinTexto({");
  assert.ok(regla > 0 && regla < agente.indexOf("// Falla del modelo: se registra y se deja para atención humana."), "la regla corre dentro del tramo que atrapa fallas del modelo");
  assert.match(agente, /if \(sinTexto === "reintentar"\) throw new Error\(ERROR_RESPUESTA_VACIA\)/);
});

test("respuesta vacía: si una herramienta pidió no responder, no pasa a una persona (5/12)", () => {
  assert.equal(destinoSinTexto({ texto: "", retenido: false, derivado: false, detencionPendiente: false, silencioPedido: true, herramientasUsadas: 1 }), "nada");
});
