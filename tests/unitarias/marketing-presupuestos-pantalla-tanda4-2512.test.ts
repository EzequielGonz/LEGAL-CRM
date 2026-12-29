/** 25/12 · Pide presupuesto: ningún presupuesto abierto queda sin un botón para seguir. Datos inventados. */
import { test } from "node:test";
import assert from "node:assert/strict";
import Module from "node:module";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { clienteFalso } from "./soporte/base-falsa";

(globalThis as { React?: unknown }).React = React;
(Module as unknown as { _extensions: Record<string, unknown> })._extensions[".css"] = () => {};

let base = clienteFalso([]);
const fingir = (ruta: string, exports: Record<string, unknown>) => {
  const archivo = require.resolve(ruta);
  require.cache[archivo] = { id: archivo, filename: archivo, loaded: true, exports } as never;
};
fingir("../../src/lib/supabase/admin", { createAdminClient: () => base });
fingir("../../src/lib/acceso/pagina", { requirePageSession: async () => ({ ok: true }) });
fingir("../../src/lib/acceso/autorizacion", { requireSession: async () => ({ ok: true }) });

const ID = "11111111-1111-4111-8111-111111111111";
const AYER = new Date(Date.now() - 26 * 3_600_000).toISOString();
const MANANA = new Date(Date.now() + 26 * 3_600_000).toISOString();
const LISTO = { estado: "listo", archivo_path: `${ID}/a.pdf`, monto: 1500.5, moneda: "USD", alcance: "sitio de prueba", plazo_entrega: "15 días" };

async function pantalla(b: Record<string, unknown>): Promise<string> {
  base = clienteFalso([{ tabla: "marketing_budgets", responde: { data: [{ id: ID, pedido_at: AYER, detalle_pedido: "redes", contacts: { id: "persona", full_name: "Persona de Prueba" }, ...b }] } }]);
  const { default: Pagina } = require("../../src/app/panel/marketing/presupuestos/page") as typeof import("../../src/app/panel/marketing/presupuestos/page");
  const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} } as never;
  const html = renderToStaticMarkup(React.createElement(AppRouterContext.Provider, { value: router }, (await Pagina({ searchParams: Promise.resolve({}) })) as React.ReactElement));
  return html.slice(html.indexOf("Persona de Prueba"));
}

const { AVISO_EN_DUDA } = require("../../src/lib/marketing/presupuestos") as typeof import("../../src/lib/marketing/presupuestos");
const CARGA = /Archivo del presupuesto/;

test("programado cuya hora ya pasó sin salir: se puede cargar de nuevo, reprogramar, mandar o registrar el resultado", async () => {
  const h = await pantalla({ ...LISTO, envio_programado_at: AYER, programado_procesado_at: AYER });
  for (const x of [CARGA, />Reprogramar</, />Enviar ahora</, />Anulado</]) assert.match(h, x);
});

test("programado para más tarde: se corrige el archivo o el total sin perder lo cargado ni la hora", async () => {
  const h = await pantalla({ ...LISTO, envio_programado_at: MANANA });
  assert.match(h, CARGA);
  assert.match(h, /value="1500,5"/);
  assert.match(h, /sitio de prueba/);
  assert.match(h, />Cargar y programar</, "sigue programado: corregirlo no lo manda en el momento");
  assert.doesNotMatch(h, />Cargar y enviar</);
});

test("pedido por error: se puede anular, y solo anular", async () => {
  const h = await pantalla({ estado: "pedido" });
  assert.match(h, /Anular pedido/);
  assert.match(h, CARGA);
  assert.doesNotMatch(h, /Aprobado \(cerrado\)|Guardar resultado|>Enviar ahora</);
});

test("la persona contestó que no: se dice tal cual y se ofrecen las cuatro salidas", async () => {
  const h = await pantalla({ ...LISTO, programado_procesado_at: AYER, programado_error: "la persona contestó que no («prefiero dejarlo»)" });
  assert.match(h, /No se mandó: la persona contestó que no/);
  assert.doesNotMatch(h, /El envío programado falló|espera que la persona escriba/);
  for (const x of [CARGA, />Reprogramar</, />Enviar ahora</, />Anulado</]) assert.match(h, x);
});

test("falla de un envío programado: sigue diciendo que falló", async () => {
  const h = await pantalla({ ...LISTO, envio_programado_at: AYER, programado_procesado_at: AYER, programado_error: "motivo de prueba" });
  assert.match(h, /El envío programado falló: motivo de prueba/);
});

test("enviado: no se vuelve a cargar ni a mandar", async () => {
  const h = await pantalla({ ...LISTO, estado: "enviado", enviado_at: AYER });
  assert.doesNotMatch(h, CARGA);
  assert.doesNotMatch(h, />Enviar ahora</);
  assert.match(h, /Guardar resultado/);
});

test("la ruta anula un presupuesto en «pedido»", async () => {
  base = clienteFalso([{ tabla: "marketing_budgets", metodo: "update", responde: { data: { contact_id: "persona" } } }]);
  const { POST } = require("../../src/app/api/marketing/presupuestos/route") as typeof import("../../src/app/api/marketing/presupuestos/route");
  const res = await POST(new Request("https://panel.invalid/api", { method: "POST", body: JSON.stringify({ accion: "resultado", budgetId: ID, estado: "anulado" }) }));
  assert.equal(res.status, 200);
  assert.equal((base.llamadas.find((l) => l.metodo === "update")?.args[0] as { estado: string }).estado, "anulado");
});

test("en duda y contestó que no: se ven las dos cosas y se ofrece resolver la duda", async () => {
  const h = await pantalla({ ...LISTO, envio_reservado_at: AYER, programado_error: "No se pudo confirmar si el presupuesto salió", resultado_detalle: "la persona contestó que no («prefiero dejarlo»)" });
  assert.match(h, /Sin confirmar/);
  assert.match(h, /Después la persona contestó que no \(«prefiero dejarlo»\)/);
  for (const x of [/>Ya le llegó</, />Mandarlo de nuevo</]) assert.match(h, x);
  assert.doesNotMatch(h, /No se mandó:|El envío programado falló/);
});

test("aviso en duda: lo dice con sus palabras y no como un envío que falló", async () => {
  const h = await pantalla({ ...LISTO, plantilla_pendiente: true, programado_error: AVISO_EN_DUDA });
  assert.ok(h.includes(AVISO_EN_DUDA));
  assert.doesNotMatch(h, /El envío programado falló|Ya le llegó/);
  assert.match(h, />Enviar ahora</);
});
