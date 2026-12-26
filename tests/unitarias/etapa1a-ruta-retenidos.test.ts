/**
 * Etapa 1A (25/12) · BAND-7: la ruta del reproceso repite la guardia de la pantalla. EST-1: guardar un saliente
 * repasa los avisos de entrega que llegaron antes. Ids inventados; ningún pedido sale de la prueba.
 */
import assert from "node:assert/strict";
import { afterEach, test, type TestContext } from "node:test";
import { POST } from "@/app/api/revision/retenidos/[id]/route";
import { invalidateSessionVersionCache, SESSION_COOKIE, signSession } from "@/lib/acceso/session";
import { FallaDeBase } from "@/lib/base/resultado";
import { insertMessageRow } from "@/lib/messaging";
import { RUBRO_IDS } from "@/lib/rubros";
import { processWhatsAppPayload } from "@/lib/webhooks/process";
import { clienteFalso, fetchFalso, type ReglaFetch } from "./soporte/base-falsa";

const LINEA = "11111";
const payload = { object: "whatsapp_business_account", entry: [{ id: "c", changes: [{ field: "messages", value: { metadata: { phone_number_id: LINEA }, messages: [{ id: "wamid.x", type: "text", text: { body: "Hola" }, from: "5491100000001" }] } }] }] };
const retenido = { id: 7, source: "whatsapp", reason: "error_procesamiento", payload, reviewed_at: null, rubro_id: RUBRO_IDS.marketing, account_id: LINEA };
const guardado = { external_message_id: "wamid.x", conversation_id: "chat", linea: LINEA, pagina: null, conversations: { area: "marketing" } };

afterEach(() => invalidateSessionVersionCache());

async function reprocesar(t: TestContext, reglas: ReglaFetch[], conSesion = true) {
  t.mock.method(console, "error", () => {});
  invalidateSessionVersionCache();
  const { pedidos } = fetchFalso(t, [
    ...reglas,
    { tabla: "access_pin", filas: [{ session_version: 1 }] },
    { tabla: "webhook_quarantine", metodo: "GET", filas: retenido },
  ], { entorno: { SESSION_SECRET: "secreto-solo-de-pruebas-0123456789" } });
  const cookie = conSesion ? `${SESSION_COOKIE}=${encodeURIComponent(await signSession({ v: 1, iat: Math.floor(Date.now() / 1000), sid: "s" }))}` : "";
  const r = await POST(new Request("https://panel.invalid/x", { method: "POST", headers: { cookie }, body: JSON.stringify({ accion: "reprocesar" }) }), { params: Promise.resolve({ id: "7" }) });
  return { status: r.status, cuerpo: await r.json(), pedidos };
}
/** Ni se procesó (lo primero que hace es leer las líneas) ni se escribió nada. */
const noSiguio = (pedidos: { tabla: string | null; metodo: string }[]) => !pedidos.some((p) => p.tabla === "profile_lines" || !["GET", "HEAD"].includes(p.metodo));

test("BAND-7: si el mensaje ya está en un chat, 409 y no se reprocesa", async (t) => {
  const r = await reprocesar(t, [{ tabla: "messages", metodo: "GET", filas: [guardado] }]);
  assert.equal(r.status, 409);
  assert.match(r.cuerpo.error, /ya está guardado/);
  assert.equal(JSON.stringify(r.cuerpo).includes("chat\""), false, "no devuelve el id del chat");
  assert.ok(noSiguio(r.pedidos));
});

test("BAND-7: si no se pudo comprobar, 503 y no se reprocesa", async (t) => {
  const r = await reprocesar(t, [{ tabla: "messages", metodo: "GET", falla: { code: "57014" } }]);
  assert.equal(r.status, 503);
  assert.ok(noSiguio(r.pedidos));
});

test("BAND-7: una lectura fallida del retenido no se informa como «No encontrado»", async (t) => {
  const r = await reprocesar(t, [{ tabla: "webhook_quarantine", metodo: "GET", falla: { code: "57014" } }]);
  assert.equal(r.status, 500);
  assert.ok(noSiguio(r.pedidos));
});

test("BAND-7: si no está guardado, se reprocesa", async (t) => {
  const r = await reprocesar(t, []);
  assert.ok(r.pedidos.some((p) => p.tabla === "profile_lines"), "siguió con el circuito normal");
  assert.ok(r.pedidos.some((p) => p.tabla === "webhook_quarantine" && p.metodo === "PATCH"));
});

test("BAND-7: sin sesión no se lee nada", async (t) => {
  const r = await reprocesar(t, [], false);
  assert.equal(r.status, 401);
  assert.equal(r.pedidos.some((p) => p.tabla === "webhook_quarantine"), false);
});

test("Identidad dudosa: si no se pudieron leer las líneas, pide el reintento sin retener; un aviso de cuenta ni consulta", async (t) => {
  t.mock.method(console, "error", () => {});
  const { pedidos } = fetchFalso(t, [{ tabla: "profile_lines", metodo: "GET", falla: { code: "57014" } }]);
  await assert.rejects(processWhatsAppPayload(payload, { desdeMeta: true }), FallaDeBase);
  assert.equal(pedidos.some((p) => p.tabla === "webhook_quarantine"), false);
  const antes = pedidos.length;
  assert.equal((await processWhatsAppPayload({ entry: [{ changes: [{ field: "account_update", value: { event: "X" } }] }] })).retenidos, 0);
  assert.equal(pedidos.length, antes);
});

test("EST-1: guardar un saliente repasa los avisos que llegaron antes, y solo en ese caso", async () => {
  const guardar = async (fila: Record<string, unknown>, error?: { code: string; message: string }) => {
    const s = clienteFalso([
      ...(error ? [{ tabla: "messages", metodo: "insert" as const, responde: { error } }] : []),
      { tabla: "message_status_events", responde: { data: [{ status: "entregado", status_at: "a", errors: null }] } },
      { tabla: "messages", metodo: "select" as const, responde: { data: { id: "m", delivery_status: "enviado" } } },
    ]);
    await insertMessageRow(s, fila);
    return s.llamadas.filter((l) => l.metodo === "update").map((l) => l.tabla);
  };
  const saliente = { direction: "saliente", external_message_id: "wamid.x" };
  assert.deepEqual(await guardar(saliente), ["messages", "campaign_contacts"]);
  assert.deepEqual(await guardar(saliente, { code: "23505", message: "repetido" }), ["messages", "campaign_contacts"], "ya estaba guardado por un intento anterior");
  assert.deepEqual(await guardar(saliente, { code: "57014", message: "corte" }), []);
  assert.deepEqual(await guardar({ ...saliente, direction: "entrante" }), []);
  assert.deepEqual(await guardar({ direction: "saliente", external_message_id: null }), []);
  assert.deepEqual(await guardar({ ...saliente, external_message_id: "wasender:1" }), []);
});
