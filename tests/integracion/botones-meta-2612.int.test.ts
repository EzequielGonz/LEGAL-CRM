/**
 * lineas-05 (26/12): el toque de un botón en Instagram o Facebook entra como mensaje; el origen de un anuncio sin
 * mensaje y lo que no se reconoce quedan en retenidos. De punta a punta por la ruta firmada. Datos inventados; la IA
 * está en pausa: no se manda nada.
 */
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { CON_PAUSA, RedSimulada, SIN_PAUSA, db, esperarApi, fijarPausa } from "./soporte/entorno";
import { POST as meta } from "@/app/api/webhooks/meta/route";

const SECRETO = "secreto-de-firma-solo-para-pruebas";
const PAGINA = "200000000000001";
const CUENTA_IG = "200000000000002";
const antes: Record<string, string | undefined> = {};
let red: RedSimulada;

before(async () => {
  for (const [k, v] of Object.entries({ META_APP_SECRET: SECRETO, FACEBOOK_CIVIL_PAGE_ID: PAGINA, INSTAGRAM_CIVIL_BUSINESS_ID: CUENTA_IG })) {
    antes[k] = process.env[k];
    process.env[k] = v;
  }
  red = new RedSimulada();
  await esperarApi();
  await fijarPausa(CON_PAUSA);
});
after(async () => {
  await fijarPausa(SIN_PAUSA);
  red.restaurar();
  for (const [k, v] of Object.entries(antes)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

async function ok<T>(p: PromiseLike<{ data: T; error: any }>): Promise<T> {
  const r = await p;
  assert.equal(r.error, null, r.error?.message);
  return r.data;
}

async function llega(object: "page" | "instagram", cuenta: string, evento: object): Promise<number> {
  const raw = JSON.stringify({ object, entry: [{ id: cuenta, time: Date.now(), messaging: [evento] }] });
  const firma = `sha256=${createHmac("sha256", SECRETO).update(raw).digest("hex")}`;
  return (await meta(new Request("http://local/api/webhooks/meta", { method: "POST", body: raw, headers: { "content-type": "application/json", "x-hub-signature-256": firma } }))).status;
}

const persona = () => `psid-${randomUUID()}`;
const base = (de: string, a: string) => ({ sender: { id: de }, recipient: { id: a }, timestamp: Date.now() });
const mensajesDe = async (de: string) => {
  const ids = (await ok(db().from("contact_identities").select("contact_id").eq("external_user_id", de))) as any[];
  if (!ids.length) return [];
  const chats = (await ok(db().from("conversations").select("id").in("contact_id", ids.map((i) => i.contact_id)))) as any[];
  return (await ok(db().from("messages").select("body, message_type, direction, sender_type, metadata, external_message_id").in("conversation_id", chats.map((c) => c.id)))) as any[];
};
const retenidosDe = async (de: string) =>
  (await ok(db().from("webhook_quarantine").select("reason, payload, detail, reviewed_at").contains("payload", { entry: [{ messaging: [{ sender: { id: de } }] }] }))) as any[];

for (const [object, cuenta, conMid] of [["page", PAGINA, true], ["instagram", CUENTA_IG, true], ["page", PAGINA, false]] as const) {
  test(`lineas-05: un botón en ${object} ${conMid ? "con" : "sin"} identificador entra una sola vez como mensaje`, async () => {
    const de = persona();
    const evento = { ...base(de, cuenta), postback: { ...(conMid ? { mid: `m_${randomUUID()}` } : {}), title: "Quiero que me asesoren", payload: "ASESORAR", referral: { source: "ADS", type: "OPEN_THREAD", ad_id: "999" } } };
    assert.equal(await llega(object, cuenta, evento), 200);
    assert.equal(await llega(object, cuenta, evento), 200);
    const m = await mensajesDe(de);
    assert.equal(m.length, 1);
    assert.equal(m[0].body, "Quiero que me asesoren");
    assert.equal(m[0].message_type, "button");
    assert.equal(m[0].direction, "entrante");
    assert.equal(m[0].metadata.page_id, cuenta);
    assert.equal(m[0].metadata.referral.ad_id, "999");
    assert.equal((await retenidosDe(de)).length, 0);
  });
}

test("lineas-05: el origen de un anuncio sin mensaje va a retenidos, sin inventar un mensaje ni duplicarse", async () => {
  const de = persona();
  const evento = { ...base(de, PAGINA), referral: { source: "ADS", type: "OPEN_THREAD", ad_id: "999" } };
  assert.equal(await llega("page", PAGINA, evento), 200);
  assert.equal(await llega("page", PAGINA, evento), 200);
  assert.equal((await mensajesDe(de)).length, 0);
  const r = await retenidosDe(de);
  assert.equal(r.filter((x) => !x.reviewed_at).length, 1);
  assert.match(r[0].detail, /anuncio/i);
});

test("lineas-05: lo que no se reconoce queda en retenidos; los acuses y los ecos no", async () => {
  const de = persona();
  assert.equal(await llega("page", PAGINA, { ...base(de, PAGINA), optin: { ref: "x" } }), 200);
  assert.equal((await retenidosDe(de)).filter((x) => !x.reviewed_at).length, 1);
  const otra = persona();
  for (const e of [{ read: { watermark: 1 } }, { delivery: { watermark: 1 } }, { message: { mid: `m_${randomUUID()}`, is_echo: true, text: "x" } }]) {
    assert.equal(await llega("page", PAGINA, { ...base(otra, PAGINA), ...e }), 200);
  }
  assert.equal((await retenidosDe(otra)).length, 0);
  assert.equal((await mensajesDe(otra)).length, 0);
});

test("lineas-05: una reacción se conserva archivada: no queda como persona esperando", async () => {
  const de = persona();
  assert.equal(await llega("instagram", CUENTA_IG, { ...base(de, CUENTA_IG), reaction: { mid: "m_x", action: "react", emoji: "x" } }), 200);
  const r = await retenidosDe(de);
  assert.equal(r.length, 1);
  assert.ok(r[0].reviewed_at);
});

test("lineas-05: un botón por una cuenta sin perfil queda retenido", async () => {
  const de = persona();
  assert.equal(await llega("page", "200000000000999", { ...base(de, "200000000000999"), postback: { mid: `m_${randomUUID()}`, title: "Hola" } }), 200);
  const r = await retenidosDe(de);
  assert.equal(r.length, 1);
  assert.equal(r[0].reason, "linea_no_asignada");
});
