/** 25/12 · Quién es un contestador y qué dice la ficha después de «Devolver al bot». */
import { test } from "node:test";
import assert from "node:assert/strict";
import { pareceContestador } from "@/lib/agentes/automaticos";
import { noCambiaLaEspera, ultimoQueCuenta, type MensajeDelChat } from "@/lib/ai-agent/espera";
import { resultadoDeDevolver } from "@/lib/atencion/devolver";
import { TEXTO_PEDIDO_TEXTO } from "@/lib/fuente";

test("un saludo de negocio con su horario es un contestador; quien agradece y pregunta o pide algo, no", () => {
  for (const t of [
    "¡Hola! Bienvenido a Ferretería Inventada 🔧 Abrimos de lunes a viernes de 9 a 18 hs. Dejanos tu consulta por acá.",
    "Gracias por comunicarte con Estudio Inventado. ¿En qué podemos ayudarte?",
    "Gracias por tu mensaje. Te respondemos a la brevedad.",
    "Gracias por contactarnos, nuestro horario es de 9 a 18",
  ]) assert.equal(pareceContestador(t), true, t);
  for (const t of [
    "gracias por tu mensaje, ¿qué horarios tienen?",
    "gracias por tu consulta, mandame los horarios",
    "Gracias por tu mensaje, avisame el horario",
    "Gracias por escribirme. Te cuento: tuve un choque el martes a las 18 hs",
    "hola, ¿están cerrados por vacaciones?",
  ]) assert.equal(pareceContestador(t), false, t);
});

test("para saber si alguien espera no cuentan un sticker, una reacción, una foto ni el pedido automático de que lo escriba", () => {
  const m = (direction: string, extra: Partial<MensajeDelChat> = {}): MensajeDelChat => ({ direction, body: "x", message_type: "text", created_at: "2026-12-25T12:00:00Z", ...extra });
  const consulta = m("entrante", { body: "¿Me ayudan?" });
  for (const tipo of ["sticker", "reaction", "image", "document", "location"]) assert.equal(noCambiaLaEspera(m("entrante", { message_type: tipo })), true, tipo);
  assert.equal(noCambiaLaEspera(m("entrante", { message_type: "audio", audio_texto_estado: "hecha" })), false);
  assert.equal(ultimoQueCuenta([m("saliente", { body: TEXTO_PEDIDO_TEXTO }), m("entrante", { message_type: "image" }), consulta]), consulta);
  const respuesta = m("saliente", { body: "Sí, contame." });
  assert.equal(ultimoQueCuenta([m("entrante", { message_type: "sticker" }), respuesta, consulta]), respuesta, "ya le contestaron");
  assert.equal(ultimoQueCuenta([m("entrante", { message_type: "sticker" })]), null);
});

test("«Devolver al bot»: el panel dice lo que pasó de verdad", () => {
  const r = (d: Parameters<typeof resultadoDeDevolver>[0]) => resultadoDeDevolver(d);
  assert.deepEqual([r({ respondio: true }).ok, r({ respondio: true }).atiendeBot], [true, true]);
  // Contestó y lo pasó a una persona: no puede decir que no pudo contestar.
  const derivo = r({ respondio: true, sigue_con_persona: true });
  assert.deepEqual([derivo.ok, derivo.atiendeBot], [true, false]);
  assert.match(derivo.texto, /le contestó/);
  const fallo = r({ respondio: false, sigue_con_persona: true, sin_contestar: true });
  assert.deepEqual([fallo.ok, fallo.atiendeBot], [false, false]);
  assert.match(fallo.texto, /no pudo contestar/);
  assert.match(r({ sin_contestar: true }).texto, /quedó sin contestar/);
});
