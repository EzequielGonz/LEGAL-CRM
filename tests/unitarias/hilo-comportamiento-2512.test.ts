/**
 * 25/12 · Hilo del chat, manejado como una persona: el componente real montado con react-dom sobre un DOM mínimo.
 * Cubre lo que antes solo se buscaba como texto en el código: ventana de 24 h, quién atiende, envío, Enter y ficha.
 * El servidor se simula con `fetch`: no sale a la red. Datos inventados.
 */
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import Module from "node:module";
import * as React from "react";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { EVENTO_ASISTENTE } from "@/lib/asistente/eventos";
import { disparar, instalarDom } from "./soporte/dom-minimo";

const documento = instalarDom();
(globalThis as { React?: unknown }).React = React;
(Module as unknown as { _extensions: Record<string, unknown> })._extensions[".css"] = () => {};
const { createRoot } = require("react-dom/client") as typeof import("react-dom/client");
const { ConversationThread } = require("../../src/components/inbox/conversation-thread") as typeof import("../../src/components/inbox/conversation-thread");

const AHORA = Date.parse("2026-12-25T15:00:00Z");
const META = "WhatsApp oficial (Meta) · CIVIL";
const QR = "WhatsApp por QR (Wasender) · Prueba";
const mensaje = (id: string, direction: string, horas: number) => ({ id, conversation_id: "chat", direction, sender_type: direction === "entrante" ? "prospecto" : "agente_ia", body: `Texto ${id}`, message_type: "text", metadata: null, created_at: new Date(AHORA - horas * 3_600_000).toISOString() });
const RECIENTE = [mensaje("1", "entrante", 1)];
const VIEJO = [mensaje("1", "entrante", 72), mensaje("2", "saliente", 71)];
const contacto = { id: "persona", full_name: "Persona de prueba", phone: null, email: null, area: "marketing" as const, status: "nuevo", source: "whatsapp", qualification_data: {} };

/** Qué contesta el servidor de mentira. Se puede cambiar en medio de la prueba. */
interface Red {
  /** Lo que dice `?ventana=1`; sin esto, contesta sin ese dato (no lo pudo comprobar). */
  ventana?: { cerrada: boolean; aviso: string | null };
  /** Lo que dice `?bot=1`. */
  bot?: boolean;
  /** Sin conexión. */
  corte?: boolean;
  /** El envío (POST de mensajes): se corta, o contesta esto. */
  envio?: "corte" | { estado: number; cuerpo: Record<string, unknown> };
  /** El cambio del agente o el envío quedan esperando hasta que se resuelvan. */
  esperaIA?: Promise<void>;
  /** Qué contesta el cambio del agente (sin esto, que salió bien). */
  cambioIA?: { estado: number; cuerpo: Record<string, unknown> };
  /** Las lecturas del sondeo quedan esperando (lo que dicen del bot es de cuando salieron). */
  esperaLectura?: Promise<void>;
  esperaEnvio?: Promise<void>;
}

