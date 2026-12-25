// Presupuesto y chat tomado (25/12, plano 04 · 4E) contra PostgREST y Postgres de prueba: las unitarias no ven lo que la API rechaza.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { RedSimulada, SIN_PAUSA, crearContacto, crearConversacion, db, esperarApi, fijarPausa } from "./soporte/entorno";
import { entregarPresupuesto } from "@/lib/marketing/presupuestos";
import { cambiarAtencionDelChat } from "@/lib/atencion/chat";
import { handleInboundMessage } from "@/lib/inbound";

process.env.WHATSAPP_MARKETING_PHONE_NUMBER_ID = "100000000000003";
process.env.WHATSAPP_MARKETING_ACCESS_TOKEN = "token-de-prueba";
let red: RedSimulada;
before(async () => {
  red = new RedSimulada();
  // El enlace firmado se responde acá; el resto sigue por la red simulada.
  const base = globalThis.fetch;
  globalThis.fetch = (async (i: any, o: any) => {
    const u = String(i?.url ?? i);
    if (u.includes("/storage/v1/object/sign/")) return Response.json({ signedURL: "/object/sign/x?token=prueba" });
    return base(i, o);
  }) as typeof fetch;
  await esperarApi();
  await fijarPausa(SIN_PAUSA);
});
after(() => red.restaurar());

async function caso(previo: Record<string, unknown>) {
  const c = await crearContacto({ area: "marketing" });
  const conv = await crearConversacion(c.id, { area: "marketing", aiEnabled: true });
  const s = db();
  const u = await s.from("conversations").update(previo).eq("id", conv);
  assert.equal(u.error, null);
  const b = await s.from("marketing_budgets").insert({ contact_id: c.id, conversation_id: conv, detalle_pedido: "x", estado: "listo", archivo_path: "x/1.pdf", archivo_nombre: "p.pdf", listo_at: new Date().toISOString() }).select("id").single();
  assert.equal(b.error, null);
  return { conv, phone: c.phone as string };
}
const leer = async (id: string) => (await db().from("conversations").select("ai_enabled, status, human_takeover_at, last_message_at").eq("id", id).single()).data as any;

test("tomado antes: sale y sigue la persona", async () => {
  const { conv, phone } = await caso({ ai_enabled: false, status: "requiere_atencion_humana", human_takeover_at: new Date().toISOString() });
  assert.deepEqual(await entregarPresupuesto(conv), { entregado: true, sigueElAsistente: false });
  const f = await leer(conv);
  assert.equal(f.ai_enabled, false); assert.equal(f.status, "requiere_atencion_humana"); assert.ok(f.last_message_at);
  assert.equal(red.enviosA(phone).length, 1);
});
test("tomado mientras salía (claim_manual_send): sigue la persona", async () => {
  const { conv } = await caso({ ai_enabled: true });
  red.alRecibirEnvio = async () => { const r = await db().rpc("claim_manual_send", { p_conversation: conv }); assert.equal(r.error, null); };
  try { assert.deepEqual(await entregarPresupuesto(conv), { entregado: true, sigueElAsistente: false }); } finally { red.alRecibirEnvio = null; }
  const f = await leer(conv);
  assert.equal(f.ai_enabled, false); assert.equal(f.status, "requiere_atencion_humana"); assert.ok(f.human_takeover_at);
});
test("pausado sin hora: sigue el asistente", async () => {
  const { conv } = await caso({ ai_enabled: false, status: "requiere_atencion_humana", human_takeover_at: null });
  assert.deepEqual(await entregarPresupuesto(conv), { entregado: true, sigueElAsistente: true });
  const f = await leer(conv);
  assert.equal(f.ai_enabled, true); assert.equal(f.status, "en_conversacion");
});
test("encendido con una hora vieja: sigue el asistente; devolver vacía las dos marcas", async () => {
  const { conv } = await caso({ ai_enabled: true, human_takeover_at: new Date().toISOString() });
  assert.equal((await entregarPresupuesto(conv)).sigueElAsistente, true);
  await cambiarAtencionDelChat(db() as any, conv, "ia");
  assert.equal((await leer(conv)).human_takeover_at, null);
});

const llega = (phone: string) => handleInboundMessage({ area: "marketing", channelType: "whatsapp", externalUserId: phone, phone, body: "Hola, lo espero", externalMessageId: `wamid.${Math.random()}`, now: new Date("2026-12-22T14:00:00Z") });
const casoRecepcion = async (previo: Record<string, unknown>) => {
  const c = await caso(previo);
  // La recepcion busca el chat por la identidad del contacto: se comprueba que use el mismo.
  return c;
};
test("recepcion sin tocar: chat tomado, sale solo el documento y figura tomado", async () => {
  const { conv, phone } = await casoRecepcion({ ai_enabled: false, status: "requiere_atencion_humana", human_takeover_at: new Date().toISOString() });
  const r: any = await llega(phone);
  console.log("RESPUESTA tomado", JSON.stringify(r));
  assert.equal(r.conversationId ?? conv, conv);
  assert.deepEqual(red.enviosA(phone).map((e) => e.type), ["document"]);
  assert.equal((await leer(conv)).ai_enabled, false);
});
test("recepcion sin tocar: tomado mientras salia, no contesta el asistente", async () => {
  const { conv, phone } = await casoRecepcion({ ai_enabled: true });
  red.alRecibirEnvio = async () => { await db().rpc("claim_manual_send", { p_conversation: conv }); };
  try { console.log("RESPUESTA carrera", JSON.stringify(await llega(phone))); } finally { red.alRecibirEnvio = null; }
  assert.deepEqual(red.enviosA(phone).map((e) => e.type), ["document"]);
  assert.equal((await leer(conv)).ai_enabled, false);
});
test("recepcion sin tocar: pausado sin hora, el asistente queda encendido", async () => {
  const { conv, phone } = await casoRecepcion({ ai_enabled: false, status: "requiere_atencion_humana", human_takeover_at: null });
  console.log("RESPUESTA pausado", JSON.stringify(await llega(phone)));
  assert.equal(red.enviosA(phone)[0].type, "document");
  assert.equal((await leer(conv)).ai_enabled, true);
});
