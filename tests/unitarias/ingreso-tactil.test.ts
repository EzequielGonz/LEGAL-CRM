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

async function formulario(cargando: boolean) {
  const { FormularioLitRoom } = await import("@/components/acceso/formulario-lit-room");
  const ingreso: IngresoPin = {
    pin: "", actualizarPin() {}, error: null, fallos: 0, cargando, destino: null, async enviar() {},
  };
  return renderToStaticMarkup(React.createElement(FormularioLitRoom, { ingreso, campo: null }));
}

test("ingreso táctil: el botón se llama igual mientras espera y el aviso va aparte", async () => {
  for (const cargando of [false, true]) {
    const html = await formulario(cargando);
    const boton = html.match(/<button type="submit"[^>]*>([^<]*)<\/button>/);
    assert.equal(boton?.[1], "Ingresar");
    assert.equal(boton?.[0].includes("disabled"), cargando);
    assert.equal(html.match(/<p role="status"[^>]*>([^<]*)<\/p>/)?.[1], cargando ? "Ingresando…" : "");
  }
});

test("ingreso táctil: la fila completa es solo vertical y acostado entra en 230 px de alto", () => {
  const css = readFileSync("src/components/acceso/ingreso-pin.module.css", "utf8");
  const bloque = (consulta: string) => css.split(`@media ${consulta} {`)[1]?.split("\n}")[0] ?? "";
  const tactil = bloque("(any-pointer: coarse)");
  const vertical = bloque("(any-pointer: coarse) and (orientation: portrait) and (min-height: 500px)");
  const horizontal = bloque("(any-pointer: coarse) and (orientation: landscape)");

  assert.match(vertical, /\.ingresar \{\s*grid-column: 1 \/ -1;/);
  assert.doesNotMatch(tactil + horizontal, /grid-column:/);
  // La columna de «Ingresar» nunca mide menos que su texto.
  assert.match(horizontal, /grid-template-columns: repeat\(2, minmax\(44px, 1fr\)\) minmax\(max-content, 1fr\);/);
  assert.match(horizontal, /min-width: min-content;/);

  const px = (regla: RegExp) => Number(tactil.match(regla)?.[1]);
  const alto = 4 * px(/min-height: (\d+)px/) + 3 * px(/gap: (\d+)px/) + 2 * px(/padding: (\d+)px/) + px(/bottom: max\((\d+)px/);
  assert.ok(alto <= 230, `El teclado pide ${alto} px de alto`);
});
