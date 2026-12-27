// Etapa 4 (26/12) — Lo que encontró la última revisión de los grupos de Chats, con la recepción real contra la base:
// un captado que pide la baja o no quiere la llamada, y la oportunidad que sigue a la persona a otro chat.
// Datos inventados; Meta y el modelo de IA, simulados.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { RedSimulada, SIN_PAUSA, crearContacto, crearConversacion, db, esperarApi, fijarPausa, pedido, prepararSesionDePrueba, sql } from "./soporte/entorno";
import { POST as moverCita } from "@/app/api/appointments/[id]/mover/route";
import { usarModeloAgente } from "@/lib/ai-agent/agent";
import { registrarCaptacion } from "@/lib/captacion";
import { leerCaptados, resumenDeCaptados } from "@/lib/chats/captados";
import { leerPrioritarios } from "@/lib/chats/prioritarios";
import { leerSeguimiento } from "@/lib/chats/seguimiento";
import { cambiarLlamada } from "@/lib/citas/llamada";
import { leerQuienesSiguenEnOtroChat } from "@/lib/cifras/formulario-web";
import { olvidarCifras } from "@/lib/cifras/memoria";
import { leerQuienesEsperan } from "@/lib/cifras/servidor";
import { liftDetention } from "@/lib/detention";
import { handleInboundMessage } from "@/lib/inbound";
import { ensureOpportunity } from "@/lib/opportunities";
import { RUBRO_IDS } from "@/lib/rubros";

const JURIDICO = RUBRO_IDS.juridico;
const hace = (horas: number) => new Date(Date.now() - horas * 3600_000).toISOString();
let red: RedSimulada;
let turnosDelBot = 0;
/** Todos los archivos comparten la base y corren en fila: el asistente y el horario quedan como estaban. */
let como24h = "false";

before(async () => {
  red = new RedSimulada();
  await esperarApi();
  await prepararSesionDePrueba();
  await fijarPausa(SIN_PAUSA);
  sql(`insert into public.ai_agents (area, display_name, system_prompt, active) values ('civil', 'Agente de prueba', 'Sos un asistente de prueba.', true) on conflict (area) do update set active = true`);
  como24h = sql(`select coalesce(inbound_24h_enabled, false) from public.rubros where id = '${JURIDICO}'`) === "t" ? "true" : "false";
  sql(`update public.rubros set brand_name = 'Estudio de Prueba', agent_presentation_name = 'Asistente de Prueba', inbound_24h_enabled = true where id = '${JURIDICO}'`);
  usarModeloAgente(async () => {
    turnosDelBot++;
    return { parts: [{ text: "Hola, ¿en qué te ayudo?" }] };
  });
});
after(() => {
  sql(`update public.ai_agents set active = false where area = 'civil'`);
  sql(`update public.rubros set inbound_24h_enabled = ${como24h} where id = '${JURIDICO}'`);
  usarModeloAgente(null);
  red.restaurar();
});

const mensaje = async (chat: string, horas: number, cambios: Record<string, unknown> = {}) => {
  const { error } = await db().from("messages").insert({ conversation_id: chat, sender_type: "prospecto", direction: "entrante", body: "Hola", created_at: hace(horas), ...cambios } as never);
  assert.equal(error, null);
};
const TUYO = { sender_type: "admin", direction: "saliente", origin: "atencion_humana", delivery_status: "entregado" };
const escribe = (phone: string, body: string) => handleInboundMessage({ area: "civil", channelType: "whatsapp", externalUserId: phone, phone, body, externalMessageId: `wamid.freno.${Math.random()}` });

// ------------------------------------------------------------------ baja y «no quiero la llamada»

/** Un captado con su llamada a confirmar, como lo deja la captación. */
async function captado() {
  const c = await crearContacto({ area: "civil", rubroId: JURIDICO });
  const chat = await crearConversacion(c.id, { area: "civil" });
  await mensaje(chat, 2, { body: "Dale, llamame" });
  const { id: opp } = await ensureOpportunity({ contactId: c.id, conversationId: chat });
  await registrarCaptacion({ opportunityId: opp, actor: "ia", aceptacion: true, evidencia: "Acepta el contacto del profesional" });
  return { contacto: c.id, telefono: c.phone, chat, opp, cita: sql(`select id from public.appointments where opportunity_id = '${opp}' and kind = 'llamada'`) };
}

