import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { POST as meta } from "@/app/api/webhooks/meta/route";
import { POST as whatsapp } from "@/app/api/webhooks/whatsapp/route";
import { ERROR_RESPUESTA_VACIA } from "@/lib/ai-agent/respuesta-vacia";
import { chatGuardado, idDeEntrada } from "@/lib/webhooks/chats-retenidos";
import { leerAntesDeGuardar, turnoTrasGuardar } from "@/lib/webhooks/recepcion";
import { RUBRO_IDS } from "@/lib/rubros";

const payload = { object: "whatsapp_business_account", entry: [{ id: "prueba", changes: [{ field: "messages", value: {
  metadata: { phone_number_id: "11111" },
  messages: [{ id: "wamid.ejemplo", type: "text", text: { body: "consulta" }, from: "22222" }],
} }] }] };
const raw = JSON.stringify(payload);
function request() {
  return new Request("https://panel.invalid/webhook", {
    method: "POST", body: raw, headers: { "x-hub-signature-256": "sha256=" + createHmac("sha256", "solo-pruebas").update(raw).digest("hex") },
  });
}

function simular(t: TestContext, disponible: () => boolean, guardado: () => boolean) {
  const env = { NEXT_PUBLIC_SUPABASE_URL: "https://base.invalid", SUPABASE_SERVICE_ROLE_KEY: "prueba", META_APP_SECRET: "solo-pruebas", WHATSAPP_MARKETING_PHONE_NUMBER_ID: "11111" };
  for (const [k, v] of Object.entries(env)) {
    const antes = process.env[k];
    t.after(() => { if (antes === undefined) delete process.env[k]; else process.env[k] = antes; });
    process.env[k] = v;
  }
  const rutas: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    const u = new URL(url);
    assert.equal(u.hostname, "base.invalid");
    const tabla = u.pathname.split("/").pop()!;
    rutas.push(tabla);
    if (tabla === "profile_lines") return Response.json([{ id: "linea", area: "marketing", credential_key: "WHATSAPP_MARKETING" }]);
    if (tabla === "messages") return Response.json(guardado() ? [{ id: "guardado", conversation_id: "chat" }] : []);
    if (tabla === "webhook_quarantine" && disponible()) {
      assert.equal(JSON.parse(String(init.body)).reason, "error_procesamiento");
      return new Response(null, { status: 201 });
    }
    return Response.json({ message: "base no disponible" }, { status: 502 });
  });
  t.mock.method(console, "error", () => {});
  return rutas;
}

for (const [nombre, recibir] of [["WhatsApp", whatsapp], ["Meta", meta]] as const) {
  test(nombre + ": falla del canal y de la cuarentena no confirma recepción. Reentrega ya guardada no se repite", async t => {
    let guardado = false;
    const rutas = simular(t, () => false, () => guardado);
    assert.equal((await recibir(request())).status, 503);
    assert.equal(rutas.filter(x => x === "webhook_quarantine").length, 1);
    assert.equal(rutas.filter(x => x === "channels").length, 2);
    guardado = true;
    rutas.length = 0;
    assert.equal((await recibir(request())).status, 200);
    assert.deepEqual(rutas, ["profile_lines", "messages"]);
  });
  test(nombre + ": si quedó en revisión se confirma sin activar el bot", async t => {
    const rutas = simular(t, () => true, () => false);
    assert.equal((await recibir(request())).status, 200);
    assert.equal(rutas.at(-1), "webhook_quarantine");
  });
}

test("Un corte transitorio se recupera con una sola lectura extra. Un 400 no se repite", async () => {
  let n = 0;
  const consulta = async () => ++n === 1 ? { error: true, status: 502 } : { error: false, status: 200 };
  assert.equal((await leerAntesDeGuardar(consulta, "whatsapp")).status, 200);
  assert.equal(n, 2);
  const fallo = async () => { n++; return { error: true, status: 400 }; };
  assert.equal((await leerAntesDeGuardar(fallo, "whatsapp")).status, 400);
  assert.equal(n, 3);
  await leerAntesDeGuardar(async () => { n++; return { error: true, status: 503 }; }, "whatsapp");
  assert.equal(n, 4);
});

test("La respuesta vacía de IA posterior al guardado no genera otra retención y no se reenvía", async () => {
  let turnos = 0;
  const turno = async () => { turnos++; throw new Error(ERROR_RESPUESTA_VACIA); };
  await turnoTrasGuardar("whatsapp", turno);
  assert.equal(turnos, 1);
  await assert.rejects(turnoTrasGuardar("instagram", turno), /respuesta vacía/);
  await assert.rejects(turnoTrasGuardar("whatsapp", async () => { throw new Error("otro error"); }), /otro error/);
});

test("Abrir chat exige un solo mensaje guardado del mismo perfil y línea, nunca un evento sin firma", () => {
  const fila = { source: "whatsapp", reason: "error_procesamiento", account_id: "11111", rubro_id: RUBRO_IDS.marketing, payload };
  const mensaje = { external_message_id: "wamid.ejemplo", conversation_id: "chat", linea: "11111", conversations: { area: "marketing" } };
  assert.equal(chatGuardado(fila, "marketing", [mensaje]), "chat");
  assert.equal(chatGuardado(fila, "juridico", [mensaje]), null);
  assert.equal(chatGuardado(fila, "marketing", [{ ...mensaje, linea: "otra" }]), null);
  assert.equal(chatGuardado(fila, "marketing", [{ ...mensaje, conversations: { area: "civil" } }]), null);
  assert.equal(chatGuardado(fila, "marketing", [mensaje, mensaje]), null);
  assert.equal(idDeEntrada({ ...fila, reason: "firma_invalida" }, "marketing"), null);
  assert.equal(idDeEntrada({ ...fila, payload: { entry: [...payload.entry, ...payload.entry] } }, "marketing"), null);
  assert.equal(idDeEntrada({ ...fila, payload: null }, "marketing"), null);
});
