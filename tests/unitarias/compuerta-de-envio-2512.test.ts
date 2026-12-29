/**
 * Compuerta única de envío (25/12, tanda 4): una lectura que falla no es «detenido» ni «tope», y nunca cambia la línea
 * por la que sale el mensaje. No se envía, y quien llama lo deja para reintentar. Datos inventados.
 */
import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { ejecutarCitaTareasVencidas } from "@/lib/citas";
import { AdjuntoSinCanalError, AutomaticSendBlockedError, bloqueoReintentable, sendOutboundMessage } from "@/lib/messaging";
import { salidaDeConversacion } from "@/lib/wasender/proveedor";
import { FallaDeBase } from "@/lib/base/resultado";
import { clienteFalso, falla, fetchFalso, type PedidoFalso, type ReglaFetch } from "./soporte/base-falsa";

const EN_HORARIO = new Date("2026-12-22T15:00:00Z"); // martes al mediodía
const chat = (canal = "whatsapp") => ({
  id: "conv-1",
  area: "marketing",
  contact_id: "contacto-1",
  line_id: null,
  ai_enabled: true,
  contacts: { phone: "5491100000000", full_name: "Persona de prueba", contact_identities: [{ channel_type: canal, external_user_id: "id-externo" }] },
  channels: { type: canal },
  profile_lines: null,
});
const ultimoEntrante = (p: PedidoFalso) => p.url.searchParams.get("direction") === "eq.entrante";
const mensajeDeQr = { direction: "entrante", created_at: EN_HORARIO.toISOString(), metadata: { proveedor: "wasender", wasender_line_id: "linea-qr" } };

function conBase(t: TestContext, reglas: ReglaFetch[]) {
  t.mock.method(console, "error", () => {});
  t.mock.method(console, "warn", () => {});
  const externos: PedidoFalso[] = [];
  const sinPausa = { tabla: "system_settings", filas: [{ value: { ai_replies_paused: false, outbound_automations_paused: false } }] };
  const { pedidos } = fetchFalso(t, [...reglas, sinPausa, { tabla: "conversations", metodo: "GET", filas: [chat()] }, { tabla: "rpc/claim_ai_send", filas: "ok" }, { tabla: "rpc/contact_detention", filas: [] }], {
    entorno: { WHATSAPP_MARKETING_PHONE_NUMBER_ID: "000000000000", WHATSAPP_MARKETING_ACCESS_TOKEN: "valor-de-prueba" },
    externo: (p) => {
      externos.push(p);
      return Response.json({ messages: [{ id: "wamid.prueba" }] });
    },
  });
  return { pedidos, externos };
}
const automatico = (origin: "respuesta_entrante" | "recuperacion") => sendOutboundMessage({ conversationId: "conv-1", senderType: "agente_ia", body: "Hola", origin, clock: () => EN_HORARIO });
const motivo = (esperado: string) => (e: unknown) => e instanceof AutomaticSendBlockedError && e.reason === esperado;

test("la línea del chat: una lectura fallida no se resuelve por Meta; se reintenta una vez y después lanza", async (t) => {
  t.mock.method(console, "error", () => {});
  await assert.rejects(salidaDeConversacion("conv-1", clienteFalso([{ tabla: "messages", responde: falla() }])), FallaDeBase);
  const unCorte = clienteFalso([{ tabla: "messages", responde: falla(), veces: 1 }, { tabla: "messages", responde: { data: mensajeDeQr } }]);
  assert.deepEqual(await salidaDeConversacion("conv-1", unCorte), { proveedor: "wasender", lineaId: "linea-qr" });
  // Tampoco si falla la lectura de la línea que reemplaza a la de Meta.
  await assert.rejects(salidaDeConversacion("conv-1", clienteFalso([{ tabla: "conversations", responde: falla() }])), FallaDeBase);
});

test("si no se pudo leer la línea, no sale nada: ni lo automático ni lo escrito a mano, y el chat no se toma", async (t) => {
  const { pedidos, externos } = conBase(t, [{ tabla: "messages", metodo: "GET", falla: {} }]);
  await assert.rejects(automatico("respuesta_entrante"), motivo("sin_verificar"));
  await assert.rejects(sendOutboundMessage({ conversationId: "conv-1", senderType: "admin", body: "Hola" }), /No se pudo comprobar por qué línea/);
  assert.equal(externos.length, 0);
  assert.equal(pedidos.filter((p) => p.tabla?.startsWith("rpc/claim_")).length, 0, "no toma el chat ni gasta el permiso");
});

