/**
 * Verdad en «Última base» de las tarjetas de Perfiles (24/12, VEL-8): una lectura que falla nunca se ve como 0
 * ni como «Todavía no hay bases cargadas». Datos inventados, sin personas reales.
 */
import "next/dist/server/node-environment-baseline";
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import Module from "node:module";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { resumenCifras, type ResumenCifras } from "@/lib/cartera-servidor";
import { fetchFalso, type ReglaFetch } from "./soporte/base-falsa";

(globalThis as { React?: unknown }).React = React;
(Module as unknown as { _extensions: Record<string, unknown> })._extensions[".css"] = () => {};
const { SelectorPerfilesPC } = require("@/components/perfiles/selector-pc") as typeof import("@/components/perfiles/selector-pc");

const VENCIDA = { code: "57014" };
const CAMPANA = { id: "camp1", name: "Campaña de prueba", status: "en_curso", started_at: "2026-12-20T12:00:00Z", created_at: "2026-12-20T12:00:00Z" };
const BASE = { id: "base1", name: "Base de prueba", file_name: null, created_at: "2026-12-10T12:00:00Z", created_rows: 5, total_rows: 5 };
const METRICAS = { prospectos: 40, enviados: 10, personas_responden: 0, cierres: 0 };

async function leer(t: TestContext, reglas: ReglaFetch[]): Promise<ResumenCifras> {
  t.mock.method(console, "error", () => {});
  fetchFalso(t, [...reglas, { tabla: "rpc/personas_que_escribieron", filas: 0 }]);
  return resumenCifras("r1", ["marketing"]);
}

function html(c: ResumenCifras | null): string {
  const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} } as never;
  const p = { id: "r1", slug: "marketing", name: "Marketing", emoji: null, description: null, agendados: 0, cerrados: 0, accion: { humano: 0, sin_derivar: 0, revision: 0 }, casos: [], recibidos24h: 0, campana: null, programadas: 0, alDia: true };
  return renderToStaticMarkup(React.createElement(AppRouterContext.Provider, { value: router }, React.createElement(SelectorPerfilesPC, { perfiles: [p], marcas: {}, cifras: { r1: c } })));
}

test("última base: campaña con las cifras leídas, un 0 es 0", async (t) => {
  const c = await leer(t, [{ tabla: "campaigns", filas: [CAMPANA] }, { tabla: "rpc/campaign_metrics", filas: METRICAS }]);
  assert.deepEqual([c.ultimaBase?.cargados, c.ultimaBase?.contactados, c.ultimaBase?.respondieron, c.ultimaBase?.captados], [40, 10, 0, 0]);
  assert.match(html(c), /40 destinatarios · 10 con envío · 0 respondieron · 0 cierres/);
  assert.match(html(c), /width:25%/);
});

test("última base: si vence campaign_metrics, las cifras son null y la tarjeta muestra «—»", async (t) => {
  const c = await leer(t, [{ tabla: "campaigns", filas: [CAMPANA] }, { tabla: "rpc/campaign_metrics", falla: VENCIDA }]);
  assert.equal(c.ultimaBase?.nombre, "Campaña de prueba");
  assert.deepEqual([c.ultimaBase?.cargados, c.ultimaBase?.contactados, c.ultimaBase?.respondieron, c.ultimaBase?.captados], [null, null, null, null]);
  assert.match(html(c), /— destinatarios · — con envío · — respondieron · — cierres/);
  assert.doesNotMatch(html(c), /width:0%/, "sin dato no hay barra vacía");
});

test("última base: si fallan los conteos de la base, null y queda lo cargado al importarla", async (t) => {
  const c = await leer(t, [{ tabla: "imported_bases", filas: [BASE] }, { tabla: "opportunities", falla: VENCIDA }]);
  assert.deepEqual([c.ultimaBase?.cargados, c.ultimaBase?.contactados, c.ultimaBase?.respondieron, c.ultimaBase?.captados], [5, null, null, null]);
  assert.match(html(c), /5 cargados · — contactados · — respondieron · — captados/);
});

test("última base: sin bases ni campañas de verdad, lo dice", async (t) => {
  const c = await leer(t, []);
  assert.equal(c.ultimaBase, null);
  assert.equal(c.ultimaBaseSinLeer, false);
  assert.match(html(c), /Todavía no hay bases cargadas/);
});

const SIN_LEER: { que: string; reglas: ReglaFetch[] }[] = [
  { que: "fallan las dos lecturas", reglas: [{ tabla: "imported_bases", falla: VENCIDA }, { tabla: "campaigns", falla: VENCIDA }] },
  { que: "fallan las campañas (podría haber una enviando)", reglas: [{ tabla: "imported_bases", filas: [BASE] }, { tabla: "campaigns", falla: VENCIDA }] },
  { que: "falla la base y la última campaña terminó", reglas: [{ tabla: "imported_bases", falla: VENCIDA }, { tabla: "campaigns", filas: [{ ...CAMPANA, status: "finalizada" }] }] },
];
for (const s of SIN_LEER) {
  test(`última base: si ${s.que}, avisa que no se pudo leer`, async (t) => {
    const c = await leer(t, s.reglas);
    assert.equal(c.ultimaBase, null);
    assert.equal(c.ultimaBaseSinLeer, true);
    assert.match(html(c), /No se pudo leer la última base/);
    assert.doesNotMatch(html(c), /Todavía no hay bases cargadas/);
  });
}

test("última base: con una campaña enviando, que falle la base no la oculta", async (t) => {
  const c = await leer(t, [{ tabla: "imported_bases", falla: VENCIDA }, { tabla: "campaigns", filas: [CAMPANA] }, { tabla: "rpc/campaign_metrics", filas: METRICAS }]);
  assert.equal(c.ultimaBase?.contactados, 10);
  assert.equal(c.ultimaBaseSinLeer, false);
});

test("última base: si no llegó ninguna cifra del perfil, tampoco dice que no hay bases", () => {
  assert.match(html(null), /No se pudo leer la última base/);
  assert.doesNotMatch(html(null), /Todavía no hay bases cargadas/);
});
