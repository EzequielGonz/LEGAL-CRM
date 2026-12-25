/** 25/12 · Estadísticas de Marketing: los seguimientos salen de los envíos reales y las derivaciones, de los datos fríos. */
import { test } from "node:test";
import assert from "node:assert/strict";
import Module from "node:module";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { clienteFalso, falla, type ReglaCliente } from "./soporte/base-falsa";
import { resumenSeguimientos } from "@/lib/marketing/venta";

(globalThis as { React?: unknown }).React = React;
(Module as unknown as { _extensions: Record<string, unknown> })._extensions[".css"] = () => {};

let base = clienteFalso([]);
const fingir = (ruta: string, exports: Record<string, unknown>) => {
  const archivo = require.resolve(ruta);
  require.cache[archivo] = { id: archivo, filename: archivo, loaded: true, exports } as never;
};
fingir("../../src/lib/supabase/server", { createClient: () => base });
// El resto de la página (común a todos los perfiles) no es de esta prueba.
fingir("../../src/components/estadisticas/estadisticas-perfil", { EstadisticasPerfil: (p: { extra: React.ReactNode }) => p.extra });

const ENVIOS = [
  { contact_id: "a", sent_at: "2026-12-10T12:00:00Z" },
  { contact_id: "a", sent_at: "2026-12-13T12:00:00Z" },
  { contact_id: "b", sent_at: "2026-12-10T12:00:00Z" },
  { contact_id: "directa", sent_at: "2026-12-10T12:00:00Z" },
];
const PERSONAS = [
  { contact_id: "a", last_inbound_at: "2026-12-11T12:00:00Z" },
  { contact_id: "b", last_inbound_at: "2026-12-09T12:00:00Z" },
];

test("seguimientos: cuenta envíos reales y personas que escribieron después del primero", () => {
  assert.deepEqual(resumenSeguimientos(ENVIOS, PERSONAS), { enviados: 3, personas: 2, respondieron: 1 });
  // Quien nunca tuvo un seguimiento no cuenta como respuesta, aunque haya escrito.
  assert.deepEqual(resumenSeguimientos([], PERSONAS), { enviados: 0, personas: 0, respondieron: 0 });
});

const esEscalado = (l: { cadena: { args: unknown[] }[] }) => l.cadena.some((c) => c.args[1] === "escalado_a_humano");
async function tarjetas(seguimientos: ReglaCliente): Promise<string> {
  base = clienteFalso([
    seguimientos,
    { tabla: "marketing_leads", cuando: (l) => l.cadena.some((c) => c.nombre === "in"), responde: { data: PERSONAS } },
    { tabla: "marketing_events", cuando: (l) => esEscalado(l) && l.cadena.some((c) => c.args[0] === "marketing_leads.source_kind" && c.args[1] === "scraper"), responde: { count: 4 } },
    { tabla: "marketing_events", responde: { count: 99 } },
  ]);
  const { default: Pagina } = require("../../src/app/panel/marketing/estadisticas/page") as typeof import("../../src/app/panel/marketing/estadisticas/page");
  return renderToStaticMarkup((await Pagina()) as React.ReactElement).replace(/<[^>]+>/g, "|").replace(/\|+/g, "|");
}

test("pantalla: seguimientos del circuito vigente y derivaciones solo de datos fríos", async () => {
  const h = await tarjetas({ tabla: "followup_tasks", responde: { data: ENVIOS } });
  assert.match(h, /Seguimientos enviados\|3\|/);
  assert.match(h, /Respondieron a un seguimiento\|1\|50% de las personas con seguimiento/);
  assert.match(h, /Derivaron a un humano\|4\|/);
});

test("pantalla: si no se pueden leer los seguimientos dice «—», no 0", async (t) => {
  t.mock.method(console, "error", () => {});
  const h = await tarjetas({ tabla: "followup_tasks", responde: falla() });
  assert.match(h, /Seguimientos enviados\|—\|/);
  assert.match(h, /Respondieron a un seguimiento\|—\|/);
});
