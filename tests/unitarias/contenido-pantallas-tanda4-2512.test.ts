/**
 * 25/12 · Contenido y Publicaciones: la pantalla dice lo que de verdad pasó con cada publicación. Componentes reales
 * sobre un DOM mínimo, con el panel simulado. No sale a la red. Datos inventados.
 */
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import Module from "node:module";
import * as React from "react";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { disparar, instalarDom } from "./soporte/dom-minimo";

const documento = instalarDom();
(globalThis as { React?: unknown }).React = React;
(Module as unknown as { _extensions: Record<string, unknown> })._extensions[".css"] = () => {};
const { createRoot } = require("react-dom/client") as typeof import("react-dom/client");
const cargar = (ruta: string) => require(`../../src/components/${ruta}`) as Record<string, React.ComponentType<any>>;

type Respuesta = "corte" | { estado?: number; cuerpo?: Record<string, unknown> };
type Pedido = { url: string; metodo: string; cuerpo: any };

async function abrir(t: TestContext, nodo: React.ReactElement, responder: (p: Pedido) => Respuesta) {
  const pedidos: Pedido[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init?: RequestInit) => {
    const p: Pedido = { url, metodo: init?.method ?? "GET", cuerpo: typeof init?.body === "string" ? JSON.parse(init.body) : init?.body ?? null };
    if (p.metodo !== "GET") pedidos.push(p);
    const r = responder(p);
    if (r === "corte") throw new TypeError("Failed to fetch");
    return Response.json(r.cuerpo ?? { ok: true }, { status: r.estado ?? 200 });
  });
  const caja = documento.body.appendChild(documento.createElement("div"));
  const raiz = createRoot(caja);
  const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} } as never;
  await React.act(async () => raiz.render(React.createElement(AppRouterContext.Provider, { value: router }, nodo)));
  t.after(async () => {
    await React.act(async () => raiz.unmount());
    caja.parentNode?.removeChild(caja);
  });
  const boton = (nombre: string) => documento.body.querySelectorAll("button").find((b: { textContent: string }) => b.textContent.trim() === nombre);
  return {
    pedidos,
    texto: () => caja.textContent as string,
    alerta: () => (caja.querySelectorAll('[role="alert"]').map((x: any) => x.textContent).join(" ") ?? "") as string,
    campo: (s: string) => caja.querySelector(s) as any,
    boton,
    clic: (nombre: string) => React.act(async () => void disparar(boton(nombre), "click")),
    escribir: (el: any, texto: string) => React.act(async () => { el.value = texto; disparar(el, "input"); disparar(el, "change"); }),
    enviar: () => React.act(async () => void disparar(caja.querySelector("form"), "submit")),
  };
}

const PIEZA = {
  id: "pieza-1", canal: "facebook", formato: "post", titulo: "Pieza de prueba", texto: "Texto de prueba", estado: "programada", motivo: null,
  programada_para: "2099-01-02T15:00:00Z", publicada_at: null, proveedor_id: "mc-1", url_publicada: null, imagen: null,
};
const calendario = (piezas: unknown[]) => React.createElement(cargar("redes/calendario-publicaciones").CalendarioPublicaciones, { piezas });

// ---------------------------------------------------------------- contenido-2 · cancelar

async function cancelar(t: TestContext, r: Respuesta) {
  const h = await abrir(t, calendario([PIEZA]), () => r);
  await h.clic("Cancelar");
  await h.clic("Cancelar la publicación");
  assert.equal(h.pedidos.length, 1);
  return h;
}

test("cancelar: si Metricool no la borró, la tarjeta sigue y avisa que va a salir", async (t) => {
  const h = await cancelar(t, { cuerpo: { ok: true, metricool: false } });
  assert.match(h.texto(), /Pieza de prueba/);
  assert.match(h.alerta(), /No se borró en Metricool.*Borrala allá/);
  assert.equal(h.boton("Cancelar"), undefined, "ya no se puede cancelar dos veces");
});

test("cancelar: el rechazo se dice y la tarjeta queda como estaba", async (t) => {
  const h = await cancelar(t, { estado: 409, cuerpo: { error: "Revisala en Metricool." } });
  assert.match(h.alerta(), /Revisala en Metricool/);
  assert.match(h.texto(), /En Metricool/);
});

