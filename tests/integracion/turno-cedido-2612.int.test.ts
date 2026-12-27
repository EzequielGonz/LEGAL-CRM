/**
 * 26/12: la persona escribe dos veces y, mientras el bot piensa la primera respuesta, se pausa la IA. El primer turno se
 * anula («Llegó otro mensaje: lo responde el turno siguiente») y el segundo no llega a correr. Al reanudar, el rescate
 * contaba ese registro como un turno hecho y nadie le contestaba nunca. Datos inventados; Meta y el modelo, simulados.
 */
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { RedSimulada, CON_PAUSA, SIN_PAUSA, crearContacto, crearConversacion, esperarApi, fijarPausa, prepararSesionDePrueba, sql } from "./soporte/entorno";
import { usarModeloAgente } from "@/lib/ai-agent/agent";
import { rescatarTurnosPerdidos } from "@/lib/ai-agent/rescate";
import { handleInboundMessage } from "@/lib/inbound";
import { registrarDetencion } from "@/lib/captacion";
import { RUBRO_IDS } from "@/lib/rubros";

process.env.WHATSAPP_MARKETING_PHONE_NUMBER_ID = "100000000000003";
process.env.WHATSAPP_MARKETING_ACCESS_TOKEN = "token-de-prueba";

const MARKETING = RUBRO_IDS.marketing;
let red: RedSimulada;
let como24h = "false";
/** Lo que tarda el modelo: con esto se elige en qué momento cae la pausa. */
let pensando: Promise<void> = Promise.resolve();
let alPensar: () => void = () => {};

before(async () => {
  red = new RedSimulada();
  await esperarApi();
  await prepararSesionDePrueba();
  await fijarPausa(SIN_PAUSA);
  como24h = sql(`select coalesce(inbound_24h_enabled, false) from public.rubros where id = '${MARKETING}'`) === "t" ? "true" : "false";
  sql(`insert into public.ai_agents (area, display_name, system_prompt, active) values ('marketing', 'Agente de prueba', 'Sos un asistente de prueba.', true) on conflict (area) do update set active = true`);
  sql(`update public.rubros set brand_name = 'Marca de Prueba', agent_presentation_name = 'Asistente de Prueba', inbound_24h_enabled = true where id = '${MARKETING}'`);
  usarModeloAgente(async () => {
    alPensar();
    await pensando;
    return { parts: [{ text: "Tarda unos diez días y lo podés pagar en partes." }] };
  });
});
after(async () => {
  usarModeloAgente(null);
  sql(`update public.ai_agents set active = false where area = 'marketing'`);
  sql(`update public.rubros set inbound_24h_enabled = ${como24h} where id = '${MARKETING}'`);
  await fijarPausa(SIN_PAUSA);
  red.restaurar();
});

test("la IA se pausa mientras contesta y entra otro mensaje: al reanudar se contesta, una sola vez", async () => {
  // Lo que dejaron otras pruebas no compite por el lugar del rescate.
  sql(`update public.messages set created_at = created_at - interval '3 days'`);
  const c = await crearContacto({ area: "marketing", rubroId: MARKETING });
  const conv = await crearConversacion(c.id, { area: "marketing", aiEnabled: true });
  const phone = c.phone as string;
  const escribe = (body: string) => handleInboundMessage({ area: "marketing", channelType: "whatsapp", externalUserId: phone, phone, body, externalMessageId: `wamid.${Math.random()}` });
  const respuestas = () => red.enviosA(phone).filter((e) => e.type === "text").length;
  const latido = (minutos: number) => rescatarTurnosPerdidos({ maximo: 5, ahora: new Date(Date.now() + minutos * 60_000) });

  let seguir = () => {};
  pensando = new Promise<void>((r) => (seguir = r));
  const empezo = new Promise<void>((r) => (alPensar = r));
  const primero = escribe("Hola, ¿cuánto tarda?");
  await empezo;
  const desde = new Date().toISOString();
  await fijarPausa({ ...CON_PAUSA, ai_replies_paused: true });
  await escribe("¿Y las cuotas?");
  seguir();
  await primero;
  assert.equal(respuestas(), 0, "con la IA en pausa no sale nada");
  assert.match(sql(`select string_agg(resultado || ':' || error, ';') from public.agent_turn_logs where conversation_id = '${conv}'`), /^bloqueado:Llegó otro mensaje/);

  await fijarPausa({ ...SIN_PAUSA, ai_pause_windows: [{ desde, hasta: new Date().toISOString() }] } as any);
  await latido(3);
  assert.equal(respuestas(), 1, "se le contesta al reanudar");
  await latido(5);
  await latido(45);
  assert.equal(respuestas(), 1, "y no se repite");
});

