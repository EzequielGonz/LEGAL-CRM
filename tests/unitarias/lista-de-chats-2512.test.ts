/**
 * 25/12 · Lista de Chats, manejada como una persona: la lista real montada sobre un DOM mínimo, con un servidor
 * simulado que contesta tarde, desordenado o sin el total. No sale a la red. Datos inventados.
 */
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import Module from "node:module";
import * as React from "react";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PathParamsContext, SearchParamsContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { textoParaTelefono } from "@/lib/busqueda";
import { admitidoPorMeta } from "@/lib/adjuntos/salientes";
import { pieDeLista } from "@/lib/inbox/total";
import { instalarDom } from "./soporte/dom-minimo";

const documento = instalarDom();
(globalThis as { React?: unknown }).React = React;
(globalThis as { self?: unknown }).self = globalThis;
(Module as unknown as { _extensions: Record<string, unknown> })._extensions[".css"] = () => {};
const { createRoot } = require("react-dom/client") as typeof import("react-dom/client");
const { ConversationList } = require("../../src/components/inbox/conversation-list") as typeof import("../../src/components/inbox/conversation-list");

const chats = (prefijo: string, n: number) => Array.from({ length: n }, (_, i) => ({ id: `${prefijo}${i}`, area: "civil", status: "x", last_message_at: null, ai_enabled: true, contact_name: `Persona ${prefijo}${i}`, phone: null, channel_type: "whatsapp", last_message_preview: null, last_from_contact: false, attention_state: null, attention_reason: null, detained: null }));

async function abrir(t: TestContext) {
  const pendientes: { url: URL; contestar: (cuerpo: Record<string, unknown> | null) => Promise<void> }[] = [];
  t.mock.method(globalThis, "fetch", (url: string) => {
    const u = new URL(url, "https://panel.invalid");
    if (u.searchParams.has("opciones")) return Promise.resolve(Response.json({ bases: [] }));
    return new Promise((listo) => pendientes.push({ url: u, contestar: (cuerpo) => React.act(async () => listo(cuerpo ? Response.json({ pageSize: 40, ...cuerpo }) : Response.json({}, { status: 500 }))) }));
  });
  const caja = documento.body.appendChild(documento.createElement("div"));
  const raiz = createRoot(caja);
  const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} } as never;
  const ir = (qs: string) =>
    React.act(async () => {
      const lista = React.createElement(ConversationList, { perfil: "juridico" });
      const conParametros = React.createElement(PathParamsContext.Provider, { value: {} }, React.createElement(SearchParamsContext.Provider, { value: new URLSearchParams(qs) as never }, lista));
      raiz.render(React.createElement(AppRouterContext.Provider, { value: router }, conParametros));
    });
  t.after(async () => {
    await React.act(async () => raiz.unmount());
    caja.parentNode.removeChild(caja);
  });
  return { ir, pendientes, texto: () => caja.textContent as string, siguiente: () => !caja.querySelector('button[aria-label="Página siguiente"]').hasAttribute("disabled") };
}

test("una respuesta de los filtros anteriores que llega tarde no pisa la lista ni el total", async (t) => {
  const h = await abrir(t);
  await h.ir("atencion=todas");
  await h.ir("atencion=tomados");
  assert.equal(h.pendientes.length, 2);
  await h.pendientes[1].contestar({ items: chats("nueva", 1), total: 1 });
  await h.pendientes[0].contestar({ items: chats("vieja", 3), total: 300 });
  assert.match(h.texto(), /Persona nueva0/);
  assert.doesNotMatch(h.texto(), /Persona vieja/);
  assert.match(h.texto(), /1 conversación/);
});

test("al cambiar de filtro o de página se ve que está cargando, no los chats de antes", async (t) => {
  const h = await abrir(t);
  await h.ir("atencion=todas");
  await h.pendientes[0].contestar({ items: chats("a", 40), total: 90 });
  assert.match(h.texto(), /90 conversaciones/);
  await h.ir("atencion=tomados");
  assert.doesNotMatch(h.texto(), /Persona a0|90 conversaciones/);
  assert.match(h.texto(), /Cargando conversaciones/);
  await h.pendientes[1].contestar(null);
  assert.match(h.texto(), /No se pudo cargar la lista/);
  assert.doesNotMatch(h.texto(), /90 conversaciones/);
});

test("sin el total, la página llena deja pasar a la siguiente y no dice «0 conversaciones»", async (t) => {
  const h = await abrir(t);
  await h.ir("atencion=todas");
  await h.pendientes[0].contestar({ items: chats("a", 40), total: null });
  assert.match(h.texto(), /40 o más conversaciones/);
  assert.equal(h.siguiente(), true);
  await h.ir("atencion=todas&pagina=2");
  await h.pendientes[1].contestar({ items: chats("b", 3), total: 43 });
  assert.match(h.texto(), /43 conversaciones/);
  assert.match(h.texto(), /2\/2/);
  assert.equal(h.siguiente(), false);
});

test("pie de la lista: con total, sin total y en una página vacía", () => {
  const base = { pagina: 1, tamano: 40, filas: 40, cargando: false };
  assert.deepEqual(pieDeLista({ ...base, total: 90 }), { texto: "90 conversaciones", paginas: "1/3", haySiguiente: true });
  assert.deepEqual(pieDeLista({ ...base, total: 0, filas: 0 }), { texto: "0 conversaciones", paginas: "1/1", haySiguiente: false });
  assert.deepEqual(pieDeLista({ ...base, total: null, pagina: 2 }), { texto: "80 o más conversaciones", paginas: "2", haySiguiente: true });
  assert.deepEqual(pieDeLista({ ...base, total: null, pagina: 3, filas: 0 }), { texto: "Sin el total por ahora", paginas: "3", haySiguiente: false });
});

test("buscar un teléfono como se escribe: con «+», espacios o guiones", () => {
  assert.equal(textoParaTelefono("+54 9 11 2345-6789"), "5491123456789");
  assert.equal(textoParaTelefono("2345-6789"), "23456789");
  assert.equal(textoParaTelefono("EXP-ZZ-4821"), "EXP-ZZ-4821", "con letras no es un teléfono");
  assert.equal(textoParaTelefono("María"), "María");
});

test("la línea oficial no acepta WEBP ni MOV", () => {
  for (const si of ["foto.jpg", "foto.PNG", "video.mp4", "webp.pdf"]) assert.equal(admitidoPorMeta(si), true, si);
  for (const no of ["foto.webp", "VIDEO.MOV", "a.b.mov "]) assert.equal(admitidoPorMeta(no), false, no);
});