test("cancelar: si se corta, no se da por cancelada ni queda trabada", async (t) => {
  const h = await cancelar(t, "corte");
  assert.match(h.alerta(), /no se sabe si se canceló/);
  assert.ok(h.boton("Cancelar"));
});

test("cancelar: borrada en los dos lados, la tarjeta se va (control)", async (t) => {
  const h = await cancelar(t, { cuerpo: { ok: true, metricool: true } });
  assert.doesNotMatch(h.texto(), /Pieza de prueba/);
});

test("cancelada que sigue en Metricool: al recargar también se ve el aviso", async (t) => {
  const h = await abrir(t, calendario([{ ...PIEZA, estado: "cancelada" }]), () => ({}));
  assert.match(h.alerta(), /va a salir igual/);
});

// ---------------------------------------------------------------- contenido-3 · pausar con publicaciones en Metricool

test("pausar: dice cuántas salen igual y deja sacarlas de Metricool, contando las que no se pudieron", async (t) => {
  const { CalendarioControl } = cargar("contenido/contenido-acciones");
  const h = await abrir(t, React.createElement(CalendarioControl, { perfil: "marketing", pausado: false, enMetricool: 7 }), (p) =>
    p.cuerpo.sacarDeMetricool ? { cuerpo: { ok: true, resultado: { sacadas: 5, siguen: 2, sinAnotar: 0, faltan: 0 }, enMetricool: 2 } } : { cuerpo: { ok: true, enMetricool: 7 } }
  );
  assert.equal(h.alerta(), "", "andando no hay nada que avisar");
  await h.clic("Pausar calendario");
  assert.match(h.alerta(), /7 publicaciones ya están en Metricool y van a salir igual/);
  await h.clic("Sacar de Metricool");
  assert.equal(h.pedidos.length, 1, "un toque solo no saca nada");
  await React.act(async () => void disparar(documento.body.querySelectorAll("button").filter((b: any) => b.textContent.trim() === "Sacar de Metricool").at(-1), "click"));
  assert.equal(h.pedidos[1].cuerpo.sacarDeMetricool, true);
  assert.match(h.texto(), /5 publicaciones fuera de Metricool.*2 no se pudieron borrar y salen igual/);
  assert.match(h.alerta(), /2 publicaciones ya están en Metricool/);
});

test("apagar «Publicar solo»: el aviso no dice que nada sale si quedan en Metricool", async (t) => {
  const { ConexionRedes } = cargar("redes/conexion-redes");
  const inicial = { metricoolConfigurado: true, blogId: "12345", publicarSolo: false, whatsapp: null, enlaces: {}, canales: {} };
  const h = await abrir(t, React.createElement(ConexionRedes, { perfil: "marketing", inicial, enMetricool: 0 }), () => ({ cuerpo: { ...inicial, enMetricool: 4 } }));
  assert.equal(h.alerta(), "");
  await h.clic("Guardar");
  assert.match(h.alerta(), /4 publicaciones ya están en Metricool y van a salir igual/);
});

// ---------------------------------------------------------------- contenido-4 · lo que ya pasó su fecha

test("calendario: la que ya pasó su fecha figura sin confirmar y no se puede cancelar", async (t) => {
  const h = await abrir(t, calendario([{ ...PIEZA, programada_para: "2020-01-02T15:00:00Z" }]), () => ({}));
  assert.match(h.texto(), /Sin confirmar/);
  assert.doesNotMatch(h.texto(), /En Metricool|Publicada/);
  assert.equal(h.boton("Cancelar"), undefined);
});

test("calendario: la que tiene fecha pero no el dato de Metricool pide mirar allá", async (t) => {
  const h = await abrir(t, calendario([{ ...PIEZA, proveedor_id: null }]), () => ({}));
  assert.match(h.texto(), /Sin confirmar.*Fijate allá si está antes de volver a programarla/);
  assert.ok(h.boton("Cancelar"));
});

// ---------------------------------------------------------------- contenido-5 · WhatsApp de la marca

