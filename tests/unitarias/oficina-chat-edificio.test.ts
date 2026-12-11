import { test } from "node:test";
import assert from "node:assert/strict";
import { canalDelEdificio, estadoParaChat, respuestaDelEdificio } from "@/lib/oficina/chat-edificio";
import type { AgenteEmpresa } from "@/lib/oficina/edificio-datos";

function agente(parcial: Partial<AgenteEmpresa>): AgenteEmpresa {
  return { id: "x", nombre: "Guionista", rol: "Escribe guiones", piso: "redes", sala: "piezas", estado: "en_pausa", tarea: null, gastoUsd: null, area: "redes", ...parcial } as AgenteEmpresa;
}

test("estadoParaChat traduce los estados del edificio", () => {
  assert.equal(estadoParaChat({ estado: "trabajando", tarea: "a" }), "trabajando");
  assert.equal(estadoParaChat({ estado: "revisando", tarea: "a" }), "trabajando");
  assert.equal(estadoParaChat({ estado: "esperando_ok", tarea: "a" }), "listo");
  assert.equal(estadoParaChat({ estado: "en_pausa", tarea: "a" }), "en_cola");
  assert.equal(estadoParaChat({ estado: "en_pausa", tarea: null }), "libre");
});

test("respuestaDelEdificio contesta con la tarea y sin inventar porcentajes", () => {
  const a = agente({ estado: "trabajando", tarea: "Tres guiones" });
  assert.match(respuestaDelEdificio(a, "que") ?? "", /Tres guiones/);
  const cuanto = respuestaDelEdificio(a, "cuanto") ?? "";
  assert.doesNotMatch(cuanto, /%/);
  assert.match(respuestaDelEdificio(agente({ estado: "esperando_ok", tarea: "X" }), "cuanto") ?? "", /OK/);
  assert.equal(respuestaDelEdificio(agente({ area: null }), "que"), null);
});

test("canalDelEdificio usa primero los pasos reales y después el estado de ahora", () => {
  const tareas = [{ id: "t1", titulo: "Landing", recorrido: [{ area: "seo" as const, agente: "Conversión", nota: "Dejé la prueba A/B", at: "2026-12-11T10:00:00Z" }] }];
  const empresa = { agentes: [agente({ nombre: "Guionista", estado: "trabajando", tarea: "Guiones" }), agente({ id: "y", nombre: "Animador", estado: "en_pausa", tarea: null })] };
  const canal = canalDelEdificio(tareas, empresa, 5);
  assert.equal(canal[0].quien, "Conversión");
  assert.equal(canal[0].texto, "Dejé la prueba A/B");
  assert.ok(canal.some((m) => m.quien === "Guionista" && /Guiones/.test(m.texto)));
  // Nadie «va por un café»: el edificio no muestra ese paseo.
  assert.ok(canal.every((m) => !/café/.test(m.texto)));
  assert.ok(canal.every((m) => m.quien !== "Animador"));
});

test("canalDelEdificio vacío si nadie trabaja ni dejó pasos", () => {
  assert.deepEqual(canalDelEdificio([], { agentes: [agente({})] }), []);
});