test("una detención que no se pudo leer no es «detenido»", async (t) => {
  const { externos } = conBase(t, [{ tabla: "rpc/contact_detention", falla: {} }]);
  await assert.rejects(automatico("respuesta_entrante"), motivo("sin_verificar"));
  await assert.rejects(automatico("recuperacion"), motivo("sin_verificar"));
  assert.equal(externos.length, 0);
});

test("una detención que sí está frena como siempre", async (t) => {
  const detenido = { detention_id: "det-1", motive: "enojo", minor_reported: false, hard_block: false };
  const { externos } = conBase(t, [{ tabla: "rpc/contact_detention", filas: [detenido] }]);
  await assert.rejects(automatico("recuperacion"), motivo("contacto_detenido"));
  assert.equal(externos.length, 0);
  // La respuesta a quien volvió a escribir sí sale (24/10).
  await automatico("respuesta_entrante");
  assert.equal(externos.length, 1);
});

test("un tope que no se pudo contar no es «tope»", async (t) => {
  const { externos } = conBase(t, [{ tabla: "messages", metodo: "HEAD", falla: {} }]);
  await assert.rejects(automatico("recuperacion"), motivo("sin_verificar"));
  assert.equal(externos.length, 0);
});

test("solo se reintenta lo que seguro no salió por una falla de la base", () => {
  for (const r of ["sin_verificar", "error_compuerta"]) assert.equal(bloqueoReintentable(new AutomaticSendBlockedError(r)), true, r);
  for (const r of ["contacto_detenido", "tope_por_contacto", "chat_pausado", "fuera_de_horario"]) assert.equal(bloqueoReintentable(new AutomaticSendBlockedError(r)), false, r);
  assert.equal(bloqueoReintentable(new Error("falló el envío")), false);
});

test("un adjunto en Instagram se rechaza antes de tomar el chat", async (t) => {
  const { pedidos, externos } = conBase(t, [{ tabla: "conversations", metodo: "GET", filas: [chat("instagram")] }]);
  const media = { kind: "image" as const, link: "https://prueba.invalid/foto.jpg", path: "conv-1/foto.jpg" };
  await assert.rejects(sendOutboundMessage({ conversationId: "conv-1", senderType: "admin", body: "", media }), AdjuntoSinCanalError);
  assert.equal(pedidos.filter((p) => p.tabla === "rpc/claim_manual_send").length, 0);
  assert.equal(externos.length, 0);
});

test("citas: si la compuerta no pudo leer, el recordatorio queda programado y no cancelado", async (t) => {
  let lecturasDeDetencion = 0;
  const enUnaHora = new Date(EN_HORARIO.getTime() + 50 * 60_000).toISOString();
  const { pedidos, externos } = conBase(t, [
    { tabla: "cita_tareas", metodo: "GET", filas: [{ id: "tarea-1", kind: "recordatorio_1h", origin: "recordatorio_cita", status: "programada", appointment_id: "cita-1", conversation_id: "conv-1", scheduled_at: EN_HORARIO.toISOString() }] },
    { tabla: "cita_tareas", metodo: "PATCH", cuando: (p) => p.url.searchParams.get("status") === "eq.enviando", filas: [] },
    { tabla: "cita_tareas", metodo: "PATCH", filas: [{ id: "tarea-1" }] },
    { tabla: "appointments", metodo: "GET", filas: [{ id: "cita-1", kind: "llamada", status: "confirmada", area: "marketing", starts_at: enUnaHora, conversation_id: "conv-1", opportunity_id: null, llamada_estado: "confirmado" }] },
    { tabla: "messages", metodo: "GET", cuando: ultimoEntrante, filas: [{ direction: "entrante", created_at: EN_HORARIO.toISOString(), metadata: null }] },
    // La primera lectura (la de la tarea) sale bien; la que hace la compuerta justo antes de enviar, no.
    { tabla: "rpc/contact_detention", cuando: () => ++lecturasDeDetencion === 2, falla: {} },
  ]);
  const r = await ejecutarCitaTareasVencidas({ now: EN_HORARIO });
  assert.equal(externos.length, 0);
  assert.equal(r[0]?.action, "reprogramada", JSON.stringify(r));
  const estados = pedidos.filter((p) => p.tabla === "cita_tareas" && p.metodo === "PATCH").map((p) => (p.cuerpo as { status?: string }).status);
  assert.ok(!estados.includes("cancelada") && estados.at(-1) === "programada", JSON.stringify(estados));
});
