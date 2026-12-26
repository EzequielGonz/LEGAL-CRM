/**
 * Etapa 4 (plano 05, lote 5F) · aserciones mudadas sin cambiar qué comprueban desde:
 * `resumen-lista-verdad-2512.test.ts`.
 * Datos inventados.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module from "node:module";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as reglas from "../../src/lib/resumen/lista-reglas";
import { MENSAJE_SIN_CONEXION } from "../../src/lib/errores-ui";

// El JSX se compila en modo clásico dentro de las pruebas, y Node no sabe leer hojas de estilo.
(globalThis as { React?: unknown }).React = React;
(Module as unknown as { _extensions: Record<string, unknown> })._extensions[".css"] = () => {};
const { SinNadaALaVista, pedirAlPanel } = require("../../src/components/resumen/lista-en-lugar") as typeof import("../../src/components/resumen/lista-en-lugar");

const leer = (p: string) => readFileSync(p, "utf8");
const lista = () => leer("src/components/resumen/lista-en-lugar.tsx");
const ahora = new Date("2026-12-25T15:00:00Z");
const vacio = (clave: reglas.ClaveLista, total: number | null) => renderToStaticMarkup(React.createElement(SinNadaALaVista, { clave, total, alCargar: () => {} }));

test("«no queda nadie» solo con el total comprobado en cero", () => {
  const html = vacio("esperan", 0);
  assert.match(html, /No queda nadie en esta lista\./);
  assert.match(html, /rs-vacio--ok/);
  assert.doesNotMatch(html, /<button|role="alert"/);
  assert.match(vacio("propuestas", 0), /No queda nada en esta lista\./, "una propuesta o una alerta no es «nadie»");
});

test("si no se pudo leer el total, lo dice y ofrece reintentar", () => {
  const html = vacio("sinDerivar", null);
  assert.match(html, /No se pudo comprobar si queda alguien en esta lista\./);
  assert.match(html, /role="alert"/);
  assert.match(html, /<button[^>]*>Reintentar<\/button>/);
  assert.doesNotMatch(html, /No queda|rs-vacio--ok/);
  assert.match(vacio("alertas", null), /No se pudo comprobar si queda algo en esta lista\./);
});

test("resueltos los que se veían de una lista más larga, dice cuántos quedan y cómo verlos", () => {
  const html = vacio("esperan", 12);
  assert.match(html, /Quedan 12 en esta lista\./);
  assert.match(html, /<button[^>]*>Ver lo que sigue<\/button>/);
  assert.match(html, /pantalla completa/);
  assert.doesNotMatch(html, /No queda|rs-vacio--ok/);
  assert.match(vacio("esperan", 1), /Queda 1 en esta lista\./);
});

test("la lista usa ese aviso y ya no da por resuelto lo que no comprobó", () => {
  assert.match(lista(), /estado\.items\.length === 0 \? <SinNadaALaVista clave=\{clave\} total=\{estado\.total\}/);
  assert.doesNotMatch(lista(), /Todo resuelto acá/);
});

test("derivar: dice que solo se anota, con la misma frase de la ficha, y el aviso final no habla de un envío hecho · resumen", () => {
  const nota = reglas.CAMPOS_ACCION.derivar.nota!;
  assert.match(nota, /No le avisa a nadie: solo deja anotado/);
  assert.equal(reglas.avisoDerivado("Ana P."), "Derivación anotada: Ana P. No se envió ningún mensaje.");
  assert.equal(reglas.avisoDerivado("Ana"), "Derivación anotada: Ana. No se envió ningún mensaje.");
  assert.match(lista(), /aria-describedby=\{campo\.nota \? /, "la nota se lee junto con el campo");
  // «Derivar a Ana» se leía como pasarle el caso a Ana.
  assert.doesNotMatch(lista(), /Derivar<span className="sr-only"> a /);
});

test("si ya estaba derivado o descartado, no dice que quedó anotado · resumen", () => {
  assert.equal(reglas.avisoDerivado("Ana P.", true), "Ya estaba derivado: Ana P. No se cambió nada.");
  assert.equal(reglas.avisoDescartado("Ana", true), "Ya estaba descartado: Ana. No se cambió nada.");
  for (const aviso of ["avisoDerivado", "avisoDescartado"]) assert.match(lista(), new RegExp(`alQuitar\\(it\\.id, ${aviso}\\(it\\.nombre, r\\.sin_cambios\\)\\)`));
});

test("sin conexión lo dice en castellano; lo que contesta el servidor se muestra como viene", async (t) => {
  const responde = (r: () => Promise<Response>) => t.mock.method(globalThis, "fetch", r);
  for (const texto of ["Failed to fetch", "The Internet connection appears to be offline."]) {
    responde(async () => { throw new TypeError(texto); });
    await assert.rejects(pedirAlPanel("/x", {}, "No se pudo."), { message: MENSAJE_SIN_CONEXION });
  }
  responde(async () => Response.json({ error: "Motivo del servidor" }, { status: 409 }));
  await assert.rejects(pedirAlPanel("/x", {}, "No se pudo."), { message: "Motivo del servidor" });
  responde(async () => new Response("<html>", { status: 500 }));
  await assert.rejects(pedirAlPanel("/x", {}, "No se pudo."), { message: "No se pudo." });
  responde(async () => Response.json({ ok: true, sin_cambios: true }));
  assert.deepEqual(await pedirAlPanel("/x", {}, "No se pudo."), { ok: true, sin_cambios: true });
  assert.equal(lista().match(/\bfetch\(/g)?.length, 1, "la lista y las acciones piden por el mismo lugar");
});

test("teclado: cuando el control usado desaparece, el foco queda en la lista; al abrir no se mueve", () => {
  const f = lista();
  assert.match(f, /<div ref=\{caja\} tabIndex=\{-1\} className="rs-lista/);
  assert.match(f, /document\.activeElement === document\.body\) caja\.current\?\.focus\(/, "si la persona ya se movió a otro lado, no se le saca el foco");
  assert.match(f, /className="rs-btn" onClick=\{recargar\}>\s*Reintentar/);
  assert.match(f, /<SinNadaALaVista [^>]*alCargar=\{recargar\}/);
  assert.match(f, /useEffect\(\(\) => \{\s*void cargar\(\);/, "la primera carga no pide el foco");
});

test("los campos sirven para los cuatro rubros y respetan los topes del servidor · resumen", () => {
  const { derivar, descartar } = reglas.CAMPOS_ACCION;
  for (const c of [derivar, descartar]) assert.doesNotMatch(`${c.etiqueta} ${c.ejemplo}`, /abogad|Dra?\.|m[eé]dic|auto|caso|cl[ií]nic/i);
  assert.match(lista(), /maxLength=\{campo\.tope\}/);
  assert.match(lista(), /placeholder=\{campo\.ejemplo\}/);
  assert.doesNotMatch(lista(), /Dra\. Pérez|ya tiene abogado/);
});
