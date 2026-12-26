/**
 * Etapa 1A (25/12) · Matriz de recepción contra PostgreSQL y PostgREST reales, de punta a punta por la ruta firmada:
 * doble fallo, acuse anticipado, repetido, fuera de orden, base que no contesta, lote repetido y regla de «posible
 * cliente». Datos inventados; Meta está simulado y la IA, en pausa: ninguna prueba manda nada.
 */
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { CON_PAUSA, RedSimulada, SIN_PAUSA, SUPABASE_URL, crearContacto, crearConversacion, db, esperarApi, fijarPausa, pedido, prepararSesionDePrueba, telefonoFicticio } from "./soporte/entorno";
import { EN_HORARIO, crearCampana, estadoDestinatarios } from "./soporte/campanas";
import { POST as whatsapp } from "@/app/api/webhooks/whatsapp/route";
import { POST as retenido } from "@/app/api/revision/retenidos/[id]/route";
import { POST as interruptor } from "@/app/api/conversations/[id]/toggle-ai/route";
import { sendOutboundMessage } from "@/lib/messaging";
import { tickCampaign } from "@/lib/campaigns";
import { applyDeliveryStatus } from "@/lib/delivery-status";
import { FILTRO_POSIBLE_CLIENTE, esPosibleCliente, filtroRetenidosDelPerfil, retenidoEsDelPerfil, tipoDeRetenido } from "@/lib/definiciones/retenidos";
import { RUBRO_IDS } from "@/lib/rubros";
import type { SlugPerfil } from "@/lib/marca";

const SECRETO = "secreto-de-firma-solo-para-pruebas";
const LINEA_CIVIL = "100000000000001";
let red: RedSimulada;
let secretoAnterior: string | undefined;

before(async () => {
  secretoAnterior = process.env.META_APP_SECRET;
  process.env.META_APP_SECRET = SECRETO;
  red = new RedSimulada();
  await esperarApi();
  await prepararSesionDePrueba();
  await fijarPausa(CON_PAUSA);
});
after(async () => {
  await fijarPausa(SIN_PAUSA);
  red.restaurar();
  if (secretoAnterior === undefined) delete process.env.META_APP_SECRET;
  else process.env.META_APP_SECRET = secretoAnterior;
});

async function ok<T>(p: PromiseLike<{ data: T; error: any }>): Promise<T> {
  const r = await p;
  assert.equal(r.error, null, r.error?.message);
  return r.data;
}

const nuevoId = () => `wamid.MATRIZ.${randomUUID()}`;
const ahora = (corrido = 0) => String(Math.floor(Date.now() / 1000) + corrido);
const lote = (value: object, linea = LINEA_CIVIL) => ({ object: "whatsapp_business_account", entry: [{ id: "cuenta", changes: [{ field: "messages", value: { metadata: { phone_number_id: linea }, ...value } }] }] });
const texto = (id: string, de: string, body = "Hola, necesito asesoramiento") => ({ contacts: [{ wa_id: de, profile: { name: "Persona Inventada" } }], messages: [{ id, from: de, timestamp: ahora(), type: "text", text: { body } }] });
const acuse = (id: string, status: string, timestamp = ahora(), extra: object = {}) => ({ statuses: [{ id, status, timestamp, recipient_id: "5491100000000", ...extra }] });

/** Manda un lote como lo manda Meta: cuerpo firmado, por la ruta pública. */
async function llega(cuerpo: object): Promise<number> {
  const raw = JSON.stringify(cuerpo);
  const firma = `sha256=${createHmac("sha256", SECRETO).update(raw).digest("hex")}`;
  return (await whatsapp(new Request("http://local/api/webhooks/whatsapp", { method: "POST", body: raw, headers: { "content-type": "application/json", "x-hub-signature-256": firma } }))).status;
}

