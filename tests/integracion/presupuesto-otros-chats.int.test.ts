// Presupuesto con la charla en otra red, y reservas cruzadas con un aviso en duda o un «no» (26/12). Contra PostgREST y Postgres de prueba.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { RedSimulada, SIN_PAUSA, crearContacto, crearConversacion, db, esperarApi, fijarPausa, sql, telefonoFicticio } from "./soporte/entorno";
import { AVISO_EN_DUDA, entregarPresupuesto, entregarPresupuestoPendiente, enviarPresupuestosProgramados, reprogramarPresupuesto, retenerPresupuestoPorRechazo, retenidoPorRechazo, TEXTO_EN_DUDA } from "@/lib/marketing/presupuestos";
import { handleInboundMessage } from "@/lib/inbound";
import { ensureOpportunity } from "@/lib/opportunities";
import { RUBRO_IDS } from "@/lib/rubros";
import { cifrar } from "@/lib/wasender/cifrado";

process.env.WHATSAPP_MARKETING_PHONE_NUMBER_ID = "100000000000003";
process.env.WHATSAPP_MARKETING_ACCESS_TOKEN = "token-de-prueba";
process.env.WASENDER_HABILITADO = "true";
process.env.WASENDER_CLAVE_CIFRADO = "clave-de-cifrado-solo-de-prueba";
(process.env as Record<string, string>).NODE_ENV = "test"; // sin el desfase al azar de Wasender
let red: RedSimulada;
let porQr = 0;
/** Mira cada pedido antes de que salga. Lo que devuelva se responde en su lugar. */
let alPedir: ((url: string, o: any) => Promise<Response | void> | Response | void) | null = null;
before(async () => {
  red = new RedSimulada();
  const base = globalThis.fetch;
  globalThis.fetch = (async (i: any, o: any) => {
    const url = String(i?.url ?? i);
    const respuesta = await alPedir?.(url, o);
    if (respuesta) return respuesta;
    if (url.includes("/storage/v1/object/sign/")) return Response.json({ signedURL: "/object/sign/x?token=prueba" });
    if (url.includes("www.wasenderapi.com")) {
      if (!url.includes("on-whatsapp")) porQr++;
      return Response.json({ success: true, data: { exists: true, msgId: 123456, status: "in_progress" } });
    }
    return base(i, o);
  }) as typeof fetch;
  await esperarApi();
  await fijarPausa(SIN_PAUSA);
  sql(`insert into public.channels (area, type, label) values ('marketing', 'instagram', 'Instagram de prueba') on conflict (area, type) do nothing`);
  sql(`insert into public.whatsapp_templates (waba_id, meta_template_id, name, language, category, status, components, body_text) values ('200000000000099', 'm-listo', 'mkt_presupuesto_listo', 'es_AR', 'UTILITY', 'APPROVED', '[]', 'x') on conflict do nothing`);
});
after(() => red.restaurar());

const hace = (horas: number) => new Date(Date.now() - horas * 3_600_000).toISOString();
const TOMADO = () => ({ ai_enabled: false, status: "requiere_atencion_humana", human_takeover_at: new Date().toISOString() });
const PAUSADO = () => ({ ...TOMADO(), human_takeover_at: null });
const LATIDO = new Date("2026-12-22T14:00:00.000Z");
const cambiar = async (id: string, cambios: Record<string, unknown>) => assert.equal((await db().from("conversations").update(cambios).eq("id", id)).error, null);
const cambiarPresupuesto = async (id: string, cambios: Record<string, unknown>) => assert.equal((await db().from("marketing_budgets").update(cambios).eq("id", id)).error, null);
const escribio = async (conv: string, body: string, horas: number, metadata: Record<string, unknown> = {}) =>
  assert.equal((await db().from("messages").insert({ conversation_id: conv, sender_type: "prospecto", direction: "entrante", body, metadata, created_at: hace(horas) })).error, null);
const presupuestoDe = async (id: string) => (await db().from("marketing_budgets").select("*").eq("id", id).single()).data as any;
const vencerReserva = (id: string) => sql(`update public.marketing_budgets set envio_reservado_at = envio_reservado_at - interval '20 minutes' where id = '${id}'`);
const tipos = (phone: string) => red.enviosA(phone).map((e) => e.type);

