import { test } from "node:test";
import assert from "node:assert/strict";
import { ENTRADA_LOBBY, PISOS_TORRE, PISOS_OFICINA, buscarPuestos, estadoTorre, plantaDePiso, puntoLibre, recibePedidos, resumenPiso, respuestaRapida } from "@/lib/oficina/torre";
import { conDespachos } from "@/lib/oficina/torre-vida";

const { agentes } = estadoTorre({ tareas: [], motor: null, gasto: null });
const actuales = agentes.filter((a) => !a.previsto);
const previstos = agentes.filter((a) => a.previsto);

test("la recepción se abre frente al mostrador con el pasillo libre", () => {
  const planta = conDespachos("lobby", plantaDePiso("lobby", agentes));
  assert.ok(ENTRADA_LOBBY.z > 1 && ENTRADA_LOBBY.z < 4);
  for (let z = -1.1; z <= 10.5; z += 0.15) assert.ok(puntoLibre(0, z, planta.cajas));
  assert.equal(planta.personas.length, 6);
  assert.equal(new Set(planta.personas.map((p) => p.x)).size, planta.personas.length);
});

test("cada planta de trabajo gana especialidades, sin inventar actividad ni ocupar el estacionamiento", () => {
  assert.equal(new Set(agentes.map(a => a.id)).size, agentes.length);
  for (const { id } of [...PISOS_TORRE, ...PISOS_OFICINA]) {
    const nuevos = previstos.filter(a => a.piso === id);
    assert.ok(id === "cochera" ? nuevos.length === 0 : nuevos.length >= 2);
    const antes = resumenPiso(actuales, id);
    const despues = resumenPiso(agentes, id);
    assert.deepEqual(despues, { ...antes, previstos: nuevos.length });
    const planta = plantaDePiso(id, agentes);
    assert.equal(planta.personas.length, planta.mesas.length);
    assert.equal(planta.personas.filter(p => p.previsto).length, nuevos.length);
    for (const p of planta.personas) assert.equal(!!p.previsto, nuevos.some(a => p.agente === a.id));
    for (const a of nuevos) {
      assert.equal(planta.personas.filter(p => p.agente === a.id).length, 1);
      assert.equal(recibePedidos(a), false);
      assert.equal(a.estado, "en_pausa");
      assert.equal(a.tarea, null);
      assert.ok(respuestaRapida(a, "sigue", true).includes(a.rol));
    }
  }
});

test("las funciones se encuentran sin sumarlas a quienes están trabajando o reciben pedidos", () => {
  assert.deepEqual(buscarPuestos(agentes, "previsto"), previstos);
  assert.ok(buscarPuestos(agentes, "vigencia de memoria").some(a => a.previsto));
  for (const filtro of ["actividad", "auditoria", "pedidos"] as const) {
    assert.deepEqual(buscarPuestos(agentes, "", filtro), buscarPuestos(actuales, "", filtro));
  }
});