async function abrir(t: TestContext, { mensajes = RECIENTE, entroPor = META, canal = "whatsapp", red = {} }: { mensajes?: typeof VIEJO; entroPor?: string | null; canal?: string | null; red?: Red } = {}) {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"], now: AHORA });
  sessionStorage.clear();
  const pedidos: string[] = [];
  const cuerpos: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init?: RequestInit) => {
    pedidos.push(`${init?.method ?? "GET"} ${url}`);
    if (init?.body) cuerpos.push(`${url} ${init.body}`);
    if (red.corte) throw new TypeError("sin conexión");
    if (url.endsWith("/toggle-ai")) {
      await red.esperaIA;
      return Response.json(red.cambioIA?.cuerpo ?? { ok: true }, { status: red.cambioIA?.estado ?? 200 });
    }
    if (init?.method === "POST") {
      await red.esperaEnvio;
      if (red.envio === "corte") throw new TypeError("se cortó");
      return Response.json(red.envio?.cuerpo ?? { ok: true }, { status: red.envio?.estado ?? 200 });
    }
    const q = new URL(url, "https://panel.invalid").searchParams;
    const bot = red.bot;
    await red.esperaLectura;
    return Response.json({ messages: [], estados: [], audios: [], ...(q.has("bot") ? { ai_enabled: bot } : {}), ...(q.has("ventana") && red.ventana ? { ventana: red.ventana } : {}) });
  });
  const caja = documento.body.appendChild(documento.createElement("div"));
  const raiz = createRoot(caja);
  let refrescos = 0;
  const router = { push() {}, replace() {}, refresh: () => void refrescos++, back() {}, forward() {}, prefetch() {} } as never;
  /** Lo que manda la página: al refrescarse llega la misma lista leída otra vez. */
  const pintar = (aiEnabled: boolean) =>
    React.act(async () => {
      const hilo = React.createElement(ConversationThread, { conversationId: "chat", aiEnabled, contact: contacto, initialMessages: [...mensajes] as never, entroPor, canal });
      raiz.render(React.createElement(AppRouterContext.Provider, { value: router }, hilo));
    });
  await pintar(true);
  t.after(async () => {
    await React.act(async () => raiz.unmount());
    caja.parentNode.removeChild(caja);
  });
  const uno = (s: string) => caja.querySelector(s);
  const campo = () => uno(".cc-campo");
  return {
    red,
    uno,
    pintar,
    refrescos: () => refrescos,
    campo,
    texto: () => caja.textContent as string,
    casilla: () => uno('input[type="checkbox"]'),
    boton: (nombre: string) => caja.querySelectorAll("button").find((b: { textContent: string }) => b.textContent.trim() === nombre),
    escribir: (texto: string) => React.act(async () => { campo().value = texto; disparar(campo(), "input"); }),
    tecla: (key: string, datos: Record<string, unknown> = {}) => React.act(async () => void disparar(documento.activeElement === documento.body ? campo() : documento.activeElement, "keydown", { key, keyCode: 0, ...datos })),
    clic: (el: unknown) => React.act(async () => void disparar(el, "click")),
    pasar: (ms: number) => React.act(async () => t.mock.timers.tick(ms)),
    cuerpos,
    cuantos: (parte: string) => pedidos.filter((p) => p.includes(parte)).length,
    /** ¿Se puede escribir y adjuntar? Los dos controles van siempre juntos. */
    seEscribe() {
      const libre = !campo().hasAttribute("readonly");
      assert.equal(!uno('input[type="file"]').hasAttribute("disabled"), libre, "escribir y adjuntar van juntos");
      return libre;
    },
  };
}

const CERRADA = { cerrada: true, aviso: "Pasaron más de 24 h desde su último mensaje: WhatsApp solo deja mandar una plantilla aprobada." };
const LIBRE = { cerrada: false, aviso: null };
const ENVIO = "POST /api/conversations/chat/messages";

// ------------------------------------------------------------------ ventana de 24 h

test("línea oficial con la ventana cerrada: no se escribe, no se adjunta, no se manda y queda reabrir (aunque el servidor no conteste)", async (t) => {
  const h = await abrir(t, { mensajes: VIEJO, red: { corte: true } });
  assert.equal(h.seEscribe(), false);
  assert.match(h.texto(), /Ventana de 24 h cerrada/);
  assert.ok(h.boton("Reabrir con plantilla"));
  assert.ok(h.boton("Enviar").hasAttribute("disabled"));
  await h.escribir("Hola");
  await h.tecla("Enter");
  assert.equal(h.cuantos(ENVIO), 0);
});

test("línea oficial con la ventana abierta: se escribe y no hace falta preguntarle nada al servidor", async (t) => {
  const h = await abrir(t);
  assert.equal(h.seEscribe(), true);
  assert.equal(h.cuantos("ventana=1"), 0);
  assert.equal(h.boton("Reabrir con plantilla"), undefined);
});