/** Charla y pedido por Instagram. `wa`: cómo está su hilo de WhatsApp y hace cuántas horas escribió ahí; sin eso, no tiene. */
async function porInstagram(ig: Record<string, unknown>, wa?: { estado?: Record<string, unknown>; horas: number }) {
  const c = await crearContacto({ area: "marketing", rubroId: RUBRO_IDS.marketing });
  const hiloWa = wa ? await crearConversacion(c.id, { area: "marketing" }) : null;
  if (hiloWa && wa) {
    await cambiar(hiloWa, wa.estado ?? { ai_enabled: true });
    await escribio(hiloWa, "Hola", wa.horas);
  }
  const hiloIg = await crearConversacion(c.id, { area: "marketing", type: "instagram" });
  await cambiar(hiloIg, ig);
  await escribio(hiloIg, "Me interesa, pasame presupuesto", 1);
  await ensureOpportunity({ contactId: c.id, conversationId: hiloIg });
  return { ...c, ig: hiloIg, wa: hiloWa, budget: await conPresupuesto(c.id, hiloIg) };
}
async function conPresupuesto(contactId: string, conv: string) {
  const b = await db().from("marketing_budgets").insert({ contact_id: contactId, conversation_id: conv, detalle_pedido: "x", estado: "listo", archivo_path: "x/1.pdf", archivo_nombre: "p.pdf", listo_at: new Date().toISOString() }).select("id").single();
  assert.equal(b.error, null);
  return (b.data as any).id as string;
}
/** Todo por WhatsApp; escribió hace `horas`. */
async function porWhatsApp(horas: number) {
  const c = await crearContacto({ area: "marketing", rubroId: RUBRO_IDS.marketing });
  const conv = await crearConversacion(c.id, { area: "marketing" });
  await escribio(conv, "Hola", horas);
  await ensureOpportunity({ contactId: c.id, conversationId: conv });
  return { ...c, conv, budget: await conPresupuesto(c.id, conv) };
}
/** Sus chats: [red, asistente encendido, con hora de toma]. */
const chats = async (contactId: string) =>
  ((await db().from("conversations").select("ai_enabled, human_takeover_at, channels(type)").eq("contact_id", contactId)).data as any[])
    .map((c) => [c.channels.type, c.ai_enabled, !!c.human_takeover_at])
    .sort();
const documentosEn = async (conv: string) => (await db().from("messages").select("id").eq("conversation_id", conv).eq("message_type", "document")).data!.length;

/* ───────────── 1. Una persona tiene el chat de la otra red ───────────── */

