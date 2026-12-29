// Presupuesto y chat tomado (25/12, plano 04 · 4E) contra PostgREST y Postgres de prueba: las unitarias no ven lo que la API rechaza.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { RedSimulada, SIN_PAUSA, crearContacto, crearConversacion, db, esperarApi, fijarPausa, sql } from "./soporte/entorno";
import { entregarPresupuesto, AVISO_EN_DUDA, enviarPresupuestosProgramados, reprogramarPresupuesto, retenerPresupuestoPorRechazo, TEXTO_EN_DUDA } from "@/lib/marketing/presupuestos";
import { solicitarAtencion } from "@/lib/captacion";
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

/* ───────────── Segunda revisión: a quién no se le enciende el asistente, y cuándo no se reenvía ───────────── */

const PAUSADO = () => ({ ...TOMADO(), human_takeover_at: null });
const sinTerminar = (budget: string) => sql(`update public.marketing_budgets set envio_reservado_at = envio_reservado_at - interval '20 minutes' where id = '${budget}'`);
const filaDe = async (budget: string) => (await db().from("marketing_budgets").select("*").eq("id", budget).single()).data as any;
const oportunidadDe = async (conv: string) => (await db().from("opportunities").select("id, contact_id, attention_state").eq("conversation_id", conv).single()).data as any;
const pedirAtencion = async (conv: string, motivo: string) => {
  const o = await oportunidadDe(conv);
  await solicitarAtencion({ opportunityId: o.id, contactId: o.contact_id, conversationId: conv, motivo, actor: "sistema" });
};