for (const [nombre, entroPor] of [["sin saber por dónde entró (ficha de Marketing)", null], ["entró por QR, pero su última respuesta llegó por Meta", QR]] as const) {
  test(`${nombre}: si el servidor dice que está cerrada, se cierra igual`, async (t) => {
    const h = await abrir(t, { mensajes: VIEJO, entroPor, red: { ventana: CERRADA } });
    assert.equal(h.cuantos("ventana=1"), 1);
    assert.equal(h.seEscribe(), false);
    assert.match(h.texto(), /Ventana de 24 h cerrada/);
    assert.ok(h.boton("Reabrir con plantilla"));
  });
}

test("QR, Instagram y Facebook: con mensajes viejos se sigue escribiendo, sin avisos de plantilla", async (t) => {
  for (const [entroPor, red] of [[QR, { ventana: LIBRE }], [null, { ventana: LIBRE }], [QR, { corte: true }], [null, {}]] as [string | null, Red][]) {
    await t.test(`${entroPor ?? "otro canal"} · ${JSON.stringify(red)}`, async (t2) => {
      const h = await abrir(t2, { mensajes: VIEJO, entroPor, red });
      assert.equal(h.seEscribe(), true);
      assert.equal(h.boton("Reabrir con plantilla"), undefined);
      await h.escribir("Hola");
      await h.tecla("Enter");
      assert.equal(h.cuantos(ENVIO), 1);
    });
  }
});

for (const [nombre, falla] of [["se corta la conexión", { corte: true }], ["el servidor no lo pudo comprobar", {}]] as [string, Red][]) {
  test(`línea de Meta pasada a QR: si ${nombre}, la lectura se repite hasta destrabar el campo`, async (t) => {
    const h = await abrir(t, { mensajes: VIEJO, red: { ...falla } });
    assert.equal(h.seEscribe(), false);
    h.red.corte = false;
    h.red.ventana = LIBRE;
    await h.pasar(5_000);
    assert.equal(h.seEscribe(), true);
    // Con la respuesta ya no se pregunta más.
    const hechas = h.cuantos("ventana=1");
    await h.pasar(5_000);
    await h.pasar(5_000);
    assert.equal(h.cuantos("ventana=1"), hechas);
  });
}

test("el servidor frena el envío (409): el texto queda, no se puede seguir escribiendo y aparece reabrir", async (t) => {
  for (const entroPor of [META, null]) {
    await t.test(entroPor ?? "sin saber por dónde entró", async (t2) => {
      const h = await abrir(t2, { entroPor, red: { envio: { estado: 409, cuerpo: { code: "ventana_cerrada", error: `No se mandó. ${CERRADA.aviso}`, aviso: CERRADA.aviso } } } });
      await h.escribir("Texto importante");
      await h.tecla("Enter");
      assert.equal(h.campo().value, "Texto importante");
      assert.equal(h.seEscribe(), false);
      assert.match(h.texto(), /No se mandó\./);
      assert.ok(h.boton("Reabrir con plantilla"));
    });
  }
});

test("si la ventana se vence mientras se escribe, el texto queda y se deja de escribir", async (t) => {
  const h = await abrir(t, { mensajes: [mensaje("1", "entrante", 23.99)], red: { corte: true } });
  await h.escribir("A medio escribir");
  assert.equal(h.seEscribe(), true);
  await h.pasar(60_000);
  assert.equal(h.seEscribe(), false);
  assert.equal(h.campo().value, "A medio escribir");
  assert.match(h.texto(), /Lo que escribiste queda acá/);
});

// ------------------------------------------------------------------ envío y teclado

test("Enter manda una sola vez, vacía el campo y el chat queda tomado", async (t) => {
  const h = await abrir(t);
  assert.match(h.texto(), /Atiende el agente IA/);
  await h.escribir("Hola");
  await h.tecla("Enter");
  assert.equal(h.cuantos(ENVIO), 1);
  assert.equal(h.campo().value, "");
  assert.match(h.texto(), /Responde una persona/);
  assert.equal(h.refrescos(), 1, "la ficha y la lista se enteran");
});

