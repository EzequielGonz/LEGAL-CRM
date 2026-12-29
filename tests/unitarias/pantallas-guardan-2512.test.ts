/**
 * 25/12 · Lo que dice la pantalla es lo que pasó: formularios reales montados sobre un DOM mínimo, con un servidor
 * simulado que rechaza, se corta o avisa. No sale a la red. Datos inventados.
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

async function abrir(t: TestContext, Componente: React.ComponentType<any>, props: Record<string, unknown>, responder: (url: string, cuerpo: any) => Respuesta) {
  const pedidos: { url: string; cuerpo: any }[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init?: RequestInit) => {
    const cuerpo = init?.body ? JSON.parse(String(init.body)) : null;
    if (init?.method && init.method !== "GET") pedidos.push({ url, cuerpo });
    const r = responder(url, cuerpo);
    if (r === "corte") throw new TypeError("Failed to fetch");
    return Response.json(r.cuerpo ?? { ok: true }, { status: r.estado ?? 200 });
  });
  const caja = documento.body.appendChild(documento.createElement("div"));
  const raiz = createRoot(caja);
  let refrescos = 0;
  const router = { push() {}, replace() {}, refresh: () => void refrescos++, back() {}, forward() {}, prefetch() {} } as never;
  await React.act(async () => raiz.render(React.createElement(AppRouterContext.Provider, { value: router }, React.createElement(Componente, props))));
  const cerrar = async () => {
    if (!caja.parentNode) return;
    await React.act(async () => raiz.unmount());
    caja.parentNode.removeChild(caja);
  };
  t.after(cerrar);
  const boton = (nombre: string) => documento.body.querySelectorAll("button").find((b: { textContent: string }) => b.textContent.trim() === nombre);
  return {
    cerrar,
    pedidos,
    refrescos: () => refrescos,
    texto: () => caja.textContent as string,
    alerta: () => (caja.querySelector('[role="alert"]')?.textContent ?? "") as string,
    todos: (s: string) => caja.querySelectorAll(s) as any[],
    boton,
    clic: (nombre: string) => React.act(async () => void disparar(boton(nombre), "click")),
    enviar: () => React.act(async () => void disparar(caja.querySelector("form"), "submit")),
    escribir: (el: any, texto: string) => React.act(async () => { el.value = texto; disparar(el, "input"); disparar(el, "change"); }),
  };
}

const contacto = { id: "persona", full_name: "Persona de prueba", phone: "5491100000000", email: null, dni_cuil: null, notes: null, status: "nuevo", assigned_studio_id: null };

test("ficha: «Guardado» solo si se guardó; el rechazo se dice y el teléfono queda como se guardó", async (t) => {
  let respuesta: Respuesta = { estado: 409, cuerpo: { error: "Ese teléfono ya es de otro contacto. No se guardó nada." } };
  const h = await abrir(t, cargar("prospectos/contact-edit-form").ContactEditForm, { contact: contacto, studios: [], hideStatus: true }, () => respuesta);
  await h.clic("Guardar cambios");
  assert.doesNotMatch(h.texto(), /Guardado/);
  assert.match(h.alerta(), /ya es de otro contacto/);
  respuesta = "corte";
  await h.clic("Guardar cambios");
  assert.match(h.alerta(), /conexión/);
  assert.ok(h.boton("Guardar cambios"), "el botón no queda trabado");
  respuesta = { cuerpo: { ok: true, contact: { phone: "5491123456789" } } };
  await h.clic("Guardar cambios");
  assert.match(h.texto(), /Guardado/);
  assert.equal(h.alerta(), "");
  assert.equal(h.todos("input")[1].value, "5491123456789");
});

test("estudio: si no se guardó, el formulario queda abierto con lo escrito y el motivo", async (t) => {
  let respuesta: Respuesta = { estado: 401, cuerpo: { error: "Tu sesión venció." } };
  const h = await abrir(t, cargar("configuracion/studio-form").StudioForm, {}, () => respuesta);
  await h.clic("+ Agregar estudio");
  await h.escribir(h.todos("input")[0], "Estudio de prueba");
  await h.enviar();
  assert.match(h.alerta(), /sesión venció/);
  assert.equal(h.todos("input")[0].value, "Estudio de prueba");
  // Ante un corte no se sabe si se guardó: repetirlo puede duplicar el estudio.
  for (const r of ["corte", { estado: 504 }] as Respuesta[]) {
    respuesta = r;
    await h.enviar();
    assert.match(h.alerta(), /No se pudo confirmar si se guardó\. Fijate en la lista antes de repetirlo/);
    assert.doesNotMatch(h.alerta(), /Probá de nuevo/);
  }
  respuesta = {};
  await h.enviar();
  assert.ok(h.boton("+ Agregar estudio"), "recién ahora se cierra");
  assert.equal(h.refrescos(), 1);
});

test("cita de la ficha: no deja una fecha pasada, avisa si se pisa y deja agendar igual", async (t) => {
  const h = await abrir(t, cargar("prospectos/schedule-appointment-form").ScheduleAppointmentForm, { contactId: "persona" }, (_u, c) => (c.permitir_superposicion ? {} : { estado: 409, cuerpo: { error: "Ya hay otra cita en ese horario.", code: "superposicion" } }));
  await h.escribir(h.todos("input")[0], "2020-01-02T10:00");
  await h.enviar();
  assert.match(h.alerta(), /ya pasó/);
  assert.equal(h.pedidos.length, 0);
  await h.escribir(h.todos("input")[0], "2099-01-02T10:00");
  await h.enviar();
  assert.match(h.alerta(), /otra cita en ese horario/);
  assert.equal(h.pedidos[0].cuerpo.starts_at, "2099-01-02T13:00:00.000Z", "hora de Argentina");
  await h.clic("Agendar igual");
  assert.equal(h.pedidos[1].cuerpo.permitir_superposicion, true);
  assert.equal(h.refrescos(), 1);
});

test("cancelar una cita: pide confirmación y, si se rechaza, lo dice", async (t) => {
  const h = await abrir(t, cargar("prospectos/cancel-appointment-button").CancelAppointmentButton, { appointmentId: "cita", cuando: "02/01 10:00" }, () => ({ estado: 409, cuerpo: { error: "La cita ya pasó como realizada o ausente." } }));
  await h.clic("Cancelar");
  assert.equal(h.pedidos.length, 0, "un toque solo no cancela");
  await h.clic("Cancelar la cita");
  assert.equal(h.pedidos.length, 1);
  assert.match(h.alerta(), /ya pasó como realizada/);
  assert.equal(h.refrescos(), 1, "la lista muestra cómo quedó la cita");
});

test("configuración del bot: si se corta, no queda trabado ni dice «Guardado»", async (t) => {
  const agent = { id: "a", area: "marketing", display_name: "Bot de prueba", system_prompt: "x", qualification_criteria: [], required_fields: [], active: true };
  let respuesta: Respuesta = {};
  const h = await abrir(t, cargar("agentes/agent-editor").AgentEditor, { agent }, () => respuesta);
  await h.clic("Guardar cambios");
  assert.match(h.texto(), /Guardado/);
  respuesta = "corte";
  await h.clic("Guardar cambios");
  assert.doesNotMatch(h.texto(), /Guardado/);
  assert.match(h.texto(), /conexión/);
  assert.ok(h.boton("Guardar cambios"));
});

test("captación por Maps: la campaña queda en borrador y la pantalla lo dice", async (t) => {
  const base = { base_id: "b", total: 3, creados: 2, duplicados: 1, invalidos: 0 };
  let extra: Record<string, unknown> = { campaign_id: "c" };
  const h = await abrir(t, cargar("marketing/scraping-form").ScrapingForm, {}, () => ({ cuerpo: { ...base, ...extra } }));
  await h.clic("+ Buscar negocios en Google Maps");
  await h.enviar();
  assert.match(h.texto(), /La campaña quedó en borrador: la lanzás desde Campañas/);
  assert.doesNotMatch(h.texto(), /Se lanzó/);
  await h.clic("Cerrar");
  extra = { campaign_id: null };
  await h.clic("+ Buscar negocios en Google Maps");
  await h.enviar();
  assert.doesNotMatch(h.texto(), /borrador:/);
});

test("captación por Maps: ante un corte no invita a repetir sin mirar la lista", async (t) => {
  let respuesta: Respuesta = "corte";
  const h = await abrir(t, cargar("marketing/scraping-form").ScrapingForm, {}, () => respuesta);
  await h.clic("+ Buscar negocios en Google Maps");
  for (const r of ["corte", { estado: 504 }] as Respuesta[]) {
    respuesta = r;
    await h.enviar();
    assert.match(h.alerta(), /No se pudo confirmar la búsqueda\. Fijate en la lista antes de repetirla/);
    assert.doesNotMatch(h.alerta(), /Probá de nuevo/);
  }
});

test("agentes: «Principal (base común)» solo se ofrece donde se puede usar", async (t) => {
  let agentes: Record<string, unknown>[] = [{ clave: "principal", nombre: "Principal", rol: "principal", rubro_id: null, version: 1, publicacion: "preparado", objetivo: "", ultima_evaluacion: null }];
  const abrirAgentes = () => abrir(t, cargar("agentes/agentes-etapa3").AgentesEtapa3, { perfil: "juridico", rubroId: "r", areas: ["civil", "penal"], volver: "/agentes" }, (url) => ({ cuerpo: { agentes, asignaciones: [], casos: [], umbrales: null } }));
  const opciones = (h: Awaited<ReturnType<typeof abrirAgentes>>) => h.todos("select")[0].options.map((o: { textContent: string }) => o.textContent);
  const vacio = await abrirAgentes();
  await vacio.clic("Probar conversación");
  assert.deepEqual(opciones(vacio), ["Todavía no hay agentes"]);
  assert.ok(vacio.boton("Probar").hasAttribute("disabled"));
  assert.match(vacio.texto(), /Creá primero un agente/);
  await vacio.clic("Pedir mejora");
  assert.deepEqual(opciones(vacio), ["Principal (base común)"], "pedir una mejora sí admite el principal");

  agentes = [...agentes, { clave: "uno", nombre: "Uno", rol: "derivado", rubro_id: "r", version: 2, publicacion: "preparado", objetivo: "", ultima_evaluacion: null }];
  await vacio.cerrar();
  const h = await abrirAgentes();
  for (const seccion of ["Probar conversación", "Ver resultados", "Asignar versión"]) {
    await h.clic(seccion);
    assert.deepEqual(opciones(h), ["Uno (v2)"], seccion);
  }
});

test("agentes: abrir «Probar» antes de que llegue la lista no deja el botón trabado", async (t) => {
  const ventana = globalThis.window as unknown as { location: { hash: string } };
  ventana.location.hash = "#agentes-probar";
  t.after(() => void (ventana.location.hash = ""));
  const agentes = [{ clave: "uno", nombre: "Uno", rol: "derivado", rubro_id: "r", version: 2, publicacion: "preparado", objetivo: "", ultima_evaluacion: null }];
  const h = await abrir(t, cargar("agentes/agentes-etapa3").AgentesEtapa3, { perfil: "juridico", rubroId: "r", areas: ["civil"], volver: "/agentes" }, () => ({ cuerpo: { agentes, asignaciones: [], casos: [], umbrales: null } }));
  assert.equal(h.boton("Probar").hasAttribute("disabled"), false);
  assert.doesNotMatch(h.texto(), /Creá primero un agente/);
});

test("cita desde la agenda: «Agendar igual» vale para la persona que se controló, no para otra", async (t) => {
  const personas = [{ id: "a", nombre: "Persona A", telefono: null }, { id: "b", nombre: "Persona B", telefono: null }];
  const h = await abrir(t, cargar("agenda/formulario-cita").FormularioCita, { slug: "juridico", onListo() {}, onCancelar() {} }, (url) => (url.includes("buscar") ? { cuerpo: { personas } } : { estado: 409, cuerpo: { error: "Ya hay otra cita en ese horario.", code: "superposicion" } }));
  const elegir = async (nombre: string) => {
    await h.escribir(h.todos("input")[0], nombre);
    await React.act(async () => void (await new Promise((r) => setTimeout(r, 320))));
    const b = h.todos("button").find((x) => x.textContent.startsWith(nombre));
    await React.act(async () => void disparar(b, "click"));
  };
  await elegir("Persona A");
  await h.escribir(h.todos("input")[0], "2099-01-02T10:00");
  await h.enviar();
  assert.ok(h.boton("Agendar igual"));
  await h.clic("Cambiar");
  await elegir("Persona B");
  assert.equal(h.boton("Agendar igual"), undefined);
});

test("agentes: cargando, error y biblioteca vacía se dicen distinto", async (t) => {
  for (const [caso, responder, opcion] of [
    ["cargando", null, "Cargando agentes…"],
    ["rechazo", () => ({ estado: 500, cuerpo: {} }), "No se pudo leer la lista"],
    ["corte", () => "corte" as const, "No se pudo leer la lista"],
  ] as const) {
    await t.test(caso, async (t2) => {
      const Componente = cargar("agentes/agentes-etapa3").AgentesEtapa3;
      const h = await abrir(t2, Componente, { perfil: "juridico", rubroId: "r", areas: ["civil"], volver: "/agentes" }, responder ?? (() => ({})));
      if (!responder) {
        // La lectura no llega: se vuelve a montar con un servidor que no contesta.
        await h.cerrar();
        t2.mock.method(globalThis, "fetch", () => new Promise<Response>(() => {}));
      }
      const v = responder ? h : await montar(t2, Componente);
      for (const seccion of ["Probar conversación", "Ver resultados", "Asignar versión"]) {
        await v.clic(seccion);
        assert.deepEqual(v.todos("select")[0].options.map((o: { textContent: string }) => o.textContent), [opcion], seccion);
        assert.doesNotMatch(v.texto(), /Creá primero un agente|todavía no tiene un derivado|Todavía no hay agentes/, seccion);
      }
    });
  }
});

/** Monta sin reemplazar `fetch` (lo deja como lo puso la prueba). */
async function montar(t: TestContext, Componente: React.ComponentType<any>) {
  const caja = documento.body.appendChild(documento.createElement("div"));
  const raiz = createRoot(caja);
  await React.act(async () => raiz.render(React.createElement(Componente, { perfil: "juridico", rubroId: "r", areas: ["civil"], volver: "/agentes" })));
  t.after(async () => {
    await React.act(async () => raiz.unmount());
    caja.parentNode.removeChild(caja);
  });
  const boton = (nombre: string) => caja.querySelectorAll("button").find((b: { textContent: string }) => b.textContent.trim() === nombre);
  return {
    texto: () => caja.textContent as string,
    todos: (s: string) => caja.querySelectorAll(s) as any[],
    clic: (nombre: string) => React.act(async () => void disparar(boton(nombre), "click")),
  };
}