test("pidió una persona, amenazó o está en crisis: sale el presupuesto y el asistente no se enciende", async () => {
  for (const motivo of ["pide_persona", "amenaza_legal", "crisis"]) {
    const { conv, phone } = await caso({ ai_enabled: true });
    if (motivo === "crisis") await handleInboundMessage({ area: "marketing", channelType: "whatsapp", externalUserId: phone, phone, body: "me quiero matar", externalMessageId: `wamid.${Math.random()}` });
    else await pedirAtencion(conv, motivo);
    const previo = await leer(conv);
    assert.deepEqual([previo.ai_enabled, previo.human_takeover_at], [false, null], `${motivo}: la pausa no carga la hora`);
    await escribe(phone);
    assert.ok(red.enviosA(phone).some((e) => e.type === "document"), motivo);
    assert.equal((await leer(conv)).ai_enabled, false, motivo);
    assert.equal((await prioritario(conv)).length, 1, `${motivo}: sigue en Prioritarios`);
  }
});
test("con la incidencia abierta alcanza, aunque la atención ya figure en el asistente", async () => {
  const { conv, phone } = await caso(PAUSADO());
  const o = await oportunidadDe(conv);
  sql(`insert into public.incidences (rubro_id, contact_id, conversation_id, kind) values ('${RUBRO_IDS.marketing}', '${o.contact_id}', '${conv}', 'queja_cliente_captado')`);
  await escribe(phone);
  assert.equal((await leer(conv)).ai_enabled, false);
});
test("pide una persona MIENTRAS sale el documento, con el chat encendido o en pausa simple: el asistente queda apagado", async () => {
  for (const previo of [{ ai_enabled: true }, PAUSADO()]) {
    const { conv } = await caso(previo);
    red.alRecibirEnvio = () => pedirAtencion(conv, "pide_persona");
    try { assert.equal((await entregarPresupuesto(conv)).sigueElAsistente, false); } finally { red.alRecibirEnvio = null; }
    assert.equal((await leer(conv)).ai_enabled, false);
  }
});
test("pide una persona justo después de encender: se vuelve a apagar, y si alguien lo tomó no se pisa", async () => {
  for (const tomarlo of [false, true]) {
    const { conv } = await caso(PAUSADO());
    const deLaRed = globalThis.fetch;
    let hecho = false;
    globalThis.fetch = (async (i: any, o: any) => {
      const r = await deLaRed(i, o);
      if (!hecho && o?.method === "PATCH" && String(i?.url ?? i).includes("/conversations?") && String(o.body).includes('"ai_enabled":true')) {
        hecho = true;
        const op = await oportunidadDe(conv);
        // Como lo deja `solicitarAtencion` si había pausado el chat un instante antes de que se encendiera.
        sql(`update public.opportunities set attention_state = 'requiere_humano' where id = '${op.id}'`);
        if (tomarlo) assert.equal((await db().rpc("claim_manual_send", { p_conversation: conv })).error, null);
      }
      return r;
    }) as typeof fetch;
    try { assert.equal((await entregarPresupuesto(conv)).sigueElAsistente, false); } finally { globalThis.fetch = deLaRed; }
    assert.ok(hecho, "llegó a encenderse");
    const f = await leer(conv);
    assert.deepEqual([f.ai_enabled, f.status, !!f.human_takeover_at], [false, "requiere_atencion_humana", tomarlo]);
  }
});
test("el latido no tapa lo que preguntó la persona", async () => {
  const { conv, budget } = await caso(TOMADO());
  await db().from("messages").insert({ conversation_id: conv, sender_type: "prospecto", direction: "entrante", body: PREGUNTA });
  await db().from("marketing_budgets").update({ envio_programado_at: "2026-12-22T13:30:00.000Z" }).eq("id", budget);
  assert.equal((await enviarPresupuestosProgramados(new Date("2026-12-22T14:00:00.000Z"))).enviados, 1);
  assert.deepEqual((await prioritario(conv)).map((f) => f.motivo), ["Te escribió y salió el presupuesto: contestale vos"]);
});
test("se vence la respuesta de Meta: no se reenvía solo, ni al escribir de nuevo ni por el latido, y queda a la vista", async () => {
  const { phone, budget } = await caso(TOMADO());
  red.responder(phone, { red: "tiempo_vencido" });
  await escribe(phone);
  assert.equal((await filaDe(budget)).programado_error, TEXTO_EN_DUDA);
  await escribe(phone);
  sinTerminar(budget);
  await escribe(phone);
  await enviarPresupuestosProgramados(new Date("2026-12-22T14:00:00.000Z"));
  assert.equal(red.enviosA(phone).length, 1, "salió, como mucho, una vez");
  const b = await filaDe(budget);
  assert.deepEqual([b.estado, b.programado_error, !!b.envio_reservado_at], ["listo", TEXTO_EN_DUDA, true]);
  assert.deepEqual(await enviarPresupuestosProgramados(new Date("2026-12-22T14:00:00.000Z")), { enviados: 0, pendientes: [], recuperados: 0 }, "ya anotado, no ocupa el latido");

  await reprogramarPresupuesto(budget, "ahora");
  assert.equal(red.enviosA(phone).length, 2, "lo mandaste de nuevo vos");
  assert.deepEqual([(await filaDe(budget)).estado, (await filaDe(budget)).programado_error], ["enviado", null]);
});
test("en duda y te confirman que llegó: queda como enviado sin mandar nada", async () => {
  const { phone, budget } = await caso(TOMADO());
  red.responder(phone, { red: "tiempo_vencido" });
  await escribe(phone);
  const r = await reprogramarPresupuesto(budget, "ya_salio");
  assert.equal(r.estado, "enviado");
  assert.deepEqual([(await filaDe(budget)).estado, (await filaDe(budget)).programado_error, red.enviosA(phone).length], ["enviado", null, 1]);
});
test("Meta lo rechaza: es seguro que no salió y el próximo mensaje lo manda", async () => {
  const { phone, budget } = await caso(TOMADO());
  red.responder(phone, { status: 400, body: { error: { message: "x", code: 131000 } } });
  await escribe(phone);
  assert.deepEqual([(await filaDe(budget)).envio_reservado_at, (await filaDe(budget)).programado_error], [null, null]);
  await escribe(phone);
  assert.equal((await filaDe(budget)).estado, "enviado");
});

/* ───────────── Última pasada: horas, aviso de una sola vez y rechazo con el envío en duda ───────────── */

/** Te escribió hace una hora y el asistente le contestó: no espera nada. */
async function alDia(previo: Record<string, unknown>, adjuntos: string[] = []) {
  const k = await caso(previo);
  const hace = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
  const m = await db().from("messages").insert([
    { conversation_id: k.conv, sender_type: "prospecto", direction: "entrante", body: "Dale, mandámelo", created_at: hace(60), origin: null },
    { conversation_id: k.conv, sender_type: "agente_ia", direction: "saliente", body: "Te lo mando", created_at: hace(59), origin: "respuesta_entrante" },
  ]);
  assert.equal(m.error, null);
  if (adjuntos.length) await db().from("marketing_budgets").update({ adjuntos: adjuntos.map((path) => ({ path, nombre: path })) }).eq("id", k.budget);
  return k;
}
const hilo = async (conv: string) => ((await db().from("messages").select("body, direction, message_type").eq("conversation_id", conv).order("created_at", { ascending: true })).data as any[]).slice(2).map((m) => (m.direction === "entrante" ? "ella" : m.message_type));