/** Qué dice de esa persona cada grupo, y la cifra «sin derivar». */
async function queDice(contacto: string) {
  olvidarCifras();
  const suya = (l: { filas: { contactId: string | null }[] }) => l.filas.find((f) => f.contactId === contacto) as any;
  const [cap, pri, seg] = await Promise.all([leerCaptados("juridico"), leerPrioritarios("juridico"), leerSeguimiento("juridico")]);
  const c = suya(cap);
  return {
    captados: [c.motivo, c.tramo, c.accion?.texto ?? null, !!c.alerta],
    chat: c.conversationId,
    prioritarios: suya(pri)?.motivo ?? null,
    seguimiento: suya(seg)?.motivo ?? null,
    sinDerivar: resumenDeCaptados(cap.filas).sinDerivar,
    enElInicio: (await leerQuienesEsperan(JURIDICO, ["civil", "penal"])).captadosSinDerivar,
  };
}
const COMO_SIEMPRE = ["Día a confirmar", "Por derivar", "Derivar", false];
const CONFIRMADA = ["Día confirmado", "Por derivar", "Derivar", false];

test("un captado que pide que no le escriban: se dice en los tres grupos, sin «Derivar» y sin mover la cifra; al levantar la baja vuelve a lo normal", async () => {
  const p = await captado();
  const antes = await queDice(p.contacto);
  assert.deepEqual([antes.captados, antes.seguimiento], [COMO_SIEMPRE, "Llamada a confirmar"]);
  await escribe(p.telefono, "No me escriban más");
  const baja = await queDice(p.contacto);
  assert.deepEqual(baja.captados, ["Pidió que no le escriban", "Por derivar", null, true]);
  assert.equal(baja.chat, p.chat, "el chat se puede abrir igual");
  assert.equal(baja.prioritarios, "Captado: pidió que no le escriban");
  assert.equal(baja.seguimiento, "Llamada: pidió que no le escriban");
  assert.deepEqual([baja.sinDerivar, baja.enElInicio], [antes.sinDerivar, antes.sinDerivar]);

  await liftDetention(sql(`select id from public.contact_detentions where contact_id = '${p.contacto}' and status = 'vigente'`), "Pidió que lo volvamos a llamar");
  const levantada = await queDice(p.contacto);
  assert.deepEqual([levantada.captados, levantada.prioritarios, levantada.seguimiento], [COMO_SIEMPRE, "Captado: volvió a escribir", "Llamada a confirmar"]);
});

test("un captado que no quiere la llamada: se dice y se puede derivar; con un día nuevo, elegido por él o movido en Citas, vuelve a lo normal", async () => {
  const cambios: [string, (cita: string) => Promise<unknown>][] = [
    ["elige otro día", (citaId) => cambiarLlamada({ citaId, dia: 2, franja: "tarde", actor: "ia", motivo: "La persona eligió el día" })],
    ["movida en Citas", async (id) => {
      const d = new Date(Date.now() + 7 * 24 * 3600_000);
      while ([0, 6].includes(d.getUTCDay())) d.setUTCDate(d.getUTCDate() + 1);
      d.setUTCHours(15, 0, 0, 0);
      const r = await moverCita(pedido("http://local/x", { method: "POST", body: JSON.stringify({ starts_at: d.toISOString() }) }), { params: Promise.resolve({ id }) });
      assert.equal(r.status, 200, await r.clone().text());
    }],
  ];
  for (const [caso, cambiar] of cambios) {
    const p = await captado();
    await escribe(p.telefono, "Dejalo, no quiero la llamada");
    const no = await queDice(p.contacto);
    assert.deepEqual(no.captados, ["No quiere la llamada", "Por derivar", "Derivar", true], caso);
    assert.deepEqual([no.prioritarios, no.seguimiento], ["Captado: no quiere la llamada", "Llamada: dijo que no la quiere"], caso);
    await cambiar(p.cita);
    const despues = await queDice(p.contacto);
    assert.deepEqual([despues.captados, despues.prioritarios, despues.seguimiento], [CONFIRMADA, "Captado: volvió a escribir", "Llamada confirmada"], caso);
  }
});