test("tomado en Instagram y sin hilo de WhatsApp: el hilo nace apagado y sigue apagado cuando contesta y sale el documento", async () => {
  const k = await porInstagram(TOMADO());
  assert.equal((await reprogramarPresupuesto(k.budget, "ahora")).estado, "aviso_enviado");
  assert.deepEqual(await chats(k.id), [["instagram", false, true], ["whatsapp", false, false]]);
  await handleInboundMessage({ area: "marketing", channelType: "whatsapp", externalUserId: k.phone, phone: k.phone, body: "¿Cuánto tarda?", externalMessageId: `wamid.${Math.random()}` });
  assert.deepEqual(tipos(k.phone), ["template", "document"]);
  assert.deepEqual(await chats(k.id), [["instagram", false, true], ["whatsapp", false, false]]);
});
test("tomado en Instagram con WhatsApp en manos del asistente (o en pausa simple): el documento sale y sigue la persona", async () => {
  for (const estado of [{ ai_enabled: true }, { ai_enabled: true, human_takeover_at: hace(90) }, PAUSADO()]) {
    const k = await porInstagram(TOMADO(), { estado, horas: 3 });
    const r = await reprogramarPresupuesto(k.budget, "ahora");
    assert.deepEqual([r.estado, r.sigueElAsistente], ["enviado", false]);
    assert.match(r.detalle, /El chat sigue con vos/);
    assert.deepEqual(await chats(k.id), [["instagram", false, true], ["whatsapp", false, false]]);
  }
});
test("lo toman en Instagram mientras sale el documento por WhatsApp: el asistente no se enciende", async () => {
  const k = await porInstagram({ ai_enabled: true }, { estado: PAUSADO(), horas: 3 });
  red.alRecibirEnvio = async () => assert.equal((await db().rpc("claim_manual_send", { p_conversation: k.ig })).error, null);
  try { assert.equal((await reprogramarPresupuesto(k.budget, "ahora")).sigueElAsistente, false); } finally { red.alRecibirEnvio = null; }
  assert.deepEqual(await chats(k.id), [["instagram", false, true], ["whatsapp", false, false]]);
});
test("una hora vieja con el asistente encendido no es una toma: WhatsApp sigue con el asistente, y el hilo nuevo nace encendido", async () => {
  const vieja = { ai_enabled: true, human_takeover_at: hace(90) };
  const k = await porInstagram(vieja, { estado: PAUSADO(), horas: 3 });
  assert.equal((await reprogramarPresupuesto(k.budget, "ahora")).sigueElAsistente, true);
  assert.deepEqual(await chats(k.id), [["instagram", true, true], ["whatsapp", true, false]]);
  const nuevo = await porInstagram(vieja);
  await reprogramarPresupuesto(nuevo.budget, "ahora");
  assert.deepEqual(await chats(nuevo.id), [["instagram", true, true], ["whatsapp", true, false]]);
});
test("pidió una persona en Instagram: el hilo de WhatsApp nace apagado, y uno que ya estaba se apaga al salir el documento", async () => {
  for (const wa of [undefined, { horas: 3 }]) {
    const k = await porInstagram(PAUSADO(), wa);
    sql(`update public.opportunities set attention_state = 'requiere_humano', attention_reason = 'pide_persona' where contact_id = '${k.id}'`);
    await reprogramarPresupuesto(k.budget, "ahora");
    assert.deepEqual(tipos(k.phone), [wa ? "document" : "template"]);
    assert.deepEqual(await chats(k.id), [["instagram", false, false], ["whatsapp", false, false]]);
  }
});
test("una toma vieja de Instagram no saca al asistente de WhatsApp si ahí escribió después", async () => {
  const k = await porInstagram({ ...TOMADO(), human_takeover_at: hace(24 * 60) }, { horas: 3 });
  assert.equal((await reprogramarPresupuesto(k.budget, "ahora")).sigueElAsistente, true);
  assert.deepEqual(await chats(k.id), [["instagram", false, true], ["whatsapp", true, false]]);
});
test("había pedido una persona y el chat ya se devolvió al asistente: el hilo de WhatsApp nace encendido", async () => {
  const k = await porInstagram({ ai_enabled: true });
  sql(`update public.opportunities set attention_state = 'requiere_humano', attention_reason = 'pide_persona' where contact_id = '${k.id}'`);
  await reprogramarPresupuesto(k.budget, "ahora");
  assert.deepEqual(await chats(k.id), [["instagram", true, false], ["whatsapp", true, false]]);
});
test("lo que escribió recién por Instagram también cuenta: una crisis sin anotar no enciende WhatsApp", async () => {
  const k = await porInstagram({ ai_enabled: true }, { estado: PAUSADO(), horas: 3 });
  await escribio(k.ig, "me quiero matar", 0);
  assert.equal((await reprogramarPresupuesto(k.budget, "ahora")).sigueElAsistente, false);
  assert.deepEqual(await chats(k.id), [["instagram", true, false], ["whatsapp", false, false]]);
});
test("si no se puede leer quién tiene sus chats, no se enciende y el hilo nuevo nace apagado", async () => {
  for (const wa of [{ estado: PAUSADO(), horas: 3 }, undefined]) {
    const k = await porInstagram({ ai_enabled: true }, wa);
    alPedir = (url, o) => ((o?.method ?? "GET") === "GET" && url.includes("/conversations?") && url.includes("human_takeover_at") ? Response.json({ message: "falla de prueba", code: "XX000" }, { status: 500 }) : undefined);
    try { await reprogramarPresupuesto(k.budget, "ahora"); } finally { alPedir = null; }
    assert.deepEqual(await chats(k.id), [["instagram", true, false], ["whatsapp", false, false]]);
  }
});

/* ───────────── 2. Un aviso en duda no se confunde con el documento ───────────── */