test("mientras sale un mensaje no se escribe encima ni se manda otro, y el aviso del servidor se muestra después", async (t) => {
  let contestar = () => {};
  const aviso = "El mensaje salió, pero no se pudo comprobar la ventana de 24 h.";
  const h = await abrir(t, { red: { esperaEnvio: new Promise((r) => (contestar = r)), envio: { estado: 200, cuerpo: { ok: true, aviso } } } });
  await h.escribir("Hola");
  await h.tecla("Enter");
  assert.equal(h.seEscribe(), false);
  await h.tecla("Enter");
  await h.clic(h.casilla());
  assert.equal(h.cuantos(ENVIO), 1);
  assert.equal(h.cuantos("toggle-ai"), 0);
  assert.ok(!h.texto().includes(aviso));
  await React.act(async () => contestar());
  assert.equal(h.seEscribe(), true);
  assert.ok(h.texto().includes(aviso));
});

test("Enter mientras el teclado compone una letra no manda", async (t) => {
  const h = await abrir(t);
  await h.escribir("n");
  await h.tecla("Enter", { isComposing: true });
  await h.tecla("Enter", { keyCode: 229 });
  assert.equal(h.cuantos(ENVIO), 0);
  await h.tecla("Enter");
  assert.equal(h.cuantos(ENVIO), 1);
});

for (const [nombre, envio] of [["se corta", "corte"], ["falla en el servidor", { estado: 504, cuerpo: {} }]] as [string, Red["envio"]][]) {
  test(`si el envío ${nombre}, el texto queda y se lee quién atiende`, async (t) => {
    const h = await abrir(t, { red: { envio, bot: false } });
    await h.escribir("No te pierdas");
    await h.tecla("Enter");
    assert.equal(h.campo().value, "No te pierdas");
    assert.ok(h.cuantos("bot=1") >= 1);
    assert.match(h.texto(), /Responde una persona/);
    assert.equal(h.casilla().checked, false);
  });
}

// ------------------------------------------------------------------ quién atiende

test("si el bot deriva o lo toma otra persona, la cabecera se entera sola y la página se refresca una vez", async (t) => {
  const h = await abrir(t, { red: { bot: true } });
  await h.pasar(6000);
  assert.match(h.texto(), /Atiende el agente IA/);
  assert.equal(h.refrescos(), 0, "si no cambió nada no se refresca");
  h.red.bot = false;
  await h.pasar(6000);
  await h.pasar(6000);
  assert.match(h.texto(), /Responde una persona/);
  assert.equal(h.casilla().checked, false);
  assert.equal(h.refrescos(), 1);
});

test("una lectura que salió antes de cambiar el agente no pisa el cambio", async (t) => {
  let llegar = () => {};
  const h = await abrir(t, { red: { bot: true } });
  h.red.esperaLectura = new Promise((r) => (llegar = r));
  await h.pasar(6000);
  await h.clic(h.casilla());
  assert.match(h.texto(), /Responde una persona/);
  await React.act(async () => llegar());
  assert.match(h.texto(), /Responde una persona/);
});

test("una lectura atrasada no pisa lo que trajo una más nueva", async (t) => {
  let llegar = () => {};
  const h = await abrir(t, { red: { bot: true, envio: "corte" } });
  h.red.esperaLectura = new Promise((r) => (llegar = r));
  await h.pasar(6000);
  h.red.esperaLectura = undefined;
  h.red.bot = false;
  // El envío que se corta dispara otra lectura, que llega antes que la primera.
  await h.escribir("Hola");
  await h.tecla("Enter");
  assert.match(h.texto(), /Responde una persona/);
  await React.act(async () => llegar());
  assert.match(h.texto(), /Responde una persona/);
  assert.equal(h.casilla().checked, false);
});

test("el cambio del agente manda el perfil del chat y, si se rechaza, dice por qué", async (t) => {
  const h = await abrir(t, { red: { cambioIA: { estado: 404, cuerpo: { error: "Ese chat no existe en este perfil." } } } });
  await h.clic(h.casilla());
  assert.ok(h.cuerpos.some((c) => c.includes("toggle-ai") && c.includes('"perfil":"marketing"')));
  assert.match(h.texto(), /Ese chat no existe en este perfil/);
  assert.match(h.texto(), /Atiende el agente IA/);
});

