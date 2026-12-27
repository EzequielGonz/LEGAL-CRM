/**
 * Etapa 4 (plano 05, lote 5B) · aserciones mudadas sin cambiar qué comprueban desde:
 * `reapertura-plantilla.test.ts`, `chats-y-ficha-2412.test.ts`.
 * Datos inventados.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module from "node:module";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { resultadoGuardado } from "../../src/lib/captacion/lista-reglas";

// El JSX se compila en modo clásico dentro de las pruebas, y Node no sabe leer hojas de estilo.
(globalThis as { React?: unknown }).React = React;
(Module as unknown as { _extensions: Record<string, unknown> })._extensions[".css"] = () => {};
const { ResultadoPosteriorForm } = require("../../src/components/ficha/resultado-posterior-form") as typeof import("../../src/components/ficha/resultado-posterior-form");

const leer = (p: string) => readFileSync(p, "utf8");
const pintar = (e: React.ReactElement) => {
  const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} } as never;
  return renderToStaticMarkup(React.createElement(AppRouterContext.Provider, { value: router }, e));
};

test("pantallas: el botón está en el chat y en la ficha, y la ficha muestra el Excel · ficha", () => {
  const acciones = readFileSync("src/components/ficha/ficha-actions.tsx", "utf8");
  assert.match(acciones, /chat\.ventanaCerrada && chat\.conversationId \? <ReabrirConPlantilla/);
  const ficha = readFileSync("src/components/ficha/ficha-section.tsx", "utf8");
  assert.match(ficha, /ventanaCerrada,/);
  assert.match(ficha, /Datos del Excel \(\{excel\.total\}\)/);
  assert.match(ficha, /filasDeBaseDelRubro\(supabase, contactId, \(data as any\)\.area\)/);
});

test("IDEN-3: la ficha dice Civil o Penal, y solo en Jurídico · ficha", () => {
  const pagina = leer("src/app/ficha/[id]/page.tsx");
  assert.match(pagina, /\.select\("[^"]*\barea\b[^"]*\bqualification_data\b/);
  assert.match(pagina, /<AreaDelCaso perfil=\{rubro\?\.slug\}/);
});

test("RES-HIST: el historial muestra a quién se derivó, la fuente y el motivo, sin repetir · ficha", () => {
  assert.match(leer("src/components/ficha/ficha-section.tsx"), /\.select\("id, at, actor, dimension, from_value, to_value, reason, detail"\)/);
});

test("RES-FORM: abre con lo guardado y no borra la nota después de guardar", () => {
  const guardado = resultadoGuardado({
    post_derivation_state: "no_avanzo",
    post_derivation_source: "prospecto",
    post_derivation_reason: "presupuesto",
    post_derivation_note: "Quiere pensarlo",
    post_derivation_contact_expected_at: null,
  });
  const html = pintar(React.createElement(ResultadoPosteriorForm, { opportunityId: "op-prueba", guardado }));
  assert.match(html, /<option value="no_avanzo" selected="">/);
  assert.match(html, /<option value="prospecto" selected="">/);
  assert.match(html, /<option value="presupuesto" selected="">/);
  assert.match(html, /<textarea[^>]*>Quiere pensarlo<\/textarea>/);
  assert.doesNotMatch(leer("src/components/ficha/resultado-posterior-form.tsx"), /setNota\(""\)/);
});

test("RES-FORM: el contacto previsto va y vuelve en hora argentina sin correrse · ficha", () => {
  assert.match(leer("src/components/ficha/resultado-posterior-form.tsx"), /instanteDesdeCampo\(previsto\)/);
});
