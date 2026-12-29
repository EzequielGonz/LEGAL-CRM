/** lineas-05 (26/12): qué es cada evento de Instagram o Facebook. Datos inventados. */
import test from "node:test";
import assert from "node:assert/strict";
import { idDeBoton, tipoDeEventoMeta } from "@/lib/webhooks/meta-eventos";
import { huellaDeRetenido } from "@/lib/webhooks/retenido-repetido";
import { idDeEntrada } from "@/lib/webhooks/chats-retenidos";
import { summarizeQuarantine } from "@/lib/revision";
import { RUBRO_IDS } from "@/lib/rubros";

const quien = { sender: { id: "p1" }, timestamp: 1000 };
const boton = { ...quien, postback: { title: "Quiero info", payload: "INFO" } };
const retenido = (evento: object) => ({ object: "page", entry: [{ id: "pagina", messaging: [evento] }] });

test("lineas-05: cada evento se clasifica; lo que no se conoce no se descarta", () => {
  assert.equal(tipoDeEventoMeta({ ...quien, message: { mid: "m" } }), "mensaje");
  assert.equal(tipoDeEventoMeta({ ...quien, message: { mid: "m", is_echo: true } }), "acuse");
  assert.equal(tipoDeEventoMeta(boton), "boton");
  assert.equal(tipoDeEventoMeta({ ...quien, postback: {} }), "desconocido", "sin texto no se inventa uno");
  assert.equal(tipoDeEventoMeta({ ...quien, read: {} }), "acuse");
  assert.equal(tipoDeEventoMeta({ ...quien, delivery: {} }), "acuse");
  assert.equal(tipoDeEventoMeta({ ...quien, reaction: {} }), "reaccion");
  assert.equal(tipoDeEventoMeta({ ...quien, referral: {} }), "origen");
  for (const raro of [{ ...quien, optin: {} }, {}, null]) assert.equal(tipoDeEventoMeta(raro), "desconocido");
});

test("lineas-05: el identificador de un botón es el de Meta o uno que no cambia al reenviarlo", () => {
  assert.equal(idDeBoton("pagina", { ...quien, postback: { mid: "m1", title: "x" } }), "m1");
  assert.equal(idDeBoton("pagina", boton), idDeBoton("pagina", structuredClone(boton)));
  assert.notEqual(idDeBoton("pagina", boton), idDeBoton("pagina", { ...boton, timestamp: 1001 }));
  assert.match(idDeBoton("pagina", boton), /^postback\.[a-f0-9]{64}$/);
});

test("lineas-05: un botón retenido se enlaza con su chat, se resume y no se repite", () => {
  const fila = { source: "meta", reason: "error_procesamiento", rubro_id: RUBRO_IDS.juridico, account_id: "pagina", payload: retenido(boton) };
  assert.equal(idDeEntrada(fila, "juridico"), idDeBoton("pagina", boton));
  assert.deepEqual(summarizeQuarantine("meta", fila.payload), { remitente: "p1", texto: "Quiero info", cantidad: 1 });
  assert.deepEqual(huellaDeRetenido(fila.payload), { entry: [{ messaging: [quien] }] });
  assert.deepEqual(huellaDeRetenido(retenido({ ...quien, postback: { mid: "m1" } })), { entry: [{ messaging: [{ postback: { mid: "m1" } }] }] });
  assert.equal(huellaDeRetenido(retenido({ ...quien, read: {} })), null);
});

test("lineas-05: un origen sin mensaje no cuenta como persona y se dice qué es", () => {
  assert.deepEqual(summarizeQuarantine("meta", retenido({ ...quien, referral: {} })), { remitente: null, texto: "Dato de origen (anuncio o enlace), sin mensaje", cantidad: 0 });
});
