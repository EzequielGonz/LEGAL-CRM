import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { corregirDestinoMarketing, destinoMarketing, type OpcionesAvisos } from "@/lib/whatsapp/avisos-meta";
import { verifyMetaSignature } from "@/lib/webhooks/security";
import { areaForPhoneNumberId } from "@/lib/webhooks/process";
import { POST as meta } from "@/app/api/webhooks/meta/route";
import { POST as whatsapp } from "@/app/api/webhooks/whatsapp/route";

const env = {
  WHATSAPP_MARKETING_PHONE_NUMBER_ID: " 12345\n",
  WHATSAPP_MARKETING_WABA_ID: "67890",
  WHATSAPP_MARKETING_APP_SECRET: "prueba-marketing",
  WHATSAPP_MARKETING_ACCESS_TOKEN: "acceso-prueba",
  WHATSAPP_VERIFY_TOKEN: "verificacion-prueba",
  PANEL_PUBLIC_URL: "https://panel.invalid",
  VERCEL_ENV: "production",
};
const destino = env.PANEL_PUBLIC_URL + "/api/webhooks/whatsapp";
const entrada = { id: "67890", changes: [{ field: "messages", value: {
  metadata: { phone_number_id: "12345" },
  messages: [{ id: "wamid.prueba", type: "text", text: { body: "prueba" }, from: "321" }],
} }] };
const evento = { object: "whatsapp_business_account", entry: [entrada] };
const firma = (raw: string, clave = env.WHATSAPP_MARKETING_APP_SECRET) => "sha256=" + createHmac("sha256", clave).update(raw).digest("hex");

function entorno(t: TestContext) {
  const datos = { ...env, META_APP_SECRET: "global", META_APP_SECRETS: "", NEXT_PUBLIC_SUPABASE_URL: "https://base.invalid", SUPABASE_SERVICE_ROLE_KEY: "prueba" };
  for (const [k, v] of Object.entries(datos)) {
    const antes = process.env[k];
    t.after(() => { if (antes === undefined) delete process.env[k]; else process.env[k] = antes; });
    process.env[k] = v;
  }
}

test("Marketing: la clave de la app queda restringida al número y cuenta en todo el lote", (t) => {
  entorno(t);
  assert.equal(areaForPhoneNumberId("12345"), "marketing");
  assert.equal(areaForPhoneNumberId(""), null);
  const raw = JSON.stringify(evento);
  assert.equal(verifyMetaSignature(Buffer.from(raw), firma(raw)), "ok");
  for (const otro of [
    { ...evento, entry: [entrada, { ...entrada, id: "67891" }] },
    { ...evento, entry: [{ ...entrada, changes: [...entrada.changes, { value: { metadata: { phone_number_id: "99999" } } }] }] },
    { ...evento, object: "page" }, { ...evento, entry: [] },
  ]) {
    const body = JSON.stringify(otro);
    assert.equal(verifyMetaSignature(Buffer.from(body), firma(body)), "invalida");
  }
  const segunda = "b".repeat(32);
  process.env.META_APP_SECRETS = "a".repeat(32) + "\r\n" + segunda;
  assert.equal(verifyMetaSignature(Buffer.from(raw), firma(raw, segunda)), "ok");
  assert.equal(verifyMetaSignature(Buffer.from(raw + " "), firma(raw, segunda)), "invalida");
});

test("ambos callbacks verifican la firma y llevan el evento al mismo control de duplicados de WhatsApp", async (t) => {
  entorno(t);
  const rutas: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    const u = new URL(url);
    rutas.push(u.pathname.split("/").pop()!);
    if (u.pathname.endsWith("/profile_lines")) return Response.json([{ id: "activa", area: "marketing", credential_key: "WHATSAPP_MARKETING" }]);
    if (u.pathname.endsWith("/messages")) {
      assert.equal(u.searchParams.get("external_message_id"), "eq.wamid.prueba");
      return Response.json([{ id: "existente", conversation_id: "chat" }]);
    }
    if (init.method === "HEAD") return new Response(null, { headers: { "Content-Range": "0-0/0" } });
    return Response.json([]);
  });
  const body = JSON.stringify(evento);
  const request = (sig: string) => new Request(destino, { method: "POST", body, headers: { "x-hub-signature-256": sig } });
  for (const recibir of [meta, whatsapp]) {
    await recibir(request(firma(body)));
    assert.deepEqual(rutas.splice(0), ["profile_lines", "messages"]);
    await recibir(request(firma(body, "otra")));
    assert.deepEqual(rutas.splice(0), ["webhook_quarantine", "webhook_quarantine"]);
  }
});

test("solo corrige el desvío comprobado del número de Marketing en producción", async () => {
  const cambios: string[] = [];
  let config: Record<string, string> = {};
  const opciones: OpcionesAvisos = { env, fetchImpl: async (url, init) => {
    if (init.method === "GET") return Response.json({ id: "12345", webhook_configuration: config });
    cambios.push(url);
    assert.deepEqual(JSON.parse(init.body!), { webhook_configuration: { override_callback_uri: destino, verify_token: env.WHATSAPP_VERIFY_TOKEN } });
    return Response.json({ success: true });
  } };
  for (const c of [{}, { application: destino }, { whatsapp_business_account: destino }, { phone_number: "https://otro.invalid" },
    { phone_number: destino, whatsapp_business_account: "https://otro.invalid" }]) {
    config = { ...c } as Record<string, string>;
    assert.equal(await corregirDestinoMarketing(opciones), null);
  }
  config = { phone_number: "https://anterior.invalid", whatsapp_business_account: destino };
  assert.equal(await destinoMarketing(opciones), "numero_desviado");
  assert.equal(await corregirDestinoMarketing({ ...opciones, env: { ...env, VERCEL_ENV: "preview" } }), null);
  assert.equal(await corregirDestinoMarketing({ ...opciones, fetchImpl: async () => { throw new Error("red"); } }), null);
  assert.equal(cambios.length, 0);
  assert.equal((await corregirDestinoMarketing(opciones))?.ok, true);
  assert.equal(cambios.length, 1);
  assert.match(cambios[0], /\/12345$/);
});
