/** 26/12 · lineas-06 y lineas-07: las reglas puras. Datos inventados. */
import { esperaSinPoderLeerse } from "@/lib/ai-agent/espera";
import test from "node:test";
import assert from "node:assert/strict";
import { escritoEnPausa, historialDePausas, parseAutomationPause } from "@/lib/automation-pause";
import { lineaSinAgente } from "@/lib/linea-de-envio";
import { claveMetaDelArea } from "@/lib/wasender/equivalencias";

const linea = (id: string, active: boolean, answers_with_agent: boolean, credential_key = `PRUEBA_${id}`) => ({ id, active, answers_with_agent, credential_key });
const chat = (line_id: string | null) => ({ area: "civil", line_id });

test("lineas-06: decide la línea por la que se contesta", () => {
  const apagado = linea("a", true, false);
  assert.equal(lineaSinAgente(chat("a"), [apagado]), apagado);
  assert.equal(lineaSinAgente(chat("a"), [linea("a", true, true)]), null);
  // Línea vieja apagada y sin agente: sale por la nueva, que sí tiene bot.
  assert.equal(lineaSinAgente(chat("v"), [linea("v", false, false), linea("n", true, true)]), null);
  // Sin línea, vale la conexión de siempre del área.
  const deSiempre = linea("s", true, false, claveMetaDelArea("civil"));
  assert.equal(lineaSinAgente(chat(null), [deSiempre]), deSiempre);
  assert.equal(lineaSinAgente(chat(null), [linea("otra", true, false)]), null);
  assert.equal(lineaSinAgente(chat(null), []), null);
});

const ahora = new Date("2026-12-26T15:00:00Z");
const leer = (value: Record<string, unknown>) => parseAutomationPause({ value: { outbound_automations_paused: false, ...value } });

test("lineas-07: se anota cuándo empezó la pausa y, al reanudar, el tramo", () => {
  const inicio = historialDePausas(leer({ ai_replies_paused: false }), true, new Date("2026-12-26T10:00:00Z"));
  assert.deepEqual(inicio, { ai_paused_since: "2026-12-26T10:00:00.000Z", ai_pause_windows: [] });
  // Cambiar los envíos en el medio no corre el comienzo.
  const medio = historialDePausas(leer({ ai_replies_paused: true, since: "2026-12-26T12:00:00Z", ...inicio }), true, ahora);
  assert.equal(medio.ai_paused_since, inicio.ai_paused_since);
  const fin = historialDePausas(leer({ ai_replies_paused: true, ...medio }), false, ahora);
  assert.deepEqual(fin.ai_pause_windows, [{ desde: inicio.ai_paused_since, hasta: ahora.toISOString() }]);
  assert.equal(fin.ai_paused_since, null);
  assert.equal(escritoEnPausa(fin.ai_pause_windows, "2026-12-26T11:00:00Z"), true);
  assert.equal(escritoEnPausa(fin.ai_pause_windows, "2026-12-26T09:59:00Z"), false);
  assert.equal(escritoEnPausa(fin.ai_pause_windows, "2026-12-26T15:01:00Z"), false);
});

test("lineas-07: una pausa de antes del cambio usa el último cambio anotado, y los tramos vencidos se descartan", () => {
  const vieja = historialDePausas(leer({ ai_replies_paused: true, since: "2026-12-26T12:00:00Z" }), false, ahora);
  assert.deepEqual(vieja.ai_pause_windows, [{ desde: "2026-12-26T12:00:00Z", hasta: ahora.toISOString() }]);
  const despues = historialDePausas(leer({ ai_replies_paused: false, ...vieja }), false, new Date(ahora.getTime() + 24 * 3600_000));
  assert.deepEqual(despues.ai_pause_windows, []);
  // Sin saber desde cuándo, no se inventa un tramo.
  assert.deepEqual(historialDePausas(leer({ ai_replies_paused: true }), false, ahora).ai_pause_windows, []);
});

test("un audio sin transcribir queda esperando solo si no hay una pregunta legible antes ni una respuesta después", () => {
  const m = (direction: string, message_type: string, body: string) => ({ direction, message_type, body, created_at: "2026-12-26T12:00:00Z" });
  const audio = m("entrante", "audio", "[Audio]");
  const respuesta = m("saliente", "text", "Hola");
  assert.equal(esperaSinPoderLeerse([audio, respuesta]), audio);
  assert.equal(esperaSinPoderLeerse([m("entrante", "sticker", "[Sticker]"), audio]), audio);
  assert.equal(esperaSinPoderLeerse([audio, m("entrante", "text", "Tuve un accidente")]), null);
  assert.equal(esperaSinPoderLeerse([respuesta, audio]), null);
  assert.equal(esperaSinPoderLeerse([m("entrante", "unsupported", "[Mensaje no compatible]"), respuesta]), null);
});

test("revisión 26/12: el presupuesto que salió solo no contesta el audio que quedó esperando", () => {
  const audio = { direction: "entrante", body: "[Audio]", message_type: "audio", created_at: "2026-12-26T14:00:00Z" } as any;
  const presupuesto = (al_escribir: boolean) => ({ direction: "saliente", body: "Presupuesto", message_type: "document", created_at: "2026-12-26T14:01:00Z", al_escribir }) as any;
  assert.equal(esperaSinPoderLeerse([presupuesto(true), audio]), audio);
  assert.equal(esperaSinPoderLeerse([presupuesto(false), audio]), null);
});