/** Mientras corre `hacer`, la base no contesta los pedidos que coincidan. */
async function conBaseCaida<T>(coincide: (tabla: string, metodo: string) => boolean, hacer: () => Promise<T>): Promise<T> {
  const anterior = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    if (url.origin === SUPABASE_URL && coincide(url.pathname.split("/").pop()!, init?.method ?? "GET")) {
      return new Response(JSON.stringify({ code: "57014", message: "falla simulada" }), { status: 500, headers: { "content-type": "application/json" } });
    }
    return anterior(input, init);
  };
  try {
    return await hacer();
  } finally {
    globalThis.fetch = anterior;
  }
}

/** Corre algo que va a dejar errores esperados en el registro, sin ensuciar la salida. */
async function callado<T>(t: { mock: any }, hacer: () => Promise<T>): Promise<T> {
  const error = t.mock.method(console, "error", () => {});
  const warn = t.mock.method(console, "warn", () => {});
  try {
    return await hacer();
  } finally {
    error.mock.restore();
    warn.mock.restore();
  }
}

const mensajes = (id: string) => ok(db().from("messages").select("id, conversation_id, direction, delivery_status, delivery_error").eq("external_message_id", id));
const eventos = (id: string) => ok(db().from("message_status_events").select("status").eq("external_message_id", id).order("id"));
const retenidosCon = (molde: Record<string, unknown>) => ok(db().from("webhook_quarantine").select("id, reason, rubro_id, reviewed_at, reviewed_action, note, payload").contains("payload", molde).order("id"));
const conMensaje = (id: string) => ({ entry: [{ changes: [{ value: { messages: [{ id }] } }] }] });

test("1.1 doble fallo: la base no contesta dos veces, se pide el reintento y a la tercera queda un solo mensaje", async (t) => {
  const id = nuevoId();
  const cuerpo = lote(texto(id, telefonoFicticio()));
  await callado(t, async () => {
    assert.equal(await conBaseCaida(() => true, () => llega(cuerpo)), 503, "toda la base caída");
    assert.equal(await conBaseCaida((tabla, metodo) => metodo === "POST" && (tabla === "messages" || tabla === "webhook_quarantine"), () => llega(cuerpo)), 503, "ni el chat ni retenidos");
  });
  assert.equal((await mensajes(id))!.length, 0, "todavía no hay nada guardado, y no se dijo que sí");
  assert.equal(await llega(cuerpo), 200);
  assert.equal((await mensajes(id))!.length, 1);
  assert.equal(await llega(cuerpo), 200, "si Meta lo manda otra vez, no se repite");
  assert.equal((await mensajes(id))!.length, 1);
  assert.equal((await retenidosCon(conMensaje(id)))!.length, 0);
});

test("1.1 el mismo mensaje entregado tres veces a la vez entra una sola vez", async (t) => {
  const id = nuevoId();
  const cuerpo = lote(texto(id, telefonoFicticio()));
  const codigos = await callado(t, () => Promise.all([llega(cuerpo), llega(cuerpo), llega(cuerpo)]));
  assert.equal((await mensajes(id))!.length, 1, codigos.join(","));
});

test("un mensaje que falla no deja afuera a los que vienen atrás en el mismo lote", async (t) => {
  const [a, b] = [nuevoId(), nuevoId()];
  const [de1, de2] = [telefonoFicticio(), telefonoFicticio()];
  const cuerpo = lote({ messages: [...texto(a, de1).messages, ...texto(b, de2).messages] });
  let primero = true;
  const codigo = await callado(t, () => conBaseCaida((tabla, metodo) => (metodo === "POST" && tabla === "messages" && primero ? ((primero = false), true) : false), () => llega(cuerpo)));
  assert.equal(codigo, 200, "el que falló quedó en retenidos: no hace falta que lo repitan");
  assert.equal((await mensajes(b))!.length, 1);
  assert.equal((await mensajes(a))!.length, 0);
  const [r] = (await retenidosCon(conMensaje(a))) as any[];
  assert.equal(r.reviewed_at, null);
  assert.equal(r.rubro_id, RUBRO_IDS.juridico, "con su perfil");
});

