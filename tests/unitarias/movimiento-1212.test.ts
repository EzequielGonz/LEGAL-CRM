/**
 * 12/12 · Movimiento del panel (DESIGN.md §4 y §5). Fija la gramática para que no vuelva atrás:
 * tiempos de 120 a 240 ms, una sola familia de tokens, solo transform y opacity, y «reducir movimiento».
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  MV,
  SELECTOR_EXCLUIDOS,
  SELECTOR_FILAS,
  SELECTOR_TARJETAS,
  SCRIPT_VISIBILIDAD,
  TOPE_FILAS,
  TOPE_TARJETAS,
  demoraMs,
  lugarEnCascada,
} from "../../src/lib/movimiento";

const leer = (p: string) => readFileSync(p, "utf8");
const sinComentarios = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");
const css = leer("src/app/movimiento.css");

test("los tokens de la hoja son los mismos que usa el código (MV)", () => {
  const ms = (nombre: string) => Number(new RegExp(`--mv-${nombre}: (\\d+)ms;`).exec(css)?.[1]);
  assert.equal(ms("instantaneo"), MV.instantaneo);
  assert.equal(ms("rapido"), MV.rapido);
  assert.equal(ms("base"), MV.base);
  assert.equal(ms("lento"), MV.lento);
  assert.equal(ms("escena"), MV.escena);
  assert.equal(ms("paso"), MV.paso);
  assert.equal(ms("paso-fila"), MV.pasoFila);
});

test("la interfaz se mueve entre 120 y 240 ms; solo la escena de datos llega a 480 ms", () => {
  for (const k of ["instantaneo", "rapido", "base", "lento"] as const) {
    assert.ok(MV[k] >= 120 && MV[k] <= 240, `${k} = ${MV[k]}`);
  }
  assert.equal(MV.escena, 480);
});

test("la cascada tiene tope y una pantalla entera termina antes de los 400 ms", () => {
  assert.equal(lugarEnCascada(0, "tarjeta"), 0);
  assert.equal(lugarEnCascada(99, "tarjeta"), TOPE_TARJETAS);
  assert.equal(lugarEnCascada(99, "fila"), TOPE_FILAS);
  assert.equal(lugarEnCascada(-3, "fila"), 0);
  assert.equal(lugarEnCascada(Number.NaN, "tarjeta"), 0);
  assert.ok(demoraMs(99, "tarjeta") + MV.lento < 400);
  assert.ok(demoraMs(99, "fila") + MV.base < 400);
});

test("movimiento.css: solo transform y opacity en los fotogramas, y sin desenfoque ni sombras animadas", () => {
  const limpio = sinComentarios(css);
  const fotogramas = [...limpio.matchAll(/@keyframes [\w-]+ \{[^\n]*\}/g)].map((m) => m[0]);
  assert.ok(fotogramas.length >= 4);
  for (const f of fotogramas) {
    assert.doesNotMatch(f, /\b(width|height|top|left|right|bottom|margin|padding|filter|box-shadow|background-position)\s*:/, f);
  }
});

test("movimiento.css: con «reducir movimiento» las piezas quedan visibles y quietas, y la pestaña oculta pausa todo", () => {
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\s*:root \{[^}]*--mv-media: 0px/);
  assert.match(css, /\[data-aparece\] \{ opacity: 1 !important; animation: none !important; \}/);
  assert.match(css, /html\[data-oculto\] \*/);
  assert.match(SCRIPT_VISIBILIDAD, /visibilitychange/);
  // Lo que oculta (opacity: 0) solo existe con movimiento permitido: sin JS o sin movimiento todo se ve.
  const bloque = css.slice(css.indexOf("@media (prefers-reduced-motion: no-preference)"));
  assert.match(bloque, /\[data-aparece\]:not\(\[data-visto\]\) \{ opacity: 0; \}/);
  assert.doesNotMatch(css.slice(0, css.indexOf("@media (prefers-reduced-motion: no-preference)")), /\[data-aparece\]:not\(\[data-visto\]\)/);
});

test("el componente se monta una sola vez, en el layout, y la hoja va última", () => {
  const layout = leer("src/app/layout.tsx");
  assert.match(layout, /<Movimiento \/>/);
  const imports = [...layout.matchAll(/^import "\.\/([\w-]+)\.css";/gm)].map((m) => m[1]);
  assert.equal(imports.at(-1), "movimiento");
  const comp = leer("src/components/ui/movimiento.tsx");
  assert.match(comp, /new IntersectionObserver/);
  assert.doesNotMatch(comp, /addEventListener\("scroll"/);
  assert.match(comp, /prefers-reduced-motion: reduce/);
});

test("los selectores no pisan las piezas que ya traen su propia entrada ni los diálogos", () => {
  for (const propia of ["vv-celda", "vv-vidrio", "mas-tarjeta", "ct-fila", "perfil-pc"]) {
    assert.ok(!SELECTOR_TARJETAS.includes(propia), propia);
  }
  assert.ok(SELECTOR_FILAS.includes(".cc-fila"));
  assert.ok(SELECTOR_FILAS.includes("tr:not(.ct-fila)"));
  for (const x of ["dialog", "[role='dialog']", "#menu-perfil", ".pin-tarjeta"]) assert.ok(SELECTOR_EXCLUIDOS.includes(x), x);
});

test("retirado: sin círculos ni nubes que flotan, sin partículas con animación propia y sin desenfoque en los títulos", () => {
  const hojas = [
    "src/app/vivo.css",
    "src/app/premium-fondo.css",
    "src/app/cerebro/centro.css",
    "src/components/jarvis/jarvis-vivo.css",
  ].map((p) => sinComentarios(leer(p))).join("\n");
  assert.doesNotMatch(hojas, /animation:\s*(?:vv-flota-|vv-nube-|pm-flotar-|czTitila|czFlota|czNubes|jv-flota-)/);
  for (const [archivo, clave] of [
    ["src/app/vivo.css", "@keyframes vv-palabra"],
    ["src/app/oficina/oficina.css", "@keyframes of3-palabra"],
  ] as const) {
    const linea = leer(archivo).split("\n").find((l) => l.includes(clave)) ?? "";
    assert.ok(linea, clave);
    assert.doesNotMatch(linea, /blur|filter/, clave);
  }
  assert.doesNotMatch(sinComentarios(leer("src/app/cerebro/centro.css")), /\.cz-cartel__w[^{]*\{[^}]*filter: blur/);
});
