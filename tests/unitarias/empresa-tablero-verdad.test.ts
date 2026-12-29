import { test } from "node:test";
import assert from "node:assert/strict";
import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { CONFIRMAR_TURNO, EmpresaTablero, correrConPermiso, textoInterruptor } from "@/components/oficina/empresa-tablero";
import { HORARIO } from "@/lib/oficina/empresa/presupuesto";
import { ARNES } from "@/lib/oficina/empresa/arnes";
import { GENERAL_SCHEDULE } from "@/lib/plantillas/catalogo";
import { estadoEmpresaSinBase } from "@/lib/oficina/empresa/tipos";

// El corredor de pruebas compila JSX con React global.
(globalThis as { React?: unknown }).React = React;

/**
 * EMP-7 y OF-BOTON (24/12): el interruptor de la Empresa solo prende o apaga el trabajo de los agentes.
 * El motor automático manda campañas y recontactos igual, y «Correr un turno ahora» también los dispara.
 */

const base = estadoEmpresaSinBase(new Date("2026-12-24T15:00:00Z"));
const pantalla = (encendida: boolean) =>
  renderToStaticMarkup(createElement(EmpresaTablero, { inicial: { ...base, migracionAplicada: true, encendida } })).replace(/\s+/g, " ");

for (const encendida of [true, false]) {
  test(`empresa ${encendida ? "encendida" : "apagada"}: la pantalla dice que los envíos siguen y qué los frena`, () => {
    const html = pantalla(encendida);
    assert.match(html, /Apagar la Empresa no frena los envíos/);
    assert.match(html, /campañas y recontactos/);
    assert.match(html, new RegExp(`de lunes a sábado, desde las ${ARNES.horaDesde}\\b`));
    assert.match(html, /Lo que frena los envíos es pausar «Envíos automáticos» en la <a[^>]*href="\/configuracion#pausa"[^>]*>pausa general</);
  });
}

test("apagada: no dice que todo depende del botón", () => {
  const html = pantalla(false);
  assert.match(html, /los agentes solo trabajan con el botón/);
  assert.doesNotMatch(html, /Apagada, solo corre con el botón/);
});

test("al prender o apagar, el aviso dice la verdad y usa el horario real", () => {
  assert.ok(textoInterruptor(true, HORARIO.texto).includes("las 24 horas, cada 30 minutos"));
  assert.match(textoInterruptor(false, HORARIO.texto), /no frena las campañas ni los recontactos automáticos/);
  assert.doesNotMatch(readFileSync("src/components/oficina/empresa-tablero.tsx", "utf8"), /8 a 22/);
});

test("correr un turno: cancelar no llama a nada; confirmar llama una sola vez", async () => {
  let llamadas = 0;
  const correr = async () => void llamadas++;
  const preguntas: unknown[] = [];
  await correrConPermiso(correr, async (o) => (preguntas.push(o), false));
  assert.equal(llamadas, 0);
  await correrConPermiso(correr, async (o) => (preguntas.push(o), true));
  assert.equal(llamadas, 1);
  assert.deepEqual(preguntas, [CONFIRMAR_TURNO, CONFIRMAR_TURNO]);
});

test("correr un turno: la confirmación avisa que puede escribirle a gente real y el botón pasa por ella", () => {
  assert.match(CONFIRMAR_TURNO.texto ?? "", /campañas y recontactos a personas reales/);
  assert.equal(CONFIRMAR_TURNO.peligro, true, "el primer Enter tiene que cancelar");
  const codigo = readFileSync("src/components/oficina/empresa-tablero.tsx", "utf8");
  assert.match(codigo, /onClick=\{\(\) => void correrConPermiso\(correrTurno\)\}/);
  assert.equal(codigo.match(/correrTurno\b/g)?.length, 2, "correrTurno solo se usa detrás de la confirmación");
});

test("correr un turno: separa cuándo se lanza de cuándo salen los mensajes", () => {
  const texto = CONFIRMAR_TURNO.texto ?? "";
  assert.match(texto, new RegExp(`se lanzan de lunes a sábado, de ${ARNES.horaDesde} a ${ARNES.horaHasta}\\.`));
  assert.match(texto, new RegExp(`los mensajes salen de a poco, de ${GENERAL_SCHEDULE.startHour} a ${GENERAL_SCHEDULE.endHour}, y pueden seguir otro día`));
});

test("la pausa se nombra por el interruptor que frena los envíos, no por la pausa general entera", () => {
  assert.match(CONFIRMAR_TURNO.texto ?? "", /Con «Envíos automáticos» en pausa no sale ninguno/);
  assert.match(readFileSync("src/components/configuracion/pause-control.tsx", "utf8"), /"Envíos automáticos \(/, "el interruptor se sigue llamando así en Ajustes");
});
