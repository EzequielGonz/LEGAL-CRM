import { test } from "node:test";
import assert from "node:assert/strict";
import Module from "node:module";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { pasoDeEtapa, tasa, type CifrasPeriodo } from "../../src/lib/hoy/periodos";
import { leyendaRespondieron, type DiaSerie } from "../../src/lib/resultados-grafico";

// 24/12 · Resultados: ninguna proporción pasa de 100 % ni dice «de N» si N no contiene al número. Cifras inventadas.
(globalThis as { React?: unknown }).React = React;
// La pantalla arrastra hojas de estilo que Node no sabe leer: se ignoran antes de cargarla.
(Module as unknown as { _extensions: Record<string, unknown> })._extensions[".css"] = () => {};
const { EmbudoVista } = require("@/components/resultados/embudo-periodo") as typeof import("@/components/resultados/embudo-periodo");

const cifras = (d: Partial<CifrasPeriodo> = {}): CifrasPeriodo => ({ contactados: 28, respondieron: 42, conversaron: 20, oportunidades: 14, captados: 5, derivados: 4, ventas: 1, perdidos: 2, ...d });
const pantalla = (c: CifrasPeriodo) => renderToStaticMarkup(React.createElement(EmbudoVista, { slug: "juridico", c, antes: null, periodo: "semana", ver: "captados" }));
const NOTA_ANTES = "incluye gente contactada antes o que escribió por su cuenta";

test("tasa: hasta 100 %; si la parte es mayor que el total, no hay tasa", () => {
  assert.equal(tasa(42, 28), null);
  assert.equal(tasa(28, 28), "100,0 %");
  assert.equal(tasa(14, 42), "33,3 %");
});

test("paso de etapa: proporción con su nota, o la cifra sola con la aclaración que corresponde", () => {
  assert.deepEqual(pasoDeEtapa(14, 28, "de los contactados", "incluye gente de antes"), { paso: "50,0 %", fraccion: 0.5, nota: "de los contactados" });
  assert.deepEqual(pasoDeEtapa(42, 28, "de los contactados", "incluye gente de antes"), { paso: null, fraccion: null, nota: "incluye gente de antes" });
  assert.deepEqual(pasoDeEtapa(3, 0, "de los contactados", "incluye gente de antes"), { paso: null, fraccion: null, nota: "incluye gente de antes" });
  assert.deepEqual(pasoDeEtapa(3, null, "de los contactados", "incluye gente de antes"), { paso: null, fraccion: null, nota: "sin dato para comparar" });
  assert.deepEqual(pasoDeEtapa(0, 0, "de los contactados", "incluye gente de antes"), { paso: null, fraccion: null, nota: "de los contactados" });
});

test("embudo: 42 respondieron con 28 contactados se muestra solo, sin «de 28» ni «150 %»", () => {
  const html = pantalla(cifras());
  assert.doesNotMatch(html, /150,0|42 de|>de 28</);
  assert.equal(html.split(NOTA_ANTES).length - 1, 2, "en la tarjeta y en «Ver más etapas»");
  assert.equal(html.split("Primer mensaje").length - 1, 1, "ese rótulo es solo de Contactados");
  assert.match(html, /Oportunidades reales: 14 de 42 personas/, "lo que sí es una parte sigue igual");
  assert.match(html, /33,3 %/);
});

test("embudo: con menos respuestas que contactados la proporción sigue; sin contactados no se inventa «de 1»", () => {
  const normal = pantalla(cifras({ respondieron: 14, conversaron: 7 }));
  assert.match(normal, /Respondieron: 14 de 28 personas/);
  assert.doesNotMatch(normal, new RegExp(NOTA_ANTES));
  for (const contactados of [0, null]) assert.doesNotMatch(pantalla(cifras({ contactados })), /Respondieron: 42 de|>de 1</);
});

test("gráfico: la leyenda usa las personas del período y aclara la repetición entre días", () => {
  const dia = (d: string, respondieron: number): DiaSerie => ({ dia: d, contactados: 0, respondieron, captados: 0 });
  const serie = [dia("2026-12-21", 20), dia("2026-12-22", 25)];
  const nota = "Quien escribió más de un día figura en cada uno de esos días.";
  assert.deepEqual(leyendaRespondieron(serie, 42), { personas: 42, aclaracion: nota });
  assert.deepEqual(leyendaRespondieron(serie, 45), { personas: 45, aclaracion: null });
  assert.deepEqual(leyendaRespondieron(serie, null), { personas: null, aclaracion: null });
});