test("si la baja o los avisos no se pueden leer, no se afirma nada: error o «sin leer», nunca la fila como si siguiera en pie", async () => {
  const deLaRed = globalThis.fetch;
  globalThis.fetch = (async (e: RequestInfo | URL, i?: RequestInit) =>
    /contact_detentions|opportunity_events/.test(decodeURIComponent(String(e))) ? new Response(JSON.stringify({ message: "falla de prueba" }), { status: 500 }) : deLaRed(e, i)) as typeof fetch;
  try {
    olvidarCifras();
    await assert.rejects(leerCaptados("juridico"));
    await assert.rejects(leerPrioritarios("juridico"));
    const s = await leerSeguimiento("juridico");
    assert.deepEqual([s.sinLeer, s.filas.filter((f) => f.clave.startsWith("cita:"))], [["Citas y llamadas"], []]);
  } finally {
    globalThis.fetch = deLaRed;
    olvidarCifras();
  }
});

// ------------------------------------------------------------------ la oportunidad sigue a la persona

/** Pidió una persona por Instagram: el chat quedó en pausa, o lo tomó alguien del equipo (`hora`). */
async function esperaPorInstagram(atencion: "requiere_humano" | "humano_en_curso" | "ia", hora: string | null) {
  const c = await crearContacto({ area: "civil", rubroId: JURIDICO });
  const instagram = await crearConversacion(c.id, { area: "civil", type: "instagram" });
  await mensaje(instagram, 3, { body: "Quiero hablar con una persona" });
  await ensureOpportunity({ contactId: c.id, conversationId: instagram });
  sql(`update public.opportunities set attention_state = '${atencion}', attention_reason = 'pide_persona', attention_category = 'comercial' where contact_id = '${c.id}'`);
  if (atencion !== "ia") sql(`update public.conversations set ai_enabled = false, status = 'requiere_atencion_humana', human_takeover_at = ${hora ? `'${hora}'` : "null"} where id = '${instagram}'`);
  return { contacto: c.id, telefono: c.phone, instagram };
}
const estadoDelChat = (chat: string) => sql(`select ai_enabled || '|' || status || '|' || coalesce((extract(epoch from human_takeover_at) * 1000)::bigint::text, '') from public.conversations where id = '${chat}'`);

test("pidió una persona por Instagram y escribe por WhatsApp: el chat nuevo queda con el asistente apagado y el bot no contesta", async () => {
  const toma = hace(1);
  for (const [atencion, hora] of [["requiere_humano", null], ["humano_en_curso", toma]] as const) {
    const p = await esperaPorInstagram(atencion, hora);
    turnosDelBot = 0;
    const { conversationId } = await escribe(p.telefono, "¿Hay alguien?");
    assert.equal(sql(`select conversation_id from public.opportunities where contact_id = '${p.contacto}'`), conversationId);
    // Una toma lleva su hora; una pausa por pedir una persona, no.
    assert.equal(estadoDelChat(conversationId!), `false|requiere_atencion_humana|${hora ? Date.parse(hora) : ""}`, atencion);
    assert.deepEqual([turnosDelBot, red.enviosA(p.telefono).length], [0, 0], atencion);
  }
  // Control: a quien no espera a nadie, o cuyo chat ya se devolvió al asistente, el asistente le contesta.
  for (const atencion of ["ia", "requiere_humano"] as const) {
    const libre = await esperaPorInstagram(atencion, null);
    sql(`update public.conversations set ai_enabled = true where id = '${libre.instagram}'`);
    const { conversationId } = await escribe(libre.telefono, "¿Hay alguien?");
    assert.match(estadoDelChat(conversationId!), /^true\|/, atencion);
    assert.equal(red.enviosA(libre.telefono).length, 1, atencion);
  }
});

test("quien recibe el mensaje se entera de que el asistente quedó apagado, también si no se pudo guardar la pausa", async () => {
  const p = await esperaPorInstagram("requiere_humano", null);
  const chat = await crearConversacion(p.contacto, { area: "civil" });
  await mensaje(chat, 0);
  const deLaRed = globalThis.fetch;
  globalThis.fetch = (async (e: RequestInfo | URL, i?: RequestInit) =>
    i?.method === "PATCH" && String(e).includes("/conversations?") ? new Response(JSON.stringify({ message: "falla de prueba" }), { status: 500 }) : deLaRed(e, i)) as typeof fetch;
  try {
    assert.equal((await ensureOpportunity({ contactId: p.contacto, conversationId: chat })).asistenteApagado, true);
  } finally {
    globalThis.fetch = deLaRed;
  }
  assert.equal(sql(`select conversation_id from public.opportunities where contact_id = '${p.contacto}'`), p.instagram, "sin la pausa no se mueve: se vuelve a intentar con el próximo mensaje");
  assert.equal((await ensureOpportunity({ contactId: p.contacto, conversationId: chat })).asistenteApagado, true);
  assert.equal((await ensureOpportunity({ contactId: p.contacto, conversationId: chat })).asistenteApagado, false, "ya estaba en ese chat: no la vuelve a pausar");
});