test("aviso en duda y después se corta mandando el documento: no sale dos veces y queda en duda", async () => {
  const k = await porWhatsApp(72);
  red.responder(k.phone, { red: "tiempo_vencido" });
  await assert.rejects(reprogramarPresupuesto(k.budget, "ahora"), (e: Error) => e.message === AVISO_EN_DUDA);
  await escribio(k.conv, "¿Y el presupuesto?", 0);
  let llego!: () => void;
  const recibido = new Promise<void>((ok) => (llego = ok));
  red.alRecibirEnvio = () => { llego(); return new Promise<void>(() => {}); }; // Meta lo recibió y el servidor no siguió nunca
  void entregarPresupuesto(k.conv).catch(() => {});
  await recibido;
  red.alRecibirEnvio = null;
  assert.equal((await presupuestoDe(k.budget)).programado_error, null, "la marca del aviso se quitó al reservar");
  vencerReserva(k.budget);
  await enviarPresupuestosProgramados(LATIDO);
  await entregarPresupuesto(k.conv).catch(() => null);
  assert.deepEqual(tipos(k.phone), ["template", "document"]);
  const b = await presupuestoDe(k.budget);
  assert.deepEqual([b.estado, b.programado_error, !!b.envio_reservado_at], ["listo", TEXTO_EN_DUDA, true]);
});
test("aviso en duda, el documento sale y no se puede guardar «enviado»: después se marca solo, sin mandarlo otra vez", async () => {
  const k = await porWhatsApp(0);
  await cambiarPresupuesto(k.budget, { programado_error: AVISO_EN_DUDA, plantilla_pendiente: true });
  alPedir = (_url, o) => (String(o?.body ?? "").includes('"estado":"enviado"') ? Response.json({ message: "falla de prueba", code: "XX000" }, { status: 500 }) : undefined);
  try { await entregarPresupuesto(k.conv); } finally { alPedir = null; }
  vencerReserva(k.budget);
  sql(`update public.messages set created_at = created_at - interval '20 minutes' where conversation_id = '${k.conv}' and message_type = 'document'`);
  await entregarPresupuesto(k.conv).catch(() => null);
  assert.deepEqual(tipos(k.phone), ["document"]);
  assert.equal((await presupuestoDe(k.budget)).estado, "enviado");
});
test("aviso en duda y Meta rechaza el documento: seguro que no salió, y el aviso sigue en duda", async () => {
  const k = await porWhatsApp(0);
  await cambiarPresupuesto(k.budget, { programado_error: AVISO_EN_DUDA, plantilla_pendiente: true });
  red.responder(k.phone, { status: 400, body: { error: { message: "x", code: 131000 } } });
  await assert.rejects(entregarPresupuesto(k.conv));
  const b = await presupuestoDe(k.budget);
  assert.deepEqual([b.envio_reservado_at, b.programado_error], [null, AVISO_EN_DUDA]);
});

/* ───────────── 3. Escribe por Instagram con un presupuesto esperando ───────────── */

test("escribe por Instagram con la ventana de WhatsApp cerrada: no sale nada por cada mensaje y sigue pendiente; al escribir por WhatsApp, sale", async () => {
  for (const wa of [{ horas: 120 }, undefined]) {
    const k = await porInstagram({ ai_enabled: true }, wa);
    await cambiarPresupuesto(k.budget, { envio_programado_at: "2027-03-01T13:30:00.000Z" });
    for (let i = 0; i < 2; i++) assert.deepEqual(await entregarPresupuesto(k.ig), { entregado: false, sigueElAsistente: null });
    assert.deepEqual([tipos(k.phone), await documentosEn(k.ig)], [[], 0]);
    const b = await presupuestoDe(k.budget);
    assert.deepEqual([b.estado, b.envio_reservado_at, b.programado_procesado_at], ["listo", null, null], "sigue para su hora");
    await handleInboundMessage({ area: "marketing", channelType: "whatsapp", externalUserId: k.phone, phone: k.phone, body: "Dale", externalMessageId: `wamid.${Math.random()}` });
    assert.deepEqual([tipos(k.phone), (await presupuestoDe(k.budget)).estado], [["document"], "enviado"]);
  }
});
test("escribe por Instagram con la ventana de WhatsApp abierta: queda en el hilo de WhatsApp y la respuesta habla del chat donde escribió", async () => {
  for (const [ig, sigue] of [[PAUSADO(), true], [{ ai_enabled: true }, true], [TOMADO(), false]] as const) {
    const k = await porInstagram(ig, { estado: PAUSADO(), horas: 3 });
    assert.equal(await entregarPresupuestoPendiente(k.ig), sigue);
    assert.deepEqual([tipos(k.phone), await documentosEn(k.wa!), await documentosEn(k.ig)], [["document"], 1, 0]);
    assert.deepEqual((await chats(k.id)).map((c) => c[1]), [sigue, sigue], "la base dice lo mismo en los dos chats");
  }
});
test("escribe por Instagram y su WhatsApp va por QR: no hay ventana, sale por esa línea", async () => {
  const linea = sql(
    `insert into public.wasender_lineas (rubro_id, area, nombre, telefono, estado, habilitada, api_key_cifrada) values ('${RUBRO_IDS.marketing}', 'marketing', 'PRUEBA presupuesto', '+${telefonoFicticio()}', 'connected', true, '${cifrar("llave-de-prueba")}') returning id`
  ).split("\n")[0];
  const k = await porInstagram({ ai_enabled: true }, { horas: 120 });
  await escribio(k.wa!, "Hola", 100, { proveedor: "wasender", wasender_line_id: linea });
  assert.deepEqual(await entregarPresupuesto(k.ig), { entregado: true, sigueElAsistente: true });
  assert.deepEqual([porQr, tipos(k.phone), await documentosEn(k.wa!)], [1, [], 1]);
});
test("escribe por Instagram y no dejó teléfono: no sale nada ni falla", async () => {
  const k = await porInstagram({ ai_enabled: true });
  sql(`update public.contacts set phone = null where id = '${k.id}'`);
  assert.deepEqual(await entregarPresupuesto(k.ig), { entregado: false, sigueElAsistente: null });
});

