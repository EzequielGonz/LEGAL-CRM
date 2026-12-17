import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parse } from "postcss";
import { esAtajoBuscar, indiceActivo, moverIndice } from "@/lib/paleta-busqueda";
import { esTeclaSaltar, modoEntrada } from "@/lib/entrada";

test("A33 · el atajo abre la búsqueda y las flechas siguen la opción elegida cuando llegan más resultados", () => {
  const tecla = { key: "k", ctrlKey: false, metaKey: false, shiftKey: false, altKey: false };
  assert.ok(esAtajoBuscar({ ...tecla, ctrlKey: true }));
  assert.ok(esAtajoBuscar({ ...tecla, metaKey: true, key: "K" }));
  assert.equal(esAtajoBuscar({ ...tecla, ctrlKey: true, altKey: true }), false);
  const locales = [{ id: "pantalla" }, { id: "accion" }];
  const elegida = locales[moverIndice(indiceActivo(locales, null), locales.length, "ArrowDown")];
  const lista = [{ id: "chat" }, ...locales];
  const actual = indiceActivo(lista, elegida.id);
  assert.equal(actual, 2);
  assert.equal(moverIndice(actual, lista.length, "ArrowDown"), 0);
  assert.equal(moverIndice(0, lista.length, "ArrowUp"), 2);
  assert.equal(moverIndice(1, lista.length, "Home"), 0);
  assert.equal(moverIndice(1, lista.length, "End"), 2);
  assert.equal(moverIndice(actual, 0, "ArrowDown"), -1);
  assert.equal(indiceActivo([], elegida.id), -1);
});

// Leemos las reglas reales. El foco efectivo y la cascada de cada pantalla requieren un navegador.
const estilos = parse(readFileSync("src/app/globals.css", "utf8"));

test("A33 · los controles de teclado tienen un contorno visible y separado al recibir foco", () => {
  const controles = ["a", "button", '[role="button"]', "summary", "input", "select", "textarea", '[tabindex]:not([tabindex="-1"])'];
  const conFoco = new Set<string>();
  estilos.walkRules(/:focus-visible/, (regla) => {
    const valores = new Map<string, string>();
    regla.walkDecls((d) => { valores.set(d.prop, d.value); });
    const contorno = valores.get("outline") ?? "";
    assert.match(contorno, /^\d+px solid (?:rgb|var)\(/);
    assert.ok(parseFloat(contorno) >= 2);
    assert.match(valores.get("outline-offset") ?? "", /^[1-9]\d*px$/);
    for (const selector of regla.selectors) conFoco.add(selector);
  });
  for (const control of controles) assert.ok(conFoco.has(`${control}:focus-visible`), control);
});

test("A33 · con movimiento reducido se evita el giro y se puede saltar la entrada con el teclado", () => {
  assert.equal(modoEntrada({ yaVista: false, reducido: false }), "completa");
  assert.equal(modoEntrada({ yaVista: false, reducido: true }), "fundido");
  assert.equal(modoEntrada({ yaVista: true, reducido: true }), "nada");
  assert.ok(esTeclaSaltar("Escape"));
  assert.ok(esTeclaSaltar("Enter"));
  assert.equal(esTeclaSaltar("Shift"), false);
});

test("A33 · la preferencia de movimiento reducido también frena animaciones, transiciones y desplazamiento suave", () => {
  const valores = new Map<string, string>();
  estilos.walkAtRules("media", (media) => {
    if (!/^\(prefers-reduced-motion:\s*reduce\)$/.test(media.params)) return;
    media.walkRules((regla) => {
      if (!regla.selectors.includes("*")) return;
      regla.walkDecls((d) => { if (d.important) valores.set(d.prop, d.value); });
    });
  });
  for (const propiedad of ["animation-duration", "transition-duration"]) {
    const valor = valores.get(propiedad) ?? "";
    assert.match(valor, /^\d+(?:\.\d+)?ms$/);
    assert.ok(parseFloat(valor) <= 1, propiedad);
  }
  assert.equal(valores.get("animation-iteration-count"), "1");
  assert.equal(valores.get("scroll-behavior"), "auto");
});
