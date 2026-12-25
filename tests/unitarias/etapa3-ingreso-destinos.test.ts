import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module from "node:module";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DESTINO_EMPRESA, FUNDIDO_DESTINOS_MS, TOPE_VUELO_MS, destinosDeIngreso } from "@/lib/inicio/politica";
import { VUELO_PIN_MS } from "@/components/inicio/recorrido";

// El JSX se compila en modo clásico dentro de las pruebas y busca `React` en el ámbito global.
(globalThis as { React?: unknown }).React = React;
(Module as unknown as { _extensions: Record<string, unknown> })._extensions[".css"] = () => {};

const leer = (ruta: string) => readFileSync(ruta, "utf8");
const enlaces = (html: string) => [...html.matchAll(/<a [^>]*href="([^"]*)"/g)].map((m) => m[1]);

test("ingreso: sin enlace previo, «Panel» abre el inicio y «Empresa autónoma» su espacio", () => {
  for (const next of [undefined, null, "", "/", "/inicio", "/inicio?x=1", "/empresa", "/empresa?x=1"]) {
    const { panel, empresa } = destinosDeIngreso(next);
    assert.equal(panel.href, "/inicio", String(next));
    assert.equal(panel.detalle, "Tu trabajo diario, chats y campañas.");
    assert.equal(empresa.href, "/empresa");
  }
});

test("ingreso: «Panel» retoma el enlace interno y dice a dónde vuelve", () => {
  const casos: [string, string][] = [
    ["/ficha/abc?perfil=juridico", "Volver a la ficha"],
    ["/prospectos/abc", "Volver a la ficha"],
    ["/panel/marketing/lead/abc", "Volver a la ficha"],
    ["/conversacion/abc", "Volver a la conversación"],
    ["/inbox/abc", "Volver a la conversación"],
    ["/panel/agencia_0km/chats/abc", "Volver a la conversación"],
    ["/hoy?perfil=marketing", "Seguir donde estabas"],
    ["/prospectos", "Seguir donde estabas"],
    ["/oficina", "Seguir donde estabas"],
  ];
  for (const [ruta, detalle] of casos) {
    const { panel, empresa } = destinosDeIngreso(ruta);
    assert.equal(panel.href, ruta);
    assert.equal(panel.detalle, detalle, ruta);
    assert.equal(empresa.href, DESTINO_EMPRESA);
  }
});

test("ingreso: un destino externo, la API o el propio ingreso nunca se ofrecen", () => {
  const malos = [
    "https://otro.example", "//otro.example", "/\\otro.example", "\\\\otro.example", "/.//otro.example", "/a/..//otro.example",
    "/\t/otro.example", "/\n/otro.example", "javascript:alert(1)", "otro.example", "/api/campaigns", "/x/../api/campaigns",
    "/login", "/login?next=/hoy", ["/hoy"], { href: "/hoy" }, 7,
  ];
  for (const malo of malos) assert.equal(destinosDeIngreso(malo).panel.href, "/inicio", JSON.stringify(malo));
});

test("ingreso: el monitor muestra exactamente dos destinos con nombre y descripción", async () => {
  const { DestinosIngreso } = await import("@/components/acceso/destinos-ingreso");
  const html = renderToStaticMarkup(React.createElement(DestinosIngreso, { destino: "/ficha/abc" }));
  assert.deepEqual(enlaces(html), ["/ficha/abc", "/empresa"]);
  assert.match(html, /aria-labelledby="destino-panel" aria-describedby="destino-panel-detalle"/);
  assert.match(html, /id="destino-panel"[^>]*>Panel</);
  assert.match(html, /Volver a la ficha/);
  assert.match(html, /id="destino-empresa"[^>]*>Empresa autónoma</);
  assert.match(html, /En preparación/);
});

test("ingreso: el recorrido activo de /login pide el PIN y termina en los dos destinos, sin salir solo", async () => {
  assert.match(leer("src/app/login/page.tsx"), /<IngresoPin /);
  const ingreso = leer("src/components/acceso/ingreso-pin.tsx");
  assert.match(ingreso, /<DestinosIngreso destino=\{destino\} \/>/);
  assert.doesNotMatch(ingreso + leer("src/components/acceso/destinos-ingreso.tsx"), /location\.(assign|replace|href)|router\.push/);

  const { IngresoPin } = await import("@/components/acceso/ingreso-pin");
  const conPin = renderToStaticMarkup(React.createElement(IngresoPin, { configured: true, next: "/ficha/abc" }));
  assert.equal(conPin.match(/<input /g)?.length, 1);
  assert.deepEqual(enlaces(conPin), []);
  // Con la sesión abierta no se pide de nuevo.
  const abierta = renderToStaticMarkup(React.createElement(IngresoPin, { configured: true, next: "/ficha/abc", yaIngreso: true }));
  assert.doesNotMatch(abierta, /<input /);
  assert.deepEqual(enlaces(abierta), ["/ficha/abc", "/empresa"]);
});

test("ingreso: el vuelo entra en su tope y las transiciones en su rango", () => {
  assert.ok(VUELO_PIN_MS <= TOPE_VUELO_MS && TOPE_VUELO_MS <= 450);
  assert.ok(FUNDIDO_DESTINOS_MS >= 180 && FUNDIDO_DESTINOS_MS <= 260);
  const css = leer("src/components/acceso/destinos-ingreso.module.css");
  assert.match(css, new RegExp(`animation: aparecer ${FUNDIDO_DESTINOS_MS}ms`));
  for (const hoja of [css, leer("src/components/acceso/ingreso-pin.module.css")]) {
    for (const [, regla] of hoja.matchAll(/transition: ([^;]+);/g)) {
      assert.match(regla, /^(none|transform 1[0-6]0ms ease-out, opacity 1[0-6]0ms ease-out)$/);
    }
    assert.match(hoja, /prefers-reduced-motion: reduce/);
  }
});

test("empresa: es privada, de solo lectura, dice «En preparación» y ofrece las dos salidas", async () => {
  const pagina = leer("src/app/empresa/page.tsx");
  assert.match(pagina, /const sesion = await requirePageSession\(\);\s*if \(!sesion\.ok\) return sesion\.fallback;/);
  assert.doesNotMatch(leer("src/middleware.ts").split("const RETRY_PAGE")[0], /\/\^\\\/empresa/);
  const vista = leer("src/components/empresa/en-preparacion.tsx");
  assert.doesNotMatch(pagina + vista, /redirect\(|fetch\(|supabase|"use client"|"use server"|onClick|<form|<button/);

  const { EmpresaEnPreparacion } = await import("@/components/empresa/en-preparacion");
  const html = renderToStaticMarkup(React.createElement(EmpresaEnPreparacion));
  assert.match(html, /En preparación/);
  for (const titulo of ["Qué va a ser", "Qué existe hoy", "Qué falta"]) assert.ok(html.includes(titulo), titulo);
  assert.deepEqual(enlaces(html).sort(), ["/inicio", "/oficina"]);
});