/* ───────────── 6. Un «no» que llega entre la lectura y la reserva ───────────── */

/** El «no» llega justo antes de la escritura que toma la reserva. */
function contestaQueNoAlReservar(contactId: string) {
  alPedir = async (url, o) => {
    if (o?.method !== "PATCH" || !url.includes("/marketing_budgets?") || !/"envio_reservado_at":"/.test(String(o.body))) return;
    alPedir = null;
    assert.equal(await retenerPresupuestoPorRechazo(contactId, "No le interesa"), true);
  };
}
test("un «no» justo antes de reservar frena el documento que salía solo, y no vuelve a su hora", async () => {
  const k = await porWhatsApp(1);
  await cambiarPresupuesto(k.budget, { envio_programado_at: "2026-12-22T13:30:00.000Z" });
  contestaQueNoAlReservar(k.id);
  try { assert.deepEqual(await entregarPresupuesto(k.conv), { entregado: false, sigueElAsistente: null }); } finally { alPedir = null; }
  await enviarPresupuestosProgramados(LATIDO);
  const b = await presupuestoDe(k.budget);
  assert.deepEqual([tipos(k.phone), b.estado, b.envio_reservado_at, !!b.programado_procesado_at], [[], "listo", null, true]);
  assert.match(b.programado_error, /^la persona contestó que no/);
});
test("un «no» justo antes de reservar el aviso programado: no sale la plantilla ni, después, el documento", async () => {
  const k = await porWhatsApp(72);
  await cambiarPresupuesto(k.budget, { envio_programado_at: "2026-12-22T13:30:00.000Z" });
  contestaQueNoAlReservar(k.id);
  try { assert.equal((await enviarPresupuestosProgramados(LATIDO)).enviados, 0); } finally { alPedir = null; }
  await escribio(k.conv, "Hola", 0);
  await entregarPresupuesto(k.conv);
  assert.deepEqual(tipos(k.phone), []);
  assert.ok(retenidoPorRechazo(await presupuestoDe(k.budget)));
});
test("lo mandás vos y el «no» llega justo antes: sale igual y el «no» queda anotado; tras un aviso, el documento ya no sale solo", async () => {
  const abierta = await porWhatsApp(1);
  contestaQueNoAlReservar(abierta.id);
  try { assert.equal((await reprogramarPresupuesto(abierta.budget, "ahora")).estado, "enviado"); } finally { alPedir = null; }
  assert.deepEqual(tipos(abierta.phone), ["document"]);
  assert.ok(retenidoPorRechazo(await presupuestoDe(abierta.budget)));

  const cerrada = await porWhatsApp(72);
  contestaQueNoAlReservar(cerrada.id);
  try { assert.equal((await reprogramarPresupuesto(cerrada.budget, "ahora")).estado, "aviso_enviado"); } finally { alPedir = null; }
  await escribio(cerrada.conv, "Hola", 0);
  await entregarPresupuesto(cerrada.conv);
  assert.deepEqual(tipos(cerrada.phone), ["template"]);
  assert.ok(retenidoPorRechazo(await presupuestoDe(cerrada.budget)));
});
