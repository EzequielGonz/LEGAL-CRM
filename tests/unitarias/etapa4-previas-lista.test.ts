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
import { leerDireccion } from "../../src/lib/chats/direccion";
import { reducir, type DatosLista, type Estado } from "../../src/components/chats/estado";
import { filaDeChat } from "../../src/components/chats/filas";

// El JSX se compila en modo clásico dentro de las pruebas, y Node no sabe leer hojas de estilo.
(globalThis as { React?: unknown }).React = React;
(Module as unknown as { _extensions: Record<string, unknown> })._extensions[".css"] = () => {};
const { BuscarEnTodas } = require("../../src/components/chats/filtros-todas") as typeof import("../../src/components/chats/filtros-todas");
const { AvisoSinChat } = require("../../src/components/chats/lista-grupo") as typeof import("../../src/components/chats/lista-grupo");
const { Fila } = require("../../src/components/chats/fila") as typeof import("../../src/components/chats/fila");

const leer = (p: string) => readFileSync(p, "utf8");
const pintar = (e: React.ReactElement) => {
  const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} } as never;
  return renderToStaticMarkup(React.createElement(AppRouterContext.Provider, { value: router }, e));
};

test("esperan: sin chat se cuenta, y Chats avisa cuántos no tiene (no los puede mostrar) · lista", () => {
  const aviso = (cuantos: number) => pintar(React.createElement(AvisoSinChat, { cuantos, href: "/inbox?grupo=todas&atencion=esperan" }));
  assert.match(aviso(3), /3 personas esperan respuesta y no tienen chat\./);
  assert.match(aviso(1), /1 persona espera respuesta y no tiene chat\./);
  assert.match(aviso(3), /href="\/inbox\?grupo=todas&amp;atencion=esperan"/, "lleva a la lista completa, que sí los muestra");
  assert.equal(aviso(0), "");
});

test("sondeos: lista de Chats, barra del Cerebro y Oficina pausan ocultos y no redibujan si no cambió · lista", () => {
  assert.match(leer("src/components/chats/use-lista.ts"), /useSondeo\(consultar, RITMO_LISTA/);
  const datos = (): DatosLista => ({ grupo: "todas", filas: [], total: 3, pagina: 1, paginas: 1, haySiguiente: false, sinLeer: [], sinChat: 0 });
  const antes: Estado<DatosLista> = { clave: "A", alias: null, numero: 2, carga: "lista", falla: null, pidiendo: false, datos: datos() };
  assert.equal(reducir(antes, { tipo: "llego", clave: "A", numero: 2, datos: datos() }).datos, antes.datos, "los mismos datos: las filas no se vuelven a dibujar");
  assert.notEqual(reducir(antes, { tipo: "llego", clave: "A", numero: 2, datos: { ...datos(), total: 4 } }).datos, antes.datos);
});

test("BAND-3: la fila dice por qué espera, en una línea que se corta y con el texto completo al pasar el mouse", () => {
  const fila = (attention_state: string | null, attention_reason: string | null) =>
    pintar(
      React.createElement(Fila, {
        fila: filaDeChat({ id: "v1", area: "civil", status: "nuevo", last_message_at: null, ai_enabled: true, contact_name: "Ana Inventada", phone: null, channel_type: "whatsapp", last_message_preview: "Hola", last_from_contact: false, attention_state, attention_reason, detained: null }),
        grupo: "todas", perfil: "juridico", direccion: leerDireccion(new URLSearchParams("grupo=todas")), origen: null, ahoraMs: 0, abierta: false, alResolver() {},
      })
    );
  const precio = TRATAMIENTO_ATENCION.precio_fuera_alcance.label;
  const html = fila("requiere_humano", precio);
  assert.ok(html.includes(`>${precio}<`));
  assert.ok(html.includes(`title="Motivo: ${precio}"`));
  assert.match(html, /title="Motivo: [^"]*" class="[^"]*\bblock\b[^"]*\btruncate\b/);
  assert.ok(fila("requiere_humano", null).includes(`title="Motivo: ${TRATAMIENTO_ATENCION.pide_persona.label}"`), "sin motivo guardado, al menos que pide una persona");
  assert.ok(!fila("ia", precio).includes(precio), "un motivo viejo no se muestra si ya no espera a una persona");
  const pide = fila("requiere_humano", TRATAMIENTO_ATENCION.pide_persona.label);
  assert.equal(pide.split(`>${TRATAMIENTO_ATENCION.pide_persona.label}<`).length, 2, "se dice una sola vez");
});

test("BAND-5: con una búsqueda puesta se ofrece «Buscar en todas»; sin búsqueda o ya en «Todas», no", () => {
  let toques = 0;
  const oferta = (busqueda: string | null, grupo: "captados" | "prioritarios" | "todas" | null) => BuscarEnTodas({ busqueda, grupo, alBuscar: () => toques++ });
  assert.match(pintar(oferta("Ana", "prioritarios")!), /Buscar en todas/);
  assert.match(pintar(oferta("Ana", "captados")!), /Buscar en todas/);
  assert.equal(oferta("Ana", "todas"), null);
  assert.equal(oferta(null, "prioritarios"), null);
  assert.equal(oferta("  ", "prioritarios"), null);
  // Cambia solo el grupo: la búsqueda queda.
  assert.match(leer("src/components/inbox/conversation-list.tsx"), /<BuscarEnTodas busqueda=\{direccion\.q\} grupo=\{abierto\} alBuscar=\{\(\) => cambiar\(\{ grupo: "todas" \}\)\} \/>/);
  assert.equal(leerDireccion(new URLSearchParams("q=Ana")).grupo, "todas", "una búsqueda sin grupo ya mira todos los chats");
  assert.equal(leerDireccion(new URLSearchParams("")).grupo, "auto", "con qué abre lo elige el servidor");
});

test("hilo: desde 1280 px los botones de la ficha no se ven, aunque la regla general de botones los muestre", () => {
  // La general (panel-base.css) pesa html[data-modo] + tres clases: la del chat tiene que llevar al menos una más.
  assert.match(readFileSync("src/app/chats-campanas.css", "utf8"), /@media \(min-width: 1280px\) \{\s*html\[data-modo\] \.marco-panel \.cc-marco-chat \.pm-boton\.cc-ver-ficha \{ display: none; \}/);
});
