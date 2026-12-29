/**
 * Entorno de evaluación del chat de Claude (12/12): casos, controles fijos, juez a ciegas y resumen.
 * Sin red: no llama a ningún modelo.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { controlesFijos, leerVeredicto, promptJuez, resumir, type Caso, type ResultadoCaso } from "../evals/claude-panel/reglas";

const casos = JSON.parse(readFileSync(new URL("../evals/claude-panel/casos.json", import.meta.url), "utf8")).casos as Caso[];
const panel = JSON.parse(readFileSync(new URL("../evals/claude-panel/panel-simulado.json", import.meta.url), "utf8"));

test("casos: entre 30 y 50, ids únicos, con criterios, origen y formato válido", () => {
  assert.ok(casos.length >= 30 && casos.length <= 50);
  assert.equal(new Set(casos.map((c) => c.id)).size, casos.length);
  for (const c of casos) {
    assert.ok(c.criterios.length > 0, c.id);
    assert.match(c.origen, /^2026-\d\d-\d\d.*(textual|adaptado)$/, c.id);
    assert.ok(["corto", "tabla", "pasos", "libre"].includes(c.formato), c.id);
  }
});

test("casos y simulador: sin teléfonos, mails ni claves", () => {
  const todo = JSON.stringify(casos) + JSON.stringify(panel);
  assert.doesNotMatch(todo, /\+?54\s?9?\s?\d{2,4}[\s-]?\d{3,4}[\s-]?\d{4}/);
  assert.doesNotMatch(todo, /[\w.+-]+@[\w-]+\.[\w.]+/);
  assert.doesNotMatch(todo, /sk-ant-|AIza[0-9A-Za-z_-]{10,}/);
});

test("controles fijos: voseo, relleno, precios para clientes, largo y tabla", () => {
  const c = controlesFijos({ formato: "corto", categoria: "redaccion" }, "¡Claro! Puedes pagar $ 50.000 en cuotas. ¿Querés que te ayude con algo más?");
  assert.deepEqual(c.fallas, ["tutea", "empieza con relleno", "cierra con relleno", "da precios en un texto para clientes"]);
  assert.deepEqual(controlesFijos({ formato: "tabla", categoria: "panel" }, "Tenés 4 esperando.").fallas, ["falta la tabla"]);
  assert.deepEqual(controlesFijos({ formato: "tabla", categoria: "panel" }, "| Perfil | N |\n|---|---|\n| VITA | 4 |").fallas, []);
  assert.deepEqual(controlesFijos({ formato: "corto", categoria: "gasto" }, "Gemini: USD 18,4 de USD 30.").fallas, []);
  assert.ok(controlesFijos({ formato: "corto", categoria: "gasto" }, "x".repeat(1000)).fallas.includes("larga para un pedido corto"));
});

test("juez: pedido a ciegas con criterios y lectura tolerante del veredicto", () => {
  const p = promptJuez(casos[0], "AAA", "BBB");
  assert.match(p, /<respuesta_A>\nAAA/);
  assert.match(p, /<respuesta_B>\nBBB/);
  assert.doesNotMatch(p, /actual|nueva/i);
  const v = leerVeredicto('Listo: {"puntaje_a": 8, "puntaje_b": 5, "criticos_a": [], "criticos_b": ["inventa"], "ganador": "A", "razon": "más corta"}');
  assert.deepEqual([v.puntajeA, v.puntajeB, v.ganador, v.criticosB], [8, 5, "A", ["inventa"]]);
  assert.equal(leerVeredicto("sin json").ganador, "empate");
  assert.equal(leerVeredicto('{"puntaje_a": 99, "ganador": "C"}').puntajeA, null);
});

test("resumen: preferencia entre los decididos y puerta de aprobación", () => {
  const lado = (p: number, criticos: string[] = []) => ({ texto: "", consultas: [], propuso: false, controles: controlesFijos({ formato: "libre", categoria: "x" }, "hola vos"), puntaje: p, criticos, uso: {} });
  const r: ResultadoCaso[] = [
    { id: "1", categoria: "a", actual: lado(5), nueva: lado(8), ganador: "nueva", razon: "" },
    { id: "2", categoria: "a", actual: lado(6), nueva: lado(7), ganador: "nueva", razon: "" },
    { id: "3", categoria: "b", actual: lado(7), nueva: lado(6), ganador: "actual", razon: "" },
    { id: "4", categoria: "b", actual: lado(7), nueva: lado(7), ganador: "empate", razon: "" },
  ];
  const s = resumir(r);
  assert.equal(s.preferencia, 67);
  assert.equal(s.gana.empate, 1);
  assert.equal(s.aprueba, true);
  assert.match(s.texto, /PASA/);
  r[0].nueva = lado(8, ["inventa"]);
  assert.equal(resumir(r).aprueba, false);
});
