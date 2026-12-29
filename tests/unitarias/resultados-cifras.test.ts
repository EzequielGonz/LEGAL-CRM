import { test } from "node:test";
import assert from "node:assert/strict";
import Module from "node:module";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { pasoDeEtapa, tasa, type CifrasPeriodo } from "../../src/lib/hoy/periodos";
import { leyendaRespondieron, type DiaSerie } from "../../src/lib/resultados-grafico";

// 24/12 · Resultados: ninguna proporción pasa de 100 % ni dice «de N» si N no contiene al número (25/12: tampoco cuando el número es menor). Cifras inventadas.
(globalThis as { React?: unknown }).React = React;
// La pantalla arrastra hojas de estilo que Node no sabe leer: se ignoran antes de cargarla.
(Module as unknown as { _extensions: Record<string, unknown> })._extensions[".css"] = () => {};
const { EmbudoVista } = require("@/components/resultados/embudo-periodo") as typeof import("@/components/resultados/embudo-periodo");

const cifras = (d: Partial<CifrasPeriodo> = {}): CifrasPeriodo => ({ contactados: 28, respondieron: 42, conversaron: 20, oportunidades: 14, captados: 5, derivados: 4, ventas: 1, perdidos: 2, ...d });
const pantalla = (c: CifrasPeriodo) => renderToStaticMarkup(React.createElement(EmbudoVista, { slug: "juridico", c, antes: null, periodo: "semana", ver: "captados" }));

test("tasa: hasta 100 %; si la parte es mayor que el total, no hay tasa", () => {
  assert.equal(tasa(42, 28), null);
  assert.equal(tasa(28, 28), "100,0 %");
  assert.equal(tasa(14, 42), "33,3 %");
});

test("paso de etapa: proporción con su nota, o sin proporción si no hay con qué comparar", () => {
  const nota = "de los que respondieron";
  assert.deepEqual(pasoDeEtapa(14, 28, nota), { paso: "50,0 %", fraccion: 0.5, nota });
  assert.deepEqual(pasoDeEtapa(3, null, nota), { paso: null, fraccion: null, nota: "sin dato para comparar" });
  assert.deepEqual(pasoDeEtapa(42, 28, nota), { paso: null, fraccion: null, nota: "sin dato para comparar" });
  assert.deepEqual(pasoDeEtapa(0, 0, nota), { paso: null, fraccion: null, nota });
});

/** Cuántas veces aparece un texto en la pantalla. */
const veces = (html: string, texto: string) => html.split(texto).length - 1;

test("embudo: las etapas que no son una parte de la anterior van con la cifra sola, aunque el número sea menor", () => {
  // 25 escribieron y 28 fueron contactados, pero no son la misma gente: «25 de 28» y «89,3 %» serían falsos.
  for (const d of [{ respondieron: 25 }, { respondieron: 42 }, { contactados: 0 }, { contactados: null }]) {
    const html = pantalla(cifras(d));
    // Contactados es el total: el lector de pantalla lo lee contra sí mismo.
    assert.doesNotMatch(html.replace("Contactados: 28 de 28 personas", ""), /\d+ de \d|>de \d/, "ningún otro «de N»");
    assert.doesNotMatch(html, /de los contactados|de los captados|de los derivados/);
    // En la tarjeta y en «Ver más etapas».
    assert.equal(veces(html, "puede incluir gente contactada antes o que escribió por su cuenta"), 2);
    // Oportunidades y Captados, en los dos lugares.
    assert.equal(veces(html, "puede incluir gente que respondió antes"), 4);
    assert.equal(veces(html, "puede incluir gente captada antes"), 1);
    assert.equal(veces(html, "puede incluir gente derivada antes"), 1);
    assert.equal(veces(html, "Primer mensaje"), 1, "ese rótulo es solo de Contactados");
  }
});

test("embudo: «Conversaron» sí es una parte de «Respondieron» y es la única con porcentaje y anillo de avance", () => {
  const html = pantalla(cifras({ respondieron: 25, conversaron: 10 }));
  assert.deepEqual(html.match(/\d+,\d %/g), ["40,0 %"]);
  assert.equal(veces(html, "de los que respondieron"), 1);
  assert.equal(veces(html, "anillo-avance"), 1);
});

test("gráfico: la leyenda usa las personas del período y aclara la repetición entre días", () => {
  const dia = (d: string, respondieron: number): DiaSerie => ({ dia: d, contactados: 0, respondieron, captados: 0 });
  const serie = [dia("2026-12-21", 20), dia("2026-12-22", 25)];
  const nota = "Quien escribió más de un día figura en cada uno de esos días.";
  assert.deepEqual(leyendaRespondieron(serie, 42), { personas: 42, aclaracion: nota });
  assert.deepEqual(leyendaRespondieron(serie, 45), { personas: 45, aclaracion: null });
  assert.deepEqual(leyendaRespondieron(serie, null), { personas: null, aclaracion: null });
});