test("reprocesar: lo que ya está en un chat se frena, y lo que no está entra una vez", async (t) => {
  const id = nuevoId();
  const cuerpo = lote(texto(id, telefonoFicticio()));
  await callado(t, () => conBaseCaida((tabla, metodo) => metodo === "POST" && tabla === "messages", () => llega(cuerpo)));
  const [r] = (await retenidosCon(conMensaje(id))) as any[];
  const reprocesar = () => retenido(pedido(`http://local/api/revision/retenidos/${r.id}`, { method: "POST", body: JSON.stringify({ accion: "reprocesar" }) }), { params: Promise.resolve({ id: String(r.id) }) });
  assert.equal(await callado(t, () => conBaseCaida((tabla, metodo) => tabla === "messages" && metodo === "GET", async () => (await reprocesar()).status)), 503, "si no se pudo comprobar, no se reprocesa");
  // Meta lo repite por su cuenta y entra al chat: el retenido ya no se puede reprocesar encima.
  assert.equal(await llega(cuerpo), 200);
  assert.equal((await reprocesar()).status, 409);
  assert.equal((await mensajes(id))!.length, 1);

  const otro = nuevoId();
  await callado(t, () => conBaseCaida((tabla, metodo) => metodo === "POST" && tabla === "messages", () => llega(lote(texto(otro, telefonoFicticio())))));
  const [o] = (await retenidosCon(conMensaje(otro))) as any[];
  const res = await retenido(pedido(`http://local/api/revision/retenidos/${o.id}`, { method: "POST", body: JSON.stringify({ accion: "reprocesar" }) }), { params: Promise.resolve({ id: String(o.id) }) });
  assert.equal(res.status, 200, JSON.stringify(await res.clone().json()));
  assert.equal((await mensajes(otro))!.length, 1);
  const despues = (await retenidosCon(conMensaje(otro))) as any[];
  assert.deepEqual(despues.map((x) => [x.id, x.reviewed_action]), [[o.id, "reprocesado"]], "no se retiene de nuevo");
});

test("lo que falló, quedó retenido y entró después en otra entrega deja de contarse como alguien esperando", async (t) => {
  const [a, b] = [nuevoId(), nuevoId()];
  const cuerpo = lote({ messages: [...texto(a, telefonoFicticio()).messages, ...texto(b, telefonoFicticio()).messages] });
  // «a» no se guarda pero queda retenido; «b» no se puede ni guardar ni retener: Meta tiene que repetir el lote.
  let retenidos = 0;
  const codigo = await callado(t, () => conBaseCaida((tabla, metodo) => metodo === "POST" && (tabla === "messages" || (tabla === "webhook_quarantine" && ++retenidos > 1)), () => llega(cuerpo)));
  assert.equal(codigo, 503);
  assert.equal(((await retenidosCon(conMensaje(a))) as any[])[0].reviewed_at, null);
  assert.equal(await llega(cuerpo), 200);
  assert.deepEqual([(await mensajes(a))!.length, (await mensajes(b))!.length], [1, 1]);
  const [r] = (await retenidosCon(conMensaje(a))) as any[];
  assert.ok(r.reviewed_at);
  assert.match(r.note, /entró en otra entrega/);
  assert.equal(r.reviewed_action, null, "no lo decidió una persona");
});

test("si leer las líneas falla por algo que no se arregla repitiendo, el mensaje entra por la conexión de siempre", async (t) => {
  const id = nuevoId();
  const anterior = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    if (url.origin === SUPABASE_URL && url.pathname.endsWith("/profile_lines")) return new Response(JSON.stringify({ code: "42501", message: "permission denied" }), { status: 403, headers: { "content-type": "application/json" } });
    return anterior(input, init);
  };
  try {
    assert.equal(await callado(t, () => llega(lote(texto(id, telefonoFicticio())))), 200);
  } finally {
    globalThis.fetch = anterior;
  }
  assert.equal((await mensajes(id))!.length, 1);
});