test("mientras se guarda el cambio del agente no se cambia otra vez ni se manda", async (t) => {
  let guardar = () => {};
  const h = await abrir(t, { red: { esperaIA: new Promise((r) => (guardar = r)) } });
  await h.escribir("Hola");
  await h.clic(h.casilla());
  assert.match(h.texto(), /Guardando…/);
  await h.clic(h.casilla());
  await h.tecla("Enter");
  assert.equal(h.cuantos("toggle-ai"), 1);
  assert.equal(h.cuantos(ENVIO), 0);
  await React.act(async () => guardar());
  assert.doesNotMatch(h.texto(), /Guardando…/);
  assert.match(h.texto(), /Responde una persona/);
  assert.equal(h.refrescos(), 1, "la ficha y la lista se enteran");
  assert.equal(h.campo().value, "Hola");
});

test("si el chat se toma o se devuelve desde la ficha, el hilo sigue a la página", async (t) => {
  const h = await abrir(t);
  await h.pintar(false);
  assert.match(h.texto(), /Responde una persona/);
  assert.equal(h.casilla().checked, false);
  await h.pintar(true);
  assert.match(h.texto(), /Atiende el agente IA/);
});

// ------------------------------------------------------------------ ficha

test("la ficha se abre como diálogo, deja inerte el chat y Escape la cierra con el foco de vuelta en el botón", async (t) => {
  const h = await abrir(t);
  const ficha = h.uno("#cc-panel-ficha");
  const ver = h.boton("Ver ficha");
  assert.equal(ficha.getAttribute("role"), "region");
  ver.focus();
  await h.clic(ver);
  assert.equal(ficha.getAttribute("role"), "dialog");
  assert.ok(ficha.contains(documento.activeElement), "el foco entra en la ficha");
  assert.ok(h.uno(".cc-hilo").closest("[inert]"), "el chat queda inerte");
  await h.tecla("Escape");
  assert.equal(ficha.getAttribute("role"), "region");
  assert.equal(h.uno(".cc-hilo").closest("[inert]"), null);
  assert.equal(documento.activeElement, ver);
});

test("la ficha deja de ser un diálogo si la pantalla se ensancha o si se abre Jarvis", async (t) => {
  const ancha = Object.assign(documento.createElement("div"), { matches: false });
  t.mock.method(window, "matchMedia", (consulta: string) => (consulta === "(min-width: 1280px)" ? ancha : { matches: false }));
  const h = await abrir(t);
  const rol = () => h.uno("#cc-panel-ficha").getAttribute("role");
  await h.clic(h.boton("Ver ficha"));
  assert.equal(rol(), "dialog");
  await React.act(async () => void disparar(window, EVENTO_ASISTENTE));
  assert.equal(rol(), "region");
  await h.clic(h.boton("Ver ficha"));
  ancha.matches = true;
  await React.act(async () => void disparar(ancha, "change"));
  assert.equal(rol(), "region");
  assert.equal(h.uno(".cc-hilo").closest("[inert]"), null);
});

test("adjuntar: no se ofrece en Instagram ni Facebook, y la línea oficial no ofrece WEBP ni MOV", async (t) => {
  for (const canal of ["instagram", "facebook"]) {
    await t.test(canal, async (t2) => assert.equal(!!(await abrir(t2, { canal, entroPor: null })).uno('input[type="file"]'), false));
  }
  await t.test("oficial", async (t2) => assert.doesNotMatch((await abrir(t2)).uno('input[type="file"]').getAttribute("accept"), /webp|quicktime/));
  await t.test("QR", async (t2) => assert.match((await abrir(t2, { entroPor: QR })).uno('input[type="file"]').getAttribute("accept"), /webp/));
  await t.test("si no se pudo leer el canal, el botón queda", async (t2) => assert.ok((await abrir(t2, { canal: null, entroPor: null })).uno('input[type="file"]')));
});