/** Escribe, y mientras el bot piensa pasa lo que diga `medio` (con un segundo mensaje): el primer turno queda cedido. */
async function turnoCedido(phone: string, medio: (escribe: (body: string) => Promise<unknown>) => Promise<unknown>) {
  const escribe = (body: string) => handleInboundMessage({ area: "marketing", channelType: "whatsapp", externalUserId: phone, phone, body, externalMessageId: `wamid.${Math.random()}` });
  let seguir = () => {};
  pensando = new Promise<void>((r) => (seguir = r));
  const empezo = new Promise<void>((r) => (alPensar = r));
  const primero = escribe("Hola, ¿quién es?");
  await empezo;
  await medio(escribe);
  seguir();
  await primero;
  alPensar = () => {};
}
const enviados = (phone: string) => red.enviosA(phone).filter((e) => e.type === "text").length;

test("a quien ya estaba detenido y contesta «Esto es spam» mientras el bot piensa, el rescate no le escribe", async () => {
  sql(`update public.messages set created_at = created_at - interval '3 days'`);
  const c = await crearContacto({ area: "marketing", rubroId: MARKETING });
  const conv = await crearConversacion(c.id, { area: "marketing", aiEnabled: true });
  await registrarDetencion({ contactId: c.id, motivo: "no_contacto", actor: "operador", nota: "Prueba" });
  sql(`update public.contact_detentions set created_at = now() - interval '2 days' where contact_id = '${c.id}'`);
  sql(`update public.conversations set ai_enabled = true where id = '${conv}'`);
  const phone = c.phone as string;
  await turnoCedido(phone, (escribe) => escribe("Esto es spam"));
  assert.match(sql(`select string_agg(resultado || ':' || error, ';') from public.agent_turn_logs where conversation_id = '${conv}'`), /^bloqueado:Llegó otro mensaje/);
  const antes = enviados(phone);
  await rescatarTurnosPerdidos({ maximo: 5, ahora: new Date(Date.now() + 3 * 60_000) });
  assert.equal(enviados(phone), antes);
});

test("un turno cedido que ya había usado herramientas no se repite: queda para una persona", async () => {
  sql(`update public.messages set created_at = created_at - interval '3 days'`);
  const c = await crearContacto({ area: "marketing", rubroId: MARKETING });
  const conv = await crearConversacion(c.id, { area: "marketing", aiEnabled: true });
  const phone = c.phone as string;
  const desde = new Date().toISOString();
  await turnoCedido(phone, async (escribe) => {
    await fijarPausa({ ...CON_PAUSA, ai_replies_paused: true });
    await escribe("Gracias");
  });
  sql(`update public.agent_turn_logs set herramientas = '{programar_fase2}' where conversation_id = '${conv}'`);
  await fijarPausa({ ...SIN_PAUSA, ai_pause_windows: [{ desde, hasta: new Date().toISOString() }] } as any);
  await rescatarTurnosPerdidos({ maximo: 5, ahora: new Date(Date.now() + 3 * 60_000) });
  assert.equal(enviados(phone), 0);
  // Control: el mismo turno sin herramientas sí se contesta.
  sql(`update public.agent_turn_logs set herramientas = '{}' where conversation_id = '${conv}'; update public.conversations set turn_rescue_at = null where id = '${conv}'`);
  await rescatarTurnosPerdidos({ maximo: 5, ahora: new Date(Date.now() + 3 * 60_000) });
  assert.equal(enviados(phone), 1);
});