test("un lote repetido de una línea sin asignar queda pendiente una sola vez; uno distinto, aparte", async () => {
  const linea = `9${Date.now()}`;
  const [a, b] = [nuevoId(), nuevoId()];
  const uno = lote(texto(a, telefonoFicticio()), linea);
  for (let i = 0; i < 3; i++) assert.equal(await llega(uno), 200);
  assert.equal(await llega(lote(texto(b, telefonoFicticio()), linea)), 200);
  const filas = (await ok(db().from("webhook_quarantine").select("id, reviewed_at, note").eq("account_id", linea).order("id"))) as any[];
  assert.equal(filas.length, 4, "no se borra ninguno");
  assert.deepEqual(filas.map((f) => f.reviewed_at === null), [true, false, false, true]);
  assert.match(filas[1].note, new RegExp(`Repetido.*${filas[0].id}`));
});

test("1.2 acuse anticipado: llega antes de que el mensaje quede guardado y se aplica al darlo de alta", async () => {
  const c = await crearContacto({ area: "civil" });
  const conv = await crearConversacion(c.id, { area: "civil" });
  const id = nuevoId();
  red.responder(c.phone, { status: 200, body: { messages: [{ id }] } });
  red.alRecibirEnvio = async (e) => {
    if (e.to !== c.phone) return;
    assert.equal(await llega(lote(acuse(id, "delivered"))), 200);
    assert.equal((await mensajes(id))!.length, 0, "no inventa un mensaje");
  };
  try {
    await sendOutboundMessage({ conversationId: conv, senderType: "admin", body: "Hola, te escribo del estudio." });
  } finally {
    red.alRecibirEnvio = null;
  }
  const guardados = (await mensajes(id)) as any[];
  assert.deepEqual(guardados.map((m) => m.delivery_status), ["entregado"]);
  assert.equal((await eventos(id))!.length, 1, "no se anota de nuevo al reaplicar");
  assert.equal(red.enviosA(c.phone).length, 1, "no se manda otra vez");
});

test("1.2 en una campaña: el acuse anticipado llega al mensaje y al destinatario, y no se vuelve a mandar", async () => {
  await fijarPausa(SIN_PAUSA);
  try {
    const { campaignId, destinatarios } = await crearCampana("acuse anticipado", 2);
    const ids = destinatarios.map(() => nuevoId());
    destinatarios.forEach((d, i) => red.responder(d.phone, { status: 200, body: { messages: [{ id: ids[i] }] } }));
    red.alRecibirEnvio = async (e) => {
      const i = destinatarios.findIndex((d) => d.phone === e.to);
      if (i === 0) assert.equal(await llega(lote(acuse(ids[0], "read"))), 200);
      if (i === 1) assert.equal(await llega(lote(acuse(ids[1], "failed", ahora(), { errors: [{ code: 131026, title: "Message undeliverable" }] }))), 200);
    };
    try {
      for (let i = 0; i < 2; i++) assert.equal((await tickCampaign(campaignId, { now: EN_HORARIO })).action, "sent");
    } finally {
      red.alRecibirEnvio = null;
    }
    const estados = await estadoDestinatarios(campaignId);
    assert.deepEqual(destinatarios.map((d) => estados.get(d.ccId).status), ["leido", "fallo"]);
    assert.deepEqual([((await mensajes(ids[0])) as any[])[0].delivery_status, ((await mensajes(ids[1])) as any[])[0].delivery_status], ["leido", "fallido"]);
    assert.deepEqual(destinatarios.map((d) => red.enviosA(d.phone).length), [1, 1]);
  } finally {
    await fijarPausa(CON_PAUSA);
  }
});