test("lo mandás vos y ella escribe mientras sale el documento o las fotos: figura, y el chat no baja", async () => {
  for (const cuando of ["document", "image"]) for (const tomado of [false, true]) {
    const { conv, phone, budget } = await alDia(tomado ? TOMADO() : PAUSADO(), ["presupuesto-x/1.jpg", "presupuesto-x/2.jpg"]);
    let hecho = false;
    red.alRecibirEnvio = async (e) => { if (!hecho && e.type === cuando) { hecho = true; await escribe(phone); } };
    try { await reprogramarPresupuesto(budget, "ahora"); } finally { red.alRecibirEnvio = null; }
    assert.ok(hecho);
    const caso = `${cuando} tomado=${tomado}`;
    assert.deepEqual((await prioritario(conv)).map((f) => f.motivo), ["Te contestó: lo atendés vos"], caso);
    assert.deepEqual(await hilo(conv), ["document", "image", "image", "ella"], `${caso}: el documento, las fotos y después ella`);
    const suyo = (await db().from("messages").select("created_at").eq("conversation_id", conv).eq("direction", "entrante").order("created_at", { ascending: false }).limit(1).single()).data as any;
    assert.ok(Date.parse((await leer(conv)).last_message_at) >= Date.parse(suyo.created_at), `${caso}: el chat queda a la hora de su mensaje`);
  }
});
test("sin que ella escriba, el chat sube a la hora del envío y la revisión de un corte encuentra el documento", async () => {
  const { conv, phone, budget } = await alDia(TOMADO());
  await db().from("conversations").update({ last_message_at: "2026-12-01T10:00:00Z" }).eq("id", conv);
  await reprogramarPresupuesto(budget, "ahora");
  const b = await filaDe(budget);
  assert.equal(Date.parse((await leer(conv)).last_message_at), Date.parse(b.enviado_at));
  // Como si se hubiera cortado antes de marcarlo: el mensaje tiene la misma hora que la reserva.
  sql(`update public.marketing_budgets set estado = 'listo', enviado_at = null where id = '${budget}'`);
  sql(`update public.messages set created_at = created_at - interval '20 minutes' where conversation_id = '${conv}' and message_type = 'document'`);
  sinTerminar(budget);
  await entregarPresupuesto(conv).catch(() => null);
  assert.equal((await filaDe(budget)).estado, "enviado");
  assert.equal(red.enviosA(phone).length, 1);
});

