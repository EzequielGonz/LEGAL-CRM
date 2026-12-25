/**
 * 25/12 (tanda 4) · Separación entre negocios en la pantalla: componentes reales sobre un DOM mínimo, con un servidor
 * simulado. No sale a la red. Datos inventados.
 */
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import Module from "node:module";
import * as React from "react";
import { RUBRO_IDS } from "@/lib/rubros";
import { disparar, instalarDom } from "./soporte/dom-minimo";

const documento = instalarDom();
// react-dom marca la opción elegida comparando `option.value`, que en el navegador sale del atributo.
const crear = documento.createElement;
documento.createElement = (tag: string) => {
  const el = crear(tag);
  return tag === "option" ? Object.defineProperty(el, "value", { get: () => el.getAttribute("value") ?? "" }) : el;
};
(globalThis as { React?: unknown }).React = React;
(Module as unknown as { _extensions: Record<string, unknown> })._extensions[".css"] = () => {};
const { createRoot } = require("react-dom/client") as typeof import("react-dom/client");

async function montar(t: TestContext, arbol: () => React.ReactNode) {
  const caja = documento.body.appendChild(documento.createElement("div"));
  const raiz = createRoot(caja);
  const pintar = () => React.act(async () => raiz.render(arbol()));
  await pintar();
  t.after(async () => {
    await React.act(async () => raiz.unmount());
    caja.parentNode.removeChild(caja);
  });
  return { caja, pintar };
}

// ---------------------------------------------------------------- 1 · avisos de este dispositivo

function navegadorConAvisos(t: TestContext, idGuardado: string | null) {
  const suscripcion = { toJSON: () => ({ endpoint: "https://avisos.invalid/x", keys: { p256dh: "p", auth: "a" } }), unsubscribe: async () => true };
  const registro = { pushManager: { getSubscription: async () => suscripcion } };
  const ventana = (globalThis as any).window;
  const notificacion = { permission: idGuardado ? "granted" : "default", requestPermission: async () => "granted" };
  const antes = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const cambios: Record<string, unknown> = {
    navigator: { userAgent: "Android", platform: "Linux", maxTouchPoints: 1, serviceWorker: { register: async () => registro, ready: Promise.resolve(registro), getRegistration: async () => registro } },
    Notification: notificacion,
  };
  for (const [k, v] of Object.entries(cambios)) Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
  Object.assign(ventana, { Notification: notificacion, PushManager: class {}, localStorage: { getItem: () => idGuardado, setItem() {}, removeItem() {} }, location: { hash: "", search: "", pathname: "/panel/marketing/configuracion" } });
  t.after(() => {
    if (antes) Object.defineProperty(globalThis, "navigator", antes);
    for (const k of ["Notification", "PushManager", "localStorage"]) delete ventana[k];
  });
}

async function abrirAvisos(t: TestContext, dispositivos: { id: string; rubro_id: string | null }[], idGuardado: string | null, props: { showDevices?: boolean } = {}) {
  navegadorConAvisos(t, idGuardado);
  const lista = dispositivos.map((d) => ({ label: d.id, status: "activo", user_agent: null, created_at: "2026-12-01T12:00:00Z", last_success_at: null, last_error: null, last_error_at: null, ...d }));
  const enviados: { url: string; cuerpo: any }[] = [];
  let rechazo = false;
  t.mock.method(globalThis, "fetch", async (url: string, init?: RequestInit) => {
    if (init?.method !== "POST") return Response.json({ configurado: true, faltantes: [], clave_publica: "AAAA", dispositivos: lista });
    const cuerpo = JSON.parse(String(init.body));
    enviados.push({ url, cuerpo });
    if (rechazo) return Response.json({ error: "No se pudo guardar el cambio." }, { status: 500 });
    const suyo = lista.find((d) => url.endsWith(`/${d.id}`));
    if (suyo && cuerpo.accion === "asignar") suyo.rubro_id = cuerpo.perfil ? RUBRO_IDS[cuerpo.perfil as keyof typeof RUBRO_IDS] : null;
    return Response.json({ ok: true, id: "nuevo" });
  });
  const { PushControls } = require("../../src/components/telefono/push-controls") as typeof import("../../src/components/telefono/push-controls");
  const { caja } = await montar(t, () => React.createElement(PushControls, props));
  const selectores = () => caja.querySelectorAll("select") as any[];
  const elegido = (s: any) => s.options.find((o: any) => o.selected)?.textContent as string;
  return {
    enviados,
    selectores,
    elegido,
    rechazar: () => void (rechazo = true),
    texto: () => caja.textContent as string,
    elegir: (s: any, valor: string) => React.act(async () => { s.value = valor; disparar(s, "change"); }),
    clic: (nombre: string) => React.act(async () => void disparar(caja.querySelectorAll("button").find((b: any) => b.textContent.trim() === nombre), "click")),
  };
}

test("1 · el teléfono atado a un negocio lo dice, y desde ahí pasa a los cuatro", async (t) => {
  const h = await abrirAvisos(t, [{ id: "tel-1", rubro_id: RUBRO_IDS.marketing }], "tel-1");
  assert.equal(h.elegido(h.selectores()[0]), "Marketing");
  assert.match(h.texto(), /Los demás negocios no avisan acá/);
  await h.elegir(h.selectores()[0], "");
  assert.deepEqual(h.enviados, [{ url: "/api/push/suscripcion/tel-1", cuerpo: { accion: "asignar", perfil: null } }]);
  assert.equal(h.elegido(h.selectores()[0]), "Los cuatro negocios");
  assert.doesNotMatch(h.texto(), /Los demás negocios no avisan acá/);
});

test("1 · si el cambio no se guarda, lo dice y sigue mostrando el negocio que quedó", async (t) => {
  const h = await abrirAvisos(t, [{ id: "tel-1", rubro_id: RUBRO_IDS.marketing }], "tel-1");
  h.rechazar();
  await h.elegir(h.selectores()[0], "");
  assert.match(h.texto(), /No se pudo guardar el cambio/);
  assert.equal(h.elegido(h.selectores()[0]), "Marketing");
});

test("1 · activar desde la Configuración de Marketing no ata el teléfono a Marketing sin preguntar", async (t) => {
  const h = await abrirAvisos(t, [], null);
  assert.equal(h.elegido(h.selectores()[0]), "Los cuatro negocios");
  await h.clic("Activar avisos");
  assert.equal(h.enviados[0].cuerpo.perfil, null);
});

test("1 · si se elige un negocio al activar, se registra ese", async (t) => {
  const h = await abrirAvisos(t, [], null);
  await h.elegir(h.selectores()[0], "agencia_0km");
  await h.clic("Activar avisos");
  assert.equal(h.enviados[0].cuerpo.perfil, "agencia_0km");
});

test("1 · la lista de dispositivos deja corregir también otro teléfono", async (t) => {
  const h = await abrirAvisos(t, [{ id: "tel-1", rubro_id: null }, { id: "tel-2", rubro_id: RUBRO_IDS.juridico }], "tel-1", { showDevices: true });
  const otro = h.selectores().at(-1);
  assert.equal(h.elegido(otro), "Jurídico");
  await h.elegir(otro, "coberturas_medicas");
  assert.deepEqual(h.enviados, [{ url: "/api/push/suscripcion/tel-2", cuerpo: { accion: "asignar", perfil: "coberturas_medicas" } }]);
});
