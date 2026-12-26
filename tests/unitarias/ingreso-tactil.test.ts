import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module from "node:module";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { IngresoPin } from "@/components/acceso/usar-ingreso-pin";

// El JSX se compila en modo clásico dentro de las pruebas y busca `React` en el ámbito global.
(globalThis as { React?: unknown }).React = React;
(Module as unknown as { _extensions: Record<string, unknown> })._extensions[".css"] = () => {};

async function formulario(cargando: boolean, enEscena: boolean) {
  const { PinLoginForm } = await import("@/components/acceso/pin-login-form");
  const ingreso: IngresoPin = {
    pin: "", actualizarPin() {}, error: null, fallos: 0, cargando, destino: null, async enviar() {},
  };
  return renderToStaticMarkup(React.createElement(PinLoginForm, { configured: true, ingreso, campo: null, enEscena }));
}

test("ingreso táctil: el botón se llama igual mientras espera y el aviso va aparte, con escena y sin ella", async () => {
  for (const enEscena of [true, false]) {
    for (const cargando of [false, true]) {
      const html = await formulario(cargando, enEscena);
      const boton = html.match(/<button type="submit"[^>]*>([^<]*)(?:<span class="pin-spinner" aria-hidden="true"><\/span>)?<\/button>/);
      assert.equal(boton?.[1], "Ingresar");
      assert.equal(boton?.[0].includes("data-ocupado"), cargando);
      if (enEscena) assert.equal(boton?.[0].includes("disabled"), cargando);
      assert.equal(html.match(/<p role="status"[^>]*>([^<]*)<\/p>/)?.[1], cargando ? "Ingresando…" : "");
    }
  }
});

// 25/12 (plan de Codex, p. 13): «Ingresar» tiene su fila en todas las pantallas táctiles y las teclas miden 48 px.
// Antes, acostado, compartía fila para no pasar de 230 px de alto; ahora la separación chica lo hace entrar y, con
// menos alto que PANTALLA_BAJA, se usa el formulario ligero, que se desplaza.
test("ingreso táctil: «Ingresar» en fila propia, teclas de 48 px y todo entra en 280 px de alto", async () => {
  const { PANTALLA_BAJA } = await import("@/lib/inicio/politica");
  const css = readFileSync("src/components/acceso/ingreso-pin.module.css", "utf8");
  const tactil = css.split("@media (any-pointer: coarse) {")[1]?.split("\n}")[0] ?? "";
  const horizontal = css.split("@media (any-pointer: coarse) and (orientation: landscape) {")[1]?.split("\n}")[0] ?? "";
  assert.match(tactil, /\.ingresar \{ grid-column: 1 \/ -1; \}/);
  assert.doesNotMatch(horizontal, /grid-column|grid-template-columns/);
  assert.match(tactil, /grid-template-columns: repeat\(3, minmax\(48px, 1fr\)\);/);

  const px = (texto: string, regla: RegExp) => Number(texto.match(regla)?.[1]);
  const tecla = px(css, /\.acciones button \{\s*min-height: (\d+)px/);
  assert.equal(tecla, 48);
  const alto = 5 * tecla + 4 * px(tactil, /gap: (\d+)px/) + 2 * px(tactil, /padding: (\d+)px/) + px(tactil, /bottom: max\((\d+)px/);
  const minimo = px(PANTALLA_BAJA, /max-height: (\d+)px/) + 1;
  assert.ok(alto <= minimo, `El teclado pide ${alto} px y la escena se ofrece desde ${minimo} px`);
});
