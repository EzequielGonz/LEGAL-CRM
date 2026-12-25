/**
 * Etapa 1A (25/12) · RESC-1, RESC-2 y RESC-4: el turno vacío deja el motivo, y el único reintento que falla
 * pasa el chat a una persona en ese momento. Sin datos personales: ids y nombres inventados.
 */
import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { runAgentTurn, usarModeloAgente } from "@/lib/ai-agent/agent";
import { rescatable, rescatarTurnosPerdidos } from "@/lib/ai-agent/rescate";
import { FallaDeBase } from "@/lib/base/resultado";
import { findLineByPhoneNumberId } from "@/lib/profiles";
import { RUBRO_IDS } from "@/lib/rubros";
import { fetchFalso } from "./soporte/base-falsa";

const hace = new Date(Date.now() - 5 * 60_000).toISOString();
const contacto = { id: "c1", full_name: "Persona Prueba", rubro_id: RUBRO_IDS.coberturas_medicas, area: "coberturas_medicas" };

function preparar(t: TestContext) {
  t.mock.method(console, "error", () => {});
  t.mock.method(console, "warn", () => {});
  usarModeloAgente(async () => ({ parts: [], motivoVacio: "fin: MAX_TOKENS" }));
  t.after(() => usarModeloAgente(null));
  return fetchFalso(t, [
    { tabla: "system_settings", metodo: "GET", cuando: (p) => p.url.search.includes("automation_pause"), filas: { value: { ai_replies_paused: false, outbound_automations_paused: false } } },
    { tabla: "conversations", metodo: "GET", filas: { id: "conv", area: "coberturas_medicas", ai_enabled: true, contact_id: "c1", contacts: contacto } },
    { tabla: "contacts", metodo: "GET", filas: contacto },
    { tabla: "opportunities", filas: { id: "op1", contact_id: "c1", conversation_id: "conv", rubro_id: contacto.rubro_id, capture_state: "sin_captar", attention: "ia" } },
    { tabla: "ai_agents", metodo: "GET", filas: { id: "a1", area: "coberturas_medicas", active: true, system_prompt: "x" } },
    { tabla: "messages", metodo: "GET", filas: [{ id: "m1", direction: "entrante", sender_type: "contacto", body: "Hola", created_at: hace }] },
    { tabla: "agent_turn_logs", metodo: "HEAD", conteo: 1 },
    { tabla: "rubros", metodo: "GET", filas: { id: RUBRO_IDS.coberturas_medicas, slug: "coberturas_medicas", brand_name: "Marca Prueba", agent_presentation_name: "Asistente" } },
  ], { externo: () => new Response("{}", { status: 500 }) }).pedidos;
}
const registro = (pedidos: ReturnType<typeof preparar>) => JSON.stringify(pedidos.filter((p) => p.tabla === "agent_turn_logs" && p.metodo === "POST").map((p) => p.cuerpo));
// Se apaga pidiendo el permiso del aviso final: la misma función de la base pausa el chat (ver bot-falla-y-rescate.int.test.ts).
const apagoElBot = (pedidos: ReturnType<typeof preparar>) => pedidos.some((p) => p.url.pathname.endsWith("/rpc/grant_ai_final_ack") && (p.cuerpo as any)?.p_status === "requiere_atencion_humana");

test("RESC-2: la primera falla deja el motivo del proveedor en el registro y no deriva", async (t) => {
  const pedidos = preparar(t);
  await assert.rejects(runAgentTurn("conv"), /respuesta vacía.*MAX_TOKENS/);
  assert.match(registro(pedidos), /falla_modelo.*MAX_TOKENS/);
  assert.equal(apagoElBot(pedidos), false);
});

test("RESC-4: si falla el único reintento, pasa a una persona aunque sea la primera falla registrada", async (t) => {
  const pedidos = preparar(t);
  await assert.rejects(runAgentTurn("conv", { desdeRescate: true }), /respuesta vacía/);
  assert.equal(apagoElBot(pedidos), true);
  assert.match(JSON.stringify(pedidos.map((p) => p.cuerpo)), /El bot no pudo responder este mensaje\. Contestá vos/);
});

test("RESC-4: un audio se rescata solo si ya está pasado a texto", () => {
  assert.equal(rescatable({ message_type: "audio", audio_texto_estado: "hecha" }), true);
  assert.equal(rescatable({ message_type: "audio", audio_texto_estado: "error" }), false);
  assert.equal(rescatable({ message_type: "audio" }), false);
  assert.equal(rescatable({ message_type: "image" }), false);
  assert.equal(rescatable({ message_type: null }), true);
});

test("RESC-4: si no se pudo buscar qué rescatar, avisa en vez de informar cero", async (t) => {
  t.mock.method(console, "error", () => {});
  fetchFalso(t, [{ tabla: "messages", metodo: "GET", falla: { code: "XX000" } }]);
  await assert.rejects(rescatarTurnosPerdidos());
});

test("Identidad dudosa: si no se pudieron leer las líneas, lanza (503 y reintento) en vez de decir «línea sin asignar»", async (t) => {
  fetchFalso(t, [{ tabla: "profile_lines", metodo: "GET", falla: { code: "57014" } }]);
  await assert.rejects(findLineByPhoneNumberId("11"), FallaDeBase);
});