test("un rechazo por la cuenta deja al destinatario a revisar; si después llega «leído», no se ofrece mandarlo otra vez", async () => {
  await fijarPausa(SIN_PAUSA);
  try {
    const { campaignId, destinatarios } = await crearCampana("leído después de fallido", 1);
    assert.equal((await tickCampaign(campaignId, { now: EN_HORARIO })).action, "sent");
    const estado = async () => (await estadoDestinatarios(campaignId)).get(destinatarios[0].ccId);
    const id = (await estado()).message_id;
    assert.equal(await llega(lote(acuse(id, "failed", ahora(), { errors: [{ code: 131042, title: "Business eligibility payment issue" }] }))), 200);
    assert.equal((await estado()).status, "revisar");
    assert.equal(await llega(lote(acuse(id, "read", ahora(1)))), 200);
    const final = await estado();
    assert.deepEqual([final.status, final.review_reason, final.error, final.send_uncertain], ["leido", null, null, false]);
  } finally {
    await fijarPausa(CON_PAUSA);
  }
});

test("acuse anticipado con la base cortada justo al guardar: se insiste y se aplica igual", async (t) => {
  const c = await crearContacto({ area: "civil" });
  const conv = await crearConversacion(c.id, { area: "civil" });
  const id = nuevoId();
  red.responder(c.phone, { status: 200, body: { messages: [{ id }] } });
  assert.equal(await llega(lote(acuse(id, "failed", ahora(), { errors: [{ code: 131026, title: "Message undeliverable" }] }))), 200);
  let cortes = 2;
  await callado(t, () => conBaseCaida((tabla, metodo) => tabla === "message_status_events" && metodo === "GET" && cortes-- > 0, () => sendOutboundMessage({ conversationId: conv, senderType: "admin", body: "Hola." })));
  assert.ok(cortes <= 0, "hubo cortes");
  assert.equal(((await mensajes(id)) as any[])[0].delivery_status, "fallido");
});

async function saliente() {
  const c = await crearContacto({ area: "civil" });
  const conv = await crearConversacion(c.id, { area: "civil" });
  const id = nuevoId();
  red.responder(c.phone, { status: 200, body: { messages: [{ id }] } });
  await sendOutboundMessage({ conversationId: conv, senderType: "admin", body: "Hola." });
  return { id, conv };
}
const entregaDe = async (id: string) => ((await mensajes(id)) as any[])[0].delivery_status;

test("1.3 el mismo acuse tres veces: un solo cambio y una sola anotación", async () => {
  const { id } = await saliente();
  const cuerpo = lote(acuse(id, "delivered"));
  for (let i = 0; i < 3; i++) assert.equal(await llega(cuerpo), 200);
  assert.equal(await entregaDe(id), "entregado");
  // La línea por QR manda el mismo aviso con otra hora: tampoco se anota de nuevo.
  await applyDeliveryStatus(acuse(id, "delivered", ahora(30)).statuses[0]);
  assert.deepEqual((await eventos(id))!.map((e: any) => e.status), ["entregado"]);
});

test("1.4 fuera de orden y todos juntos: queda «leído»", async () => {
  const uno = await saliente();
  for (const s of ["read", "delivered", "sent", "failed"]) assert.equal(await llega(lote(acuse(uno.id, s))), 200);
  assert.equal(await entregaDe(uno.id), "leido");
  for (let i = 0; i < 8; i++) {
    const otro = await saliente();
    assert.deepEqual(await Promise.all(["delivered", "read", "sent", "delivered"].map((s, j) => llega(lote(acuse(otro.id, s, ahora(j)))))), [200, 200, 200, 200]);
    assert.equal(await entregaDe(otro.id), "leido");
  }
});

test("acuse bloqueado: si la base no contesta al aplicarlo se pide el reintento, y después queda bien y una sola vez", async (t) => {
  for (const [tabla, metodo] of [["message_status_events", "POST"], ["messages", "GET"], ["messages", "PATCH"], ["campaign_contacts", "PATCH"]]) {
    const { id } = await saliente();
    const cuerpo = lote(acuse(id, "read"));
    assert.equal(await callado(t, () => conBaseCaida((x, m) => x === tabla && m === metodo, () => llega(cuerpo))), 503, `${metodo} ${tabla}`);
    assert.equal(await llega(cuerpo), 200);
    assert.equal(await entregaDe(id), "leido");
    assert.equal((await eventos(id))!.length, 1);
    assert.equal((await retenidosCon({ entry: [{ changes: [{ value: { statuses: [{ id }] } }] }] }))!.length, 0, "un acuse no es una persona esperando");
  }
});

