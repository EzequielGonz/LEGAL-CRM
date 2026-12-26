/**
 * Agente Claude del panel (12/12): una sola herramienta por función. Las
 * repetidas (cifras, captados, campañas, Salud del bot y memoria del Cerebro)
 * se unieron en la que hace lo mismo o más, y pedir_cambio_de_codigo (de
 * Jarvis: «vos nunca cambiás código») ya no se le da al agente. Puro.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { CONEXIONES_REPETIDAS, customTools, declaracionesConexiones, NOMBRES_CONEXIONES_AGENTE, PANEL_SIN_AGENTE, sistemaAgente, toolsetAgente } from "@/lib/claude/agente/definicion";
import { declaracionesDelPanelParaAgente } from "@/lib/asistente/motor";
import { HERRAMIENTAS_DEL_CEREBRO } from "@/lib/cerebro/nucleo/herramientas";
import { CONEXIONES } from "@/lib/claude/conexiones";

const nombresDelAgente = () => customTools(declaracionesDelPanelParaAgente()).map((t) => t.name);

test("herramientas: el agente recibe una sola por función (sin las repetidas)", () => {
  const nombres = nombresDelAgente();
  assert.equal(new Set(nombres).size, nombres.length);
  for (const [repetida, reemplazo] of Object.entries(CONEXIONES_REPETIDAS)) {
    assert.ok(!nombres.includes(repetida), `${repetida} no va`);
    assert.ok(nombres.includes(reemplazo), `${reemplazo} la reemplaza`);
  }
  for (const n of ["consultar_cerebro", "pedir_cambio_de_codigo", "ir_a_pantalla"]) {
    assert.ok(PANEL_SIN_AGENTE.includes(n), n);
    assert.ok(!nombres.includes(n), `${n} no va`);
  }
  for (const n of ["leer_cerebro", "anotar_en_cerebro", "chats_que_esperan", "mapa_del_codigo", "buscar_en_internet", "resumen_general"]) assert.ok(nombres.includes(n), n);
  assert.equal(declaracionesConexiones().length, CONEXIONES.length - Object.keys(CONEXIONES_REPETIDAS).length);
});

test("herramientas: una sesión abierta con una versión vieja del agente todavía puede pedir las repetidas", () => {
  for (const n of Object.keys(CONEXIONES_REPETIDAS)) assert.ok(NOMBRES_CONEXIONES_AGENTE.includes(n), n);
});

test("herramientas: leer_cerebro une el núcleo y la búsqueda en la memoria", () => {
  const leer = HERRAMIENTAS_DEL_CEREBRO.find((h) => h.name === "leer_cerebro") as any;
  assert.ok(leer.parametersJsonSchema.properties.pregunta, "acepta pregunta");
  assert.ok(leer.parametersJsonSchema.properties.perfil, "acepta perfil");
  assert.equal(leer.parametersJsonSchema.required, undefined, "sin pregunta lee el núcleo");
  assert.match(leer.description, /Con pregunta/);
});

test("herramientas: la búsqueda en internet es una sola (buscar_en_internet) y el agente lo sabe", () => {
  const web = toolsetAgente().configs.find((c) => c.name === "web_search");
  assert.equal(web?.enabled, false);
  assert.match(sistemaAgente(), /buscar_en_internet/);
  assert.match(sistemaAgente(), /CONECTORES/);
  assert.doesNotMatch(sistemaAgente(), /pedir_cambio_de_codigo|memoria_del_cerebro|consultar_cerebro/);
});