test("marca: el WhatsApp se carga desde Configuración y se manda al guardar, sin perder la web", async (t) => {
  const { BriefMarca } = cargar("contenido/contenido-etapa3");
  const brief = { nombre_publico: "Marca de prueba", colores: {}, contacto: { web: "https://prueba.invalid" }, servicios: [], afirmaciones_autorizadas: [], prohibido: [] };
  const h = await abrir(t, React.createElement(BriefMarca, { perfil: "marketing", soloMarca: true }), (p) => (p.metodo === "GET" ? { cuerpo: { brief, faltantes: [], pilares: [], marca: null } } : { cuerpo: { ok: true, completo: true, faltantes: [] } }));
  await h.escribir(h.campo("#brief-whatsapp"), "11 5555 0000");
  await h.enviar();
  assert.equal(h.pedidos[0].cuerpo.contacto.whatsapp, "11 5555 0000");
  assert.equal(h.pedidos[0].cuerpo.contacto.web, "https://prueba.invalid");
});

// ---------------------------------------------------------------- contenido-6 · mails de la página

test("página de Facebook: se puede escribir la coma y se guardan los dos mails", async (t) => {
  const datos = { nombre: "Página de prueba", enlace: null, about: "", description: "", phone: "", website: "", emails: ["uno@prueba.invalid"], seguidores: null, foto: null };
  const respuesta = { vinculacion: { facebook: true, instagram: false, variables: {} }, facebook: { datos, error: null }, instagram: { datos: null, error: null } };
  const { PerfilesRedes } = cargar("redes/perfiles-redes");
  const h = await abrir(t, React.createElement(PerfilesRedes, { perfil: "marketing", enlaceInstagram: null, bioSugerida: "" }), (p) => ({ cuerpo: p.url.includes("/facebook") ? respuesta : {} }));
  const campoMails = () => (documento.body.querySelectorAll("input") as any[]).find((i) => i.value.includes("@prueba.invalid"));
  for (const escrito of ["uno@prueba.invalid,", "uno@prueba.invalid, dos@prueba.invalid"]) {
    await h.escribir(campoMails(), escrito);
    assert.equal(campoMails().value, escrito, "queda lo que se escribió");
  }
  await h.clic("Guardar en Facebook");
  const enviado = JSON.parse(String((h.pedidos[0].cuerpo as FormData).get("datos")));
  assert.deepEqual(enviado.emails, ["uno@prueba.invalid", "dos@prueba.invalid"]);
});

// ---------------------------------------------------------------- contenido-7 · retomar un borrador

test("borradores: «Retomar» lleva red, tema y texto al creador y guarda sobre el mismo borrador", async (t) => {
  const ventana = (globalThis as any).window;
  ventana.dispatchEvent = (e: any) => ventana.avisar({ type: e.type, detail: e.detail }, false);
  const { CreadorGuiado, RetomarBorrador } = cargar("contenido/creador-guiado");
  const borrador = { id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", canal: "facebook", formato: "post", titulo: "Tema de prueba", texto: "Texto guardado" };
  const vista = { pieza: { titulo: "Tema de prueba", texto: "Texto guardado", svg: "<svg></svg>", pilar: "x" }, faltan: [], consecuencias: { borrador: "", programar: "", publicar: "", bloqueos: [], sePublicaria: false } };
  const h = await abrir(
    t,
    React.createElement("div", null, React.createElement(CreadorGuiado, { perfil: "marketing" }), React.createElement(RetomarBorrador, { borrador }), React.createElement(RetomarBorrador, { borrador: { ...borrador, id: "otro", formato: "carrusel" } })),
    (p) => ({ cuerpo: p.metodo === "GET" ? { pilares: [], faltantes: [] } : p.cuerpo.accion === "vista" ? vista : { ok: true, estado: "borrador", mensaje: "" } })
  );
  await h.clic("Retomar");
  assert.equal(h.campo("#guiado-tema").value, "Tema de prueba");
  assert.equal(h.campo("#guiado-texto").value, "Texto guardado");
  assert.match(h.texto(), /Retomaste un borrador/);
  await h.clic("Ver vista previa");
  await h.clic("Guardar borrador");
  const guardado = h.pedidos.at(-1)!.cuerpo;
  assert.deepEqual([guardado.canal, guardado.textoPropio, guardado.borradorId], ["facebook", "Texto guardado", borrador.id]);
  assert.equal((documento.body.querySelectorAll("button") as any[]).filter((b) => b.textContent.trim() === "Retomar").length, 1, "lo que el creador no puede armar igual no se ofrece");
});