test("3.2 una persona toma el chat mientras llega el acuse: quedan las dos cosas", async () => {
  const { id, conv } = await saliente();
  const tomar = () => interruptor(pedido(`http://local/api/conversations/${conv}/toggle-ai`, { method: "POST", body: JSON.stringify({ ai_enabled: false, perfil: "juridico" }) }), { params: Promise.resolve({ id: conv }) });
  const [tomado, codigo] = await Promise.all([tomar(), llega(lote(acuse(id, "read")))]);
  assert.deepEqual([tomado.status, codigo], [200, 200]);
  assert.equal(await entregaDe(id), "leido");
  const chat = (await ok(db().from("conversations").select("ai_enabled, status, human_takeover_at").eq("id", conv).single())) as any;
  assert.equal(chat.ai_enabled, false);
  assert.ok(chat.human_takeover_at);
});

test("«posible cliente»: la base cuenta lo mismo que el código, para cada forma de retenido y cada perfil", async () => {
  const marca = `filtro-${randomUUID()}`;
  const wa = (value: unknown) => ({ entry: [{ id: "c", changes: [{ field: "messages", value }] }] });
  const formas: unknown[] = [
    wa({ messages: [{ id: "1", text: { body: 'con "comillas", comas y (paréntesis)' } }] }),
    wa({ messages: [{ id: "1" }], statuses: [{ id: "2" }] }),
    { entry: [...wa({ statuses: [{ id: "2" }] }).entry, ...wa({ messages: [{ id: "1" }] }).entry] },
    { entry: [{ messaging: [{ message: { mid: "m" } }] }] },
    { entry: [{ messaging: [{ postback: { title: "Quiero info" } }] }] },
    { entry: [{ messaging: [{ read: { watermark: 1 } }, { message: { mid: "m" } }] }] },
    wa({ statuses: [{ id: "2" }] }),
    wa({ messages: [], statuses: [{ id: "2" }] }),
    wa({ messages: null, statuses: [{ id: "2" }] }),
    wa({ event: "X" }),
    { entry: [{ messaging: [{ read: { watermark: 1 } }] }] },
    { entry: [{ messaging: [{ message: null }] }] },
    { entry: [null] },
    { entry: ["texto"] },
    { entry: "texto" },
    { entry: [] },
    {},
    [],
    "texto",
    7,
    { raw: "..." },
    { __recortado: true, extracto: "{" },
  ];
  const perfiles: (string | null)[] = [null, RUBRO_IDS.juridico, RUBRO_IDS.marketing, RUBRO_IDS.agencia_0km, RUBRO_IDS.coberturas_medicas];
  const filas = formas.flatMap((payload, i) => perfiles.map((rubro_id, j) => ({ source: "whatsapp", reason: "firma_invalida", account_id: marca, payload, rubro_id, detail: `${i}·${j}` })));
  await ok(db().from("webhook_quarantine").insert(filas as any));
  for (const slug of Object.keys(RUBRO_IDS) as SlugPerfil[]) {
    const f = filtroRetenidosDelPerfil(slug);
    const q = db().from("webhook_quarantine").select("detail").eq("account_id", marca).is("reviewed_at", null).or(FILTRO_POSIBLE_CLIENTE);
    const enLaBase = ((await ok(f.tipo === "eq" ? q.eq("rubro_id", f.valor) : q.or(f.valor))) as any[]).map((r) => r.detail).sort();
    const enElCodigo = filas.filter((r) => esPosibleCliente(tipoDeRetenido(r.payload)) && retenidoEsDelPerfil(r.rubro_id, slug)).map((r) => r.detail).sort();
    assert.ok(enElCodigo.length > 0);
    assert.deepEqual(enLaBase, enElCodigo, slug);
  }
  await ok(db().from("webhook_quarantine").update({ reviewed_at: new Date().toISOString(), note: "Prueba terminada." }).eq("account_id", marca));
});
