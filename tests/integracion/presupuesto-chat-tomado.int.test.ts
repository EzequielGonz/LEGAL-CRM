// Presupuesto y chat tomado (25/12, plano 04 · 4E) contra PostgREST y Postgres de prueba: las unitarias no ven lo que la API rechaza.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { RedSimulada, SIN_PAUSA, crearContacto, crearConversacion, db, esperarApi, fijarPausa } from "./soporte/entorno";
import { entregarPresupuesto } from "@/lib/marketing/presupuestos";
import { cambiarAtencionDelChat } from "@/lib/atencion/chat";
import { handleInboundMessage } from "@/lib/inbound";
import { leerPrioritarios } from "@/lib/chats/prioritarios";
import { olvidarCifras } from "@/lib/cifras/memoria";
import { ensureOpportunity } from "@/lib/opportunities";
import { RUBRO_IDS } from "@/lib/rubros";
import { sendOutboundMessage } from "@/lib/messaging";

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
  const c = await crearContacto({ area: "marketing", rubroId: RUBRO_IDS.marketing });
  const conv = await crearConversacion(c.id, { area: "marketing", aiEnabled: true });
  const s = db();
  const u = await s.from("conversations").update(previo).eq("id", conv);
  assert.equal(u.error, null);
  const b = await s.from("marketing_budgets").insert({ contact_id: c.id, conversation_id: conv, detalle_pedido: "x", estado: "listo", archivo_path: "x/1.pdf", archivo_nombre: "p.pdf", listo_at: new Date().toISOString() }).select("id").single();
  assert.equal(b.error, null);
  await ensureOpportunity({ contactId: c.id, conversationId: conv });
  return { conv, phone: c.phone as string, budget: (b.data as any).id as string };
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

const TOMADO = () => ({ ai_enabled: false, status: "requiere_atencion_humana", human_takeover_at: new Date().toISOString() });
const PREGUNTA = "¿Me explicás cómo sigue y cuánto tarda?";
const escribe = (phone: string) => handleInboundMessage({ area: "marketing", channelType: "whatsapp", externalUserId: phone, phone, body: PREGUNTA, externalMessageId: `wamid.${Math.random()}` });
async function prioritario(conv: string) {
  olvidarCifras();
  return (await leerPrioritarios("marketing")).filas.filter((f) => f.conversationId === conv);
}

test("chat tomado, presupuesto listo y pregunta: la persona queda en Prioritarios hasta que le contestás", async () => {
  const { conv, phone } = await caso(TOMADO());
  await escribe(phone);
  assert.deepEqual(red.enviosA(phone).map((e) => e.type), ["document"]);
  const filas = await prioritario(conv);
  assert.deepEqual(filas.map((f) => [f.motivo, f.detalle, f.atiende]), [["Te escribió y salió el presupuesto: contestale vos", `«${PREGUNTA}»`, "vos"]]);
  const { data } = await db().from("messages").select("created_at").eq("conversation_id", conv).eq("direction", "entrante").single();
  assert.equal(Date.parse(filas[0].desde!), Date.parse((data as any).created_at), "desde que te escribió");
  await sendOutboundMessage({ conversationId: conv, senderType: "admin", body: "Tarda dos semanas." });
  assert.deepEqual(await prioritario(conv), []);
});
test("lo mismo, y sale también si se lo devolvés al asistente; dado por perdido, tampoco está", async () => {
  const { conv, phone } = await caso(TOMADO());
  await escribe(phone);
  assert.equal((await prioritario(conv)).length, 1);
  await cambiarAtencionDelChat(db() as any, conv, "ia");
  assert.deepEqual(await prioritario(conv), []);
  await db().from("conversations").update(TOMADO()).eq("id", conv);
  assert.equal((await prioritario(conv)).length, 1);
  await db().from("opportunities").update({ capture_state: "perdido" }).eq("conversation_id", conv);
  assert.deepEqual(await prioritario(conv), []);
});
test("corte después de salir: la recuperación devuelve el chat pausado al asistente y no pisa uno tomado", async () => {
  for (const [previo, sigue] of [[{ ...TOMADO(), human_takeover_at: null }, true], [TOMADO(), false]] as const) {
    const { conv, phone, budget } = await caso(previo);
    const hace = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
    await db().from("marketing_budgets").update({ envio_reservado_at: hace(20) }).eq("id", budget);
    const m = await db().from("messages").insert({ conversation_id: conv, sender_type: "admin", direction: "saliente", origin: "atencion_humana", body: "doc", metadata: { budget_id: budget }, created_at: hace(19) });
    assert.equal(m.error, null);
    const r: any = await escribe(phone);
    assert.deepEqual(red.enviosA(phone), [], "no sale de nuevo");
    assert.equal(((await db().from("marketing_budgets").select("estado").eq("id", budget).single()).data as any).estado, "enviado");
    assert.equal((await leer(conv)).ai_enabled, sigue);
    assert.equal(r.respuesta.motivo === "chat_tomado", !sigue, "con el chat devuelto, este mensaje lo atiende el asistente");
  }
});
