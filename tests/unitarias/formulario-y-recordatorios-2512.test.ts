// Formulario web y recordatorios de «Hoy» (25/12), con base falsa: nada sale a la red.
import test from "node:test";
import assert from "node:assert/strict";
import { createECDH } from "node:crypto";

import { fetchFalso, type PedidoFalso } from "./soporte/base-falsa";
import { dejarFormularioALaVista } from "../../src/lib/landing-existente";
import { TEXTO_RECORDATORIO_FORMULARIO } from "../../src/lib/landing-lead";
import { recordatoriosDeHoyDelPerfil } from "../../src/lib/recordatorios/servidor";

const RUBRO = "11111111-1111-1111-1111-111111111111";
const curva = createECDH("prime256v1");
curva.generateKeys();
const VAPID = {
  VAPID_PUBLIC_KEY: curva.getPublicKey().toString("base64url"),
  VAPID_PRIVATE_KEY: Buffer.concat([Buffer.alloc(32), curva.getPrivateKey()]).subarray(-32).toString("base64url"),
  VAPID_SUBJECT: "mailto:pruebas@pruebas.invalid",
};
const fila = (id: string, texto: string, vence: string) => ({ id, rubro_id: RUBRO, contact_id: `c-${id}`, texto, vence_at: vence, estado: "pendiente", contacts: { full_name: "Persona de Prueba" } });
const delFormulario = (p: PedidoFalso) => p.url.searchParams.has("texto");
const pausa = () => new Promise((ok) => setTimeout(ok, 200));
const pidioDispositivos = (pedidos: PedidoFalso[]) => pedidos.some((p) => p.tabla === "push_subscriptions");

test("«Hoy»: el del formulario entra aunque haya 50 más viejos, sin repetirse y en orden", async (t) => {
  const viejos = Array.from({ length: 50 }, (_, i) => fila(`v${i}`, "Atrasado", `2026-11-01T10:${String(i).padStart(2, "0")}:00Z`));
  const web = fila("web", TEXTO_RECORDATORIO_FORMULARIO, "2026-12-25T12:00:00Z");
  fetchFalso(t, [
    { tabla: "recordatorios", cuando: delFormulario, filas: [web, viejos[0]] },
    { tabla: "recordatorios", filas: viejos },
  ]);
  const r = await recordatoriosDeHoyDelPerfil(RUBRO, new Date("2026-12-25T15:00:00Z"));
  assert.ok(Array.isArray(r));
  assert.deepEqual(r.map((x) => x.id), [...viejos.map((x) => x.id), "web"]);
  assert.equal(r.at(-1)?.nombre, "Persona de Prueba");
});

test("«Hoy»: si no se pueden leer los del formulario, se avisa como sin leer", async (t) => {
  fetchFalso(t, [{ tabla: "recordatorios", cuando: delFormulario, falla: {} }]);
  assert.equal(await recordatoriosDeHoyDelPerfil(RUBRO), null);
});

test("sin recordatorio creado no hay aviso al teléfono", async (t) => {
  const { pedidos } = fetchFalso(t, [{ tabla: "recordatorios", falla: {} }], { entorno: VAPID });
  t.mock.method(console, "error", () => {});
  assert.equal(await dejarFormularioALaVista({ contactId: "c1", area: "civil", oportunidad: { id: "o1", attention_state: "humano_en_curso" } }), false);
  await dejarFormularioALaVista({ contactId: "c1", area: "civil", oportunidad: { id: "o1", attention_state: "requiere_humano" } });
  await pausa();
  assert.equal(pidioDispositivos(pedidos), false);
});

test("con un recordatorio que ya estaba, se avisa", async (t) => {
  const { pedidos } = fetchFalso(t, [{ tabla: "recordatorios", filas: [fila("web", TEXTO_RECORDATORIO_FORMULARIO, "2026-12-25T12:00:00Z")] }], { entorno: VAPID });
  assert.equal(await dejarFormularioALaVista({ contactId: "c1", area: "civil", oportunidad: { id: "o1" }, ahora: new Date("2026-12-25T15:00:00Z") }), true);
  await pausa();
  assert.equal(pidioDispositivos(pedidos), true);
});

test("plan B: si no se puede leer el chat, no se da por visible", async (t) => {
  const { pedidos } = fetchFalso(t, [
    { tabla: "recordatorios", falla: {} },
    { tabla: "messages", falla: {} },
  ]);
  t.mock.method(console, "error", () => {});
  assert.equal(await dejarFormularioALaVista({ contactId: "c1", area: "civil", oportunidad: { id: "o1", conversation_id: "v1", last_inbound_at: "2026-12-25T10:00:00Z" } }), false);
  assert.equal(pedidos.some((p) => p.tabla === "opportunities" && p.metodo === "PATCH"), false);
});
