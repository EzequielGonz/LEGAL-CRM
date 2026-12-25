/**
 * Etapa 4 (plano 04, lote 4B) · aserciones mudadas sin cambiar qué comprueban desde:
 * `cifras-revision-0612.test.ts`, `rendimiento-1112-noche.test.ts`, `hilo-ventana-atencion-2512.test.ts`, `chats-y-ficha-2412.test.ts`.
 * Datos inventados.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module from "node:module";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { TRATAMIENTO_ATENCION } from "../../src/lib/captacion/reglas";

// El JSX se compila en modo clásico dentro de las pruebas, y Node no sabe leer hojas de estilo.
(globalThis as { React?: unknown }).React = React;
(Module as unknown as { _extensions: Record<string, unknown> })._extensions[".css"] = () => {};
const { BuscarEnTodas, MotivoDeEspera } = require("../../src/components/inbox/conversation-list") as typeof import("../../src/components/inbox/conversation-list");

const leer = (p: string) => readFileSync(p, "utf8");
const pintar = (e: React.ReactElement) => {
  const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} } as never;
  return renderToStaticMarkup(React.createElement(AppRouterContext.Provider, { value: router }, e));
};

test("esperan: sin chat se cuenta, y Chats avisa cuántos no tiene (no los puede mostrar) · lista", () => {
  const lista = leer("src/components/inbox/conversation-list.tsx");
  assert.match(lista, /no tienen chat/);
  assert.match(lista, /enlaceEsperan\(/);
});

test("sondeos: lista de Chats, barra del Cerebro y Oficina pausan ocultos y no redibujan si no cambió · lista", () => {
  const lista = leer("src/components/inbox/conversation-list.tsx");
  assert.match(lista, /useSondeo\(load, RITMO_LISTA/);
  assert.match(lista, /if \(cambio\) setItems/);
});

test("BAND-3: la fila dice por qué espera, en una línea que se corta y con el texto completo al pasar el mouse", () => {
  const fila = (estado: string | null, motivo: string | null) => pintar(React.createElement(MotivoDeEspera, { estado, motivo }));
  const precio = TRATAMIENTO_ATENCION.precio_fuera_alcance.label;
  const html = fila("requiere_humano", precio);
  assert.ok(html.includes(`>${precio}<`));
  assert.ok(html.includes(`title="Motivo: ${precio}"`));
  assert.match(html, /class="[^"]*\bblock\b[^"]*\btruncate\b/);
  assert.equal(fila("requiere_humano", null), "");
  assert.equal(fila("ia", precio), "", "un motivo viejo no se muestra si ya no espera a una persona");
  assert.equal(fila("requiere_humano", TRATAMIENTO_ATENCION.pide_persona.label), "", "la marca «Pide persona» ya lo dice");
});

test("BAND-5: con una búsqueda puesta se ofrece «Buscar en todas»; sin búsqueda o ya en «Todas», no", () => {
  let toques = 0;
  const oferta = (busqueda: string | null, atencion: string) => BuscarEnTodas({ busqueda, atencion, onBuscar: () => toques++ });
  assert.match(pintar(oferta("Ana", "esperan")!), /Buscar en todas/);
  assert.match(pintar(oferta("Ana", "tomados")!), /Buscar en todas/);
  assert.equal(oferta("Ana", "todas"), null);
  assert.equal(oferta(null, "esperan"), null);
  assert.equal(oferta("  ", "esperan"), null);
  const lista = leer("src/components/inbox/conversation-list.tsx");
  // Cambia solo la vista: `setFilter` conserva la búsqueda y arma la dirección con la lista del mismo perfil.
  assert.match(lista, /<BuscarEnTodas busqueda=\{searchParams\.get\("q"\)\} atencion=\{atencion\} onBuscar=\{\(\) => setFilter\("atencion", "todas"\)\} \/>/);
  assert.match(leer("src/lib/inbox/vista-inicial.ts"), /ATENCION_INICIAL\b[^=]*= "esperan"/);
});

test("hilo: desde 1280 px los botones de la ficha no se ven, aunque la regla general de botones los muestre", () => {
  // La general (panel-base.css) pesa html[data-modo] + tres clases: la del chat tiene que llevar al menos una más.
  assert.match(readFileSync("src/app/chats-campanas.css", "utf8"), /@media \(min-width: 1280px\) \{\s*html\[data-modo\] \.marco-panel \.cc-marco-chat \.pm-boton\.cc-ver-ficha \{ display: none; \}/);
});