test("del formulario a un chat viejo sin un mensaje nuevo: sigue esperando desde el formulario y no sale de Prioritarios; cuando escribe, pasa", async () => {
  const c = await crearContacto({ area: "civil", rubroId: JURIDICO });
  const web = await crearConversacion(c.id, { area: "civil", type: "landing" });
  await mensaje(web, 20, { body: "Dejo mis datos, quiero que me contacten" });
  const chat = await crearConversacion(c.id, { area: "civil" });
  await mensaje(chat, 24 * 60);
  await mensaje(chat, 24 * 59, TUYO);
  await ensureOpportunity({ contactId: c.id, conversationId: web });
  const estado = () => sql(`select conversation_id || '|' || round(extract(epoch from now() - last_inbound_at) / 3600) || '|' || ultima_palabra from public.opportunities where contact_id = '${c.id}'`);
  sql(`update public.conversations set last_message_at = '${hace(24 * 59)}' where id = '${chat}'`);
  const fila = async () => {
    olvidarCifras();
    const f = (await leerPrioritarios("juridico")).filas.find((x) => x.contactId === c.id);
    return [f?.motivo, f?.conversationId];
  };
  const espera = [`${web}|20|persona`, ["Nadie le contestó", chat]];
  assert.deepEqual([estado(), await fila()], espera);
  await ensureOpportunity({ contactId: c.id, conversationId: chat, actor: "operador" });
  assert.deepEqual([estado(), await fila()], espera, "como cuando se mueve o se cancela una cita");
  await mensaje(chat, 1);
  await ensureOpportunity({ contactId: c.id, conversationId: chat });
  assert.deepEqual([estado(), await fila()], [`${chat}|1|persona`, ["Nadie le contestó", chat]]);
});

// ------------------------------------------------------------------ a quiénes se lee

test("quién sigue por otro chat: no se trae a quien tiene uno solo, y con dos sale igual, también entre redes", async () => {
  const con = async (...chats: [type: "instagram" | "facebook" | "whatsapp", horas: number][]) => {
    const c = await crearContacto({ area: "civil", rubroId: JURIDICO });
    const ids: string[] = [];
    for (const [type, horas] of chats) {
      const chat = await crearConversacion(c.id, { area: "civil", type });
      sql(`update public.conversations set last_message_at = now() where id = '${chat}'`);
      await mensaje(chat, horas);
      ids.push(chat);
    }
    sql(`update public.opportunities set conversation_id = '${ids[0]}', last_inbound_at = '${hace(chats[0][1])}' where contact_id = '${c.id}'`);
    return { contacto: c.id, ultimo: ids.at(-1)! };
  };
  const solos = [await con(["instagram", 5]), await con(["facebook", 5])];
  const dobles = [await con(["instagram", 5], ["whatsapp", 1]), await con(["instagram", 5], ["facebook", 1]), await con(["facebook", 5], ["instagram", 1])];
  // Con otra oportunidad abierta en el WhatsApp, la de Instagram se sigue corrigiendo.
  sql(`insert into public.opportunities (rubro_id, area, contact_id, conversation_id, capture_state) values ('${JURIDICO}', 'civil', '${dobles[0].contacto}', '${dobles[0].ultimo}', 'en_conversacion')`);

  const deLaRed = globalThis.fetch;
  let leido = "";
  globalThis.fetch = (async (e: RequestInfo | URL, i?: RequestInit) => {
    const r = await deLaRed(e, i);
    if (String(e).includes("/opportunities?")) leido += await r.clone().text();
    return r;
  }) as typeof fetch;
  try {
    olvidarCifras();
    const siguen = new Map((await leerQuienesSiguenEnOtroChat(JURIDICO)).map((f) => [f.contactId, f.chat.id]));
    for (const d of dobles) assert.equal(siguen.get(d.contacto), d.ultimo);
    for (const s of solos) assert.deepEqual([siguen.has(s.contacto), leido.includes(s.contacto)], [false, false]);
  } finally {
    globalThis.fetch = deLaRed;
  }
});