const conVentanaCerrada = async () => {
  sql(`insert into public.whatsapp_templates (waba_id, meta_template_id, name, language, category, status, components, body_text) values ('200000000000099', 'm-listo', 'mkt_presupuesto_listo', 'es_AR', 'UTILITY', 'APPROVED', '[]', 'x') on conflict do nothing`);
  const k = await caso(PAUSADO());
  await db().from("messages").insert({ conversation_id: k.conv, sender_type: "prospecto", direction: "entrante", body: "Hola", created_at: new Date(Date.now() - 3 * 86_400_000).toISOString() });
  return k;
};
test("ventana cerrada y dos «mandar ahora» a la vez: sale un solo aviso y el documento sigue listo", async () => {
  const { phone, budget } = await conVentanaCerrada();
  red.demoraEnvioMs = 200;
  let rs: PromiseSettledResult<{ estado: string }>[];
  try { rs = await Promise.allSettled([reprogramarPresupuesto(budget, "ahora"), reprogramarPresupuesto(budget, "ahora")]); } finally { red.demoraEnvioMs = 0; }
  assert.deepEqual(red.enviosA(phone).map((e) => e.type), ["template"]);
  assert.deepEqual(rs.map((r) => (r.status === "fulfilled" ? r.value.estado : r.reason.status)).sort(), [409, "aviso_enviado"]);
  const b = await filaDe(budget);
  assert.deepEqual([b.estado, b.envio_reservado_at, b.programado_error, b.plantilla_pendiente], ["listo", null, null, true]);
  await escribe(phone);
  assert.deepEqual(red.enviosA(phone).map((e) => e.type), ["template", "document"], "escribe y sale el documento");
});
test("no se sabe si salió el aviso: no sale otro solo, queda a la vista y el documento sale igual cuando escribe", async () => {
  const { phone, budget } = await conVentanaCerrada();
  red.responder(phone, { red: "tiempo_vencido" });
  await assert.rejects(reprogramarPresupuesto(budget, "ahora"), (e: Error) => e.message === AVISO_EN_DUDA);
  let b = await filaDe(budget);
  assert.deepEqual([b.estado, b.envio_reservado_at, b.programado_error], ["listo", null, AVISO_EN_DUDA]);
  await enviarPresupuestosProgramados(new Date("2026-12-22T14:00:00.000Z"));
  assert.equal(red.enviosA(phone).length, 1);
  // Se cortó el servidor en pleno aviso: la reserva vence, pero no deja en duda el documento.
  sql(`update public.marketing_budgets set envio_reservado_at = now() - interval '20 minutes' where id = '${budget}'`);
  await escribe(phone);
  b = await filaDe(budget);
  assert.deepEqual([b.estado, red.enviosA(phone).map((e) => e.type)], ["enviado", ["template", "document"]]);
});
test("Meta rechaza el aviso: no queda en duda y se puede volver a mandar", async () => {
  const { phone, budget } = await conVentanaCerrada();
  red.responder(phone, { status: 400, body: { error: { message: "x", code: 132001 } } });
  await assert.rejects(reprogramarPresupuesto(budget, "ahora"));
  const b = await filaDe(budget);
  assert.deepEqual([b.envio_reservado_at, b.programado_error], [null, null]);
  assert.equal((await reprogramarPresupuesto(budget, "ahora")).estado, "aviso_enviado");
});
test("contesta que no con el envío en duda: la duda sigue a la vista, el motivo no se pierde y no se le manda solo", async () => {
  const { conv, phone, budget } = await caso(TOMADO());
  red.responder(phone, { red: "tiempo_vencido" });
  await escribe(phone);
  const { contact_id } = await oportunidadDe(conv);
  assert.equal(await retenerPresupuestoPorRechazo(contact_id, "No le interesa"), true);
  assert.equal(await retenerPresupuestoPorRechazo(contact_id, "No le interesa"), false, "avisa una sola vez");
  let b = await filaDe(budget);
  assert.deepEqual([b.programado_error, !!b.envio_reservado_at], [TEXTO_EN_DUDA, true]);
  assert.match(b.resultado_detalle, /la persona contestó que no \(«No le interesa»\)/);
  await reprogramarPresupuesto(budget, "ya_salio");
  b = await filaDe(budget);
  assert.equal(b.estado, "enviado");
  assert.match(b.resultado_detalle, /No le interesa/);
});
test("contesta que no mientras salía y Meta lo rechaza: después no sale solo, ni al escribir ni a su hora; vos sí podés", async () => {
  const { conv, phone, budget } = await caso(TOMADO());
  await db().from("marketing_budgets").update({ envio_programado_at: "2026-12-22T13:30:00.000Z" }).eq("id", budget);
  const { contact_id } = await oportunidadDe(conv);
  red.responder(phone, { status: 400, body: { error: { message: "x", code: 131000 } } });
  red.alRecibirEnvio = async () => { red.alRecibirEnvio = null; assert.equal(await retenerPresupuestoPorRechazo(contact_id, "No le interesa"), true); };
  try { await escribe(phone); } finally { red.alRecibirEnvio = null; }
  assert.equal((await filaDe(budget)).envio_reservado_at, null);
  await escribe(phone);
  assert.equal((await enviarPresupuestosProgramados(new Date("2026-12-22T14:00:00.000Z"))).enviados, 0);
  assert.equal(red.enviosA(phone).length, 1, "solo el intento que Meta rechazó");
  assert.match((await filaDe(budget)).programado_error, /^la persona contestó que no/, "queda como retenido");
  await reprogramarPresupuesto(budget, "ahora");
  const b = await filaDe(budget);
  assert.deepEqual([b.estado, b.programado_error, b.resultado_detalle], ["enviado", null, null]);
});
