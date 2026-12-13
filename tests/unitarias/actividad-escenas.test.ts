import { test } from "node:test";
import assert from "node:assert/strict";
import { buscarAgentes, estadoTorre, type AgenteTorre } from "../../src/lib/oficina/torre";
import { ordenesDeFilas, viajesDe, type FilaOrden } from "../../src/lib/cerebro/universo";

test("el directorio encuentra la mesa de un rubro sin tildes y muestra primero los puestos que reciben pedidos", () => {
  const { agentes } = estadoTorre({ tareas: [], motor: null, gasto: null });
  const encontrados = buscarAgentes(agentes, "  VITA   captacion ", "pedidos");
  assert.ok(encontrados.length > 0);
  assert.ok(encontrados.every((a) => a.rubro === "juridico" && a.piso === "captacion" && a.area));
  assert.deepEqual(buscarAgentes(agentes, "rubro-inexistente", "todos"), []);
});

test("la actividad cuenta roles y no ayudantes, respeta cada estado y no incluye el texto de las tareas en el índice", () => {
  const base = estadoTorre({ tareas: [], motor: null, gasto: null }).agentes[0];
  const lista: AgenteTorre[] = (["en_pausa", "esperando_ok", "revisando", "trabajando"] as const).map((estado) =>
    ({ ...base, id: estado, estado, equipo: 3, tarea: "texto-privado" }));
  assert.deepEqual(buscarAgentes(lista, "", "activos").map((a) => a.id), ["revisando", "trabajando"]);
  assert.deepEqual(buscarAgentes(lista, "", "auditoria").map((a) => a.id), ["esperando_ok"]);
  assert.equal(buscarAgentes(lista, "", "todos").at(-1)?.estado, "en_pausa");
  assert.equal(lista[0].estado, "en_pausa");
  assert.deepEqual(buscarAgentes(lista, "texto-privado", "todos"), []);
});

test("el universo limita las rutas después de elegir el rubro o el área y conserva las órdenes fallidas", () => {
  const fila: FilaOrden = { id: "1", organo: "motor_campanas", tipo: "campana", rubro: "juridico", titulo: "Campaña", motivo: null, estado: "ejecutada", quien: "cerebro", created_at: "2026-12-13T12:00:00Z" };
  const ordenes = ordenesDeFilas([fila, { ...fila, id: "2", estado: "fallida", rubro: "marketing", organo: "rol_empresa", created_at: "2026-12-13T10:00:00Z" }], null);
  assert.deepEqual(viajesDe(ordenes, 1, "marketing"), [{ orden: "2", hacia: "oficina", luego: "marketing", fallo: true }]);
  assert.deepEqual(viajesDe(ordenes, 1, "oficina"), viajesDe(ordenes, 1, "marketing"));
  assert.deepEqual(viajesDe(ordenes, 1, "bot"), []);
  assert.equal(viajesDe(ordenes).length, 2);
});
