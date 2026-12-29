/**
 * 26/12: un «mensaje no compatible» que es lo primero que llega después de una campaña queda para una persona (salvo
 * que huela a contestador), y lo que no abre turno del bot deja anotado el motivo. Base en memoria, nada sale a la red.
 */
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";

import { tickCampaign } from "@/lib/campaigns";
import { handleInboundMessage } from "@/lib/inbound";
import { ANA, AREA, montar } from "./soporte/campana-falsa";

let n = 0;
async function preparar(t: TestContext, opciones: { conCampana?: boolean } = {}) {
  const m = montar(t, { proveedor: "meta" });
  if (opciones.conCampana !== false) await tickCampaign(m.campaignId, { now: m.now });
  const llega = (body: string, messageType: string, segundosDespues = 300, aiReadable = false) =>
    handleInboundMessage({
      area: AREA,
      channelType: "whatsapp",
      externalUserId: ANA.telefono,
      phone: ANA.telefono,
      fullName: ANA.nombre,
      body,
      messageType,
      aiReadable,
      externalMessageId: `wamid.NC.${++n}`,
      metadata: { provider_timestamp: String(Math.floor(Date.now() / 1000) + segundosDespues) },
      now: m.now,
    });
  const chat = () => m.conversacion(ANA);
  const atencion = () => m.base.filas("opportunities").find((o) => o.contact_id === ANA.contactId)?.attention_reason ?? null;
  const entrantes = () => m.base.filas("messages").filter((x) => x.direction === "entrante");
  return { m, llega, chat, atencion, entrantes };
}
const NO_COMPATIBLE = "[Mensaje no compatible: unsupported]";

test("primera respuesta a una campaña que no se puede leer: queda para una persona", async (t) => {
  const p = await preparar(t);
  await p.llega(NO_COMPATIBLE, "unsupported");
  assert.equal(p.atencion(), "mensaje_no_compatible");
  assert.equal(p.chat().ai_enabled, false);
  assert.equal(p.entrantes()[0].metadata.sin_turno, "no_compatible");
  assert.ok(p.entrantes()[0].metadata.provider_timestamp, "no se pisa lo que ya tenía el mensaje");
  assert.equal(p.m.envios.length, 1, "no se le manda nada");
});

test("llega al instante (contestador): no se molesta a nadie, pero queda anotado", async (t) => {
  const p = await preparar(t);
  await p.llega(NO_COMPATIBLE, "unsupported", 2);
  assert.equal(p.atencion(), null);
  assert.equal(p.chat().ai_enabled, true);
  assert.equal(p.entrantes()[0].metadata.sin_turno, "no_compatible");
});

test("sin campaña no cambia nada", async (t) => {
  const sin = await preparar(t, { conCampana: false });
  await sin.llega(NO_COMPATIBLE, "unsupported");
  assert.equal(sin.atencion(), null);
  assert.equal(sin.chat().ai_enabled, true);
});

test("si ya había escrito algo desde la campaña, el no compatible no lo saca del bot", async (t) => {
  const p = await preparar(t);
  p.m.base.filas("messages").push({ id: "ya-1", conversation_id: ANA.conversationId, direction: "entrante", sender_type: "prospecto", body: "Hola, me interesa", message_type: "text", created_at: new Date(Date.now() + 1000).toISOString() });
  await p.llega(NO_COMPATIBLE, "unsupported");
  assert.equal(p.atencion(), null);
  assert.equal(p.chat().ai_enabled, true);
});

test("si antes ya había saludado un contestador, tampoco", async (t) => {
  const p = await preparar(t);
  p.m.base.filas("messages").push({ id: "auto-1", conversation_id: ANA.conversationId, direction: "entrante", sender_type: "prospecto", body: "Gracias por comunicarte con nosotros, te respondemos a la brevedad", message_type: "text", created_at: new Date(Date.now() - 1000).toISOString() });
  await p.llega(NO_COMPATIBLE, "unsupported");
  assert.equal(p.atencion(), null);
});

test("reacción y sticker: no abren turno y queda anotado por qué", async (t) => {
  const p = await preparar(t);
  await p.llega("[Reacción 👍]", "reaction");
  await p.llega("[Sticker]", "sticker");
  assert.deepEqual(p.entrantes().map((x) => x.metadata.sin_turno), ["reaccion", "sticker"]);
  assert.equal(p.atencion(), null);
});
