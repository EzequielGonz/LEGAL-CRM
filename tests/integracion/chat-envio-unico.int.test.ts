// Etapa 4 · lote 4D (plano 04 · 3.7): un mensaje escrito a mano no sale dos veces. Meta está simulada: se cuentan los
// envíos que recibe. La base es la de pruebas, con la 0734 aplicada desde docs/ejecucion-plan-2512/migraciones.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

import { RedSimulada, SIN_PAUSA, crearContacto, crearConversacion, db, esperarApi, fijarPausa, pedido, prepararSesionDePrueba, sql } from "./soporte/entorno";
import { GET as leer, POST as responder } from "@/app/api/conversations/[id]/messages/route";
import { POST as pedirSubida } from "@/app/api/conversations/[id]/subida/route";
import { RESERVA_VIGENTE_MS } from "@/lib/chat/envio-unico";

let red: RedSimulada;
before(async () => {
  process.env.WHATSAPP_MARKETING_PHONE_NUMBER_ID = "100000000000003";
  process.env.WHATSAPP_MARKETING_ACCESS_TOKEN = "token-de-prueba";
  red = new RedSimulada();
  await esperarApi();
  await prepararSesionDePrueba();
  await fijarPausa(SIN_PAUSA);
});
after(() => red.restaurar());

/** Un chat con la ventana abierta (o cerrada) y el asistente encendido. */
async function chat({ area = "civil", horas = 0, type }: { area?: string; horas?: number; type?: string } = {}) {
  const c = await crearContacto({ area });
  const id = await crearConversacion(c.id, { area, aiEnabled: true, type });
  const { error } = await db().from("messages").insert({ conversation_id: id, sender_type: "prospecto", direction: "entrante", body: "Hola", created_at: new Date(Date.now() - horas * 3_600_000).toISOString() });
  if (error) throw new Error(`No se pudo crear el mensaje de prueba: ${error.message}`);
  return { id, contacto: c.id, phone: c.phone };
}

async function mandar(id: string, clave: string | undefined, { body = "Hola, te escribo yo.", perfil = "juridico", adjunto }: { body?: string; perfil?: string; adjunto?: { path: string; nombre: string } } = {}) {
  const res = await responder(pedido("http://local/api", { method: "POST", body: JSON.stringify({ body, perfil, clave, adjunto }) }), { params: Promise.resolve({ id }) });
  return { status: res.status, ...((await res.json()) as { ok?: boolean; code?: string; error?: string; aviso?: string }) };
}

async function filas(id: string) {
  const { data, error } = await db().from("chat_envios_manuales").select("estado, message_id, rubro_id").eq("conversation_id", id);
  if (error) throw new Error(error.message);
  return data as { estado: string; message_id: string | null; rubro_id: string }[];
}
const estados = async (id: string) => (await filas(id)).map((f) => f.estado);
const atiendeElAsistente = async (id: string) => (await db().from("conversations").select("ai_enabled").eq("id", id).single()).data!.ai_enabled as boolean;

test("la misma clave en paralelo manda una sola vez", async () => {
  const { id, phone } = await chat();
  const clave = randomUUID();
  red.demoraEnvioMs = 150;
  const respuestas = await Promise.all(Array.from({ length: 8 }, () => mandar(id, clave))).finally(() => (red.demoraEnvioMs = 0));
  assert.equal(red.enviosA(phone).length, 1);
  assert.equal(respuestas.filter((r) => r.status === 200 && !r.code).length, 1, JSON.stringify(respuestas));
  for (const r of respuestas.filter((x) => x.code)) assert.ok(r.code === "en_curso" || r.code === "ya_enviado", JSON.stringify(r));
  const { data: salientes } = await db().from("messages").select("id").eq("conversation_id", id).eq("direction", "saliente");
  const [fila] = await filas(id);
  assert.deepEqual([fila.estado, fila.message_id, salientes!.length], ["enviado", salientes![0].id, 1]);
  assert.ok(fila.rubro_id);

  const otraVez = await mandar(id, clave);
  assert.deepEqual([otraVez.status, otraVez.code], [200, "ya_enviado"], "el editor se limpia");
  assert.match(otraVez.aviso ?? "", /ya había salido/);
  assert.equal(red.enviosA(phone).length, 1);
  assert.equal((await mandar(id, randomUUID())).status, 200);
  assert.equal(red.enviosA(phone).length, 2, "otro mensaje, aunque diga lo mismo, sale");
});

test("si Meta lo rechaza queda «no salió»; de varios reintentos a la vez sale uno solo", async () => {
  const { id, phone } = await chat();
  const clave = randomUUID();
  red.responder(phone, { status: 400, body: { error: { code: 131026, message: "Message undeliverable" } } });
  const primero = await mandar(id, clave);
  assert.deepEqual([primero.status, primero.code], [502, "no_salio"]);
  assert.deepEqual(await estados(id), ["no_salio"]);

  red.demoraEnvioMs = 150;
  const respuestas = await Promise.all(Array.from({ length: 6 }, () => mandar(id, clave))).finally(() => (red.demoraEnvioMs = 0));
  assert.equal(red.enviosA(phone).length, 2, "el rechazado y un reintento");
  assert.equal(respuestas.filter((r) => r.ok && !r.code).length, 1, JSON.stringify(respuestas));
  assert.deepEqual(await estados(id), ["enviado"]);
});

test("si se corta, queda en duda: con la misma clave no se manda; con otra, sí", async () => {
  for (const corte of ["sin_respuesta", "tiempo_vencido"] as const) {
    const { id, phone } = await chat();
    const clave = randomUUID();
    red.responder(phone, { red: corte });
    const primero = await mandar(id, clave);
    assert.deepEqual([primero.status, primero.code], [502, "envio_dudoso"], corte);
    assert.match(primero.error ?? "", /No sabemos si salió/);
    const reintento = await mandar(id, clave);
    assert.deepEqual([reintento.status, reintento.code], [409, "envio_dudoso"]);
    assert.equal(red.enviosA(phone).length, 1);
    assert.equal((await mandar(id, randomUUID())).status, 200);
    assert.equal(red.enviosA(phone).length, 2);
    assert.deepEqual((await estados(id)).sort(), ["dudoso", "enviado"]);
  }
});

test("una reserva nueva espera y una vieja no se manda sola", async () => {
  const { id, phone } = await chat();
  const clave = randomUUID();
  const reservar = (ms: number) =>
    sql(`insert into chat_envios_manuales (rubro_id, conversation_id, clave, actualizado_at)
         select rubro_id, id, '${clave}', now() - interval '${ms} milliseconds' from (select ct.rubro_id, c.id from conversations c join contacts ct on ct.id = c.contact_id where c.id = '${id}') x
         on conflict (conversation_id, clave) do update set actualizado_at = excluded.actualizado_at`);
  reservar(5_000);
  const nueva = await mandar(id, clave);
  assert.deepEqual([nueva.status, nueva.code], [409, "en_curso"]);
  reservar(RESERVA_VIGENTE_MS + 1_000);
  const vieja = await mandar(id, clave);
  assert.deepEqual([vieja.status, vieja.code], [409, "envio_dudoso"]);
  assert.equal(red.enviosA(phone).length, 0);
  assert.equal(await atiendeElAsistente(id), true, "no se tomó el chat");
});

test("si no se pudo pausar el chat, seguro que no salió: no llega a Meta y se puede reintentar", async () => {
  const { id, phone } = await chat();
  red.fallasRpc.set("claim_manual_send", 1);
  assert.equal((await mandar(id, randomUUID())).code, "no_salio");
  assert.deepEqual(await estados(id), ["no_salio"]);
  assert.equal(red.enviosA(phone).length, 0);
});

test("frenado por el entorno: «no salió», nunca enviado, y el chat sigue como estaba", async () => {
  const { id, phone } = await chat();
  const clave = randomUUID();
  // El mismo candado que la preview (la sesión de prueba no vale ahí). El texto de la preview: etapa4-envio-unico.
  process.env.CRM_ENSAYO = "1";
  try {
    const r = await mandar(id, clave);
    assert.deepEqual([r.status, r.code], [502, "no_salio"]);
    assert.match(r.error ?? "", /No salió: estás en el laboratorio/);
  } finally {
    delete process.env.CRM_ENSAYO;
  }
  assert.deepEqual(await estados(id), ["no_salio"]);
  assert.equal(red.enviosA(phone).length, 0);
  assert.equal(await atiendeElAsistente(id), true);
});

test("un canal que no manda queda «no salió»", async () => {
  const { id, phone } = await chat({ type: "landing" });
  const r = await mandar(id, randomUUID());
  assert.deepEqual([r.status, r.code], [409, "canal_sin_envio"]);
  assert.deepEqual(await estados(id), ["no_salio"]);
  assert.equal(red.enviosA(phone).length, 0);
});

test("una foto por Instagram o Facebook se rechaza antes: sin fila y con el chat como estaba", async () => {
  for (const type of ["instagram", "facebook"]) {
    const { id } = await chat({ area: "marketing", type });
    const path = `${id}/foto.jpg`;
    red.storage.set(`chat-salientes/${path}`, { bytes: new Uint8Array([1]), contentType: "image/jpeg", upsert: null });
    const { data: antes } = await db().from("conversations").select("*").eq("id", id).single();
    const r = await mandar(id, randomUUID(), { body: "", perfil: "marketing", adjunto: { path, nombre: "foto.jpg" } });
    assert.deepEqual([r.status, r.code], [409, "no_salio"], JSON.stringify(r));
    assert.match(r.error ?? "", /solo por WhatsApp/);
    assert.deepEqual(await estados(id), []);
    assert.deepEqual((await db().from("conversations").select("*").eq("id", id).single()).data, antes);
  }
  const wa = await chat();
  const path = `${wa.id}/foto.jpg`;
  red.storage.set(`chat-salientes/${path}`, { bytes: new Uint8Array([1]), contentType: "image/jpeg", upsert: null });
  assert.equal((await mandar(wa.id, randomUUID(), { body: "", adjunto: { path, nombre: "foto.jpg" } })).status, 200, "por WhatsApp sigue saliendo");
  assert.equal(red.enviosA(wa.phone).length, 1);
});

test("lo que se rechaza antes no reserva la clave ni toma el chat: ventana cerrada, detenido, otro negocio, pedido inválido", async () => {
  const cerrada = await chat({ horas: 48 });
  assert.equal((await mandar(cerrada.id, randomUUID())).code, "ventana_cerrada");

  const detenido = await chat();
  sql(`insert into contact_detentions (rubro_id, contact_id, motive, source, created_at)
       select rubro_id, id, 'no_contacto', 'operador', now() + interval '1 second' from contacts where id = '${detenido.contacto}'`);
  const frenado = await mandar(detenido.id, randomUUID());
  assert.deepEqual([frenado.status, frenado.code], [409, "no_salio"], JSON.stringify(frenado));
  assert.match(frenado.error ?? "", /No se puede escribir/);

  const ajeno = await chat();
  assert.equal((await mandar(ajeno.id, randomUUID(), { perfil: "marketing" })).status, 403);
  assert.equal((await mandar(ajeno.id, randomUUID(), { perfil: "inventado" })).status, 400);
  assert.equal((await mandar(ajeno.id, "corta")).status, 400);

  for (const c of [cerrada, detenido, ajeno]) {
    assert.deepEqual(await estados(c.id), []);
    assert.equal(red.enviosA(c.phone).length, 0);
    assert.equal(await atiendeElAsistente(c.id), true);
  }
});

test("dos pestañas con negocios distintos: cada una lee y escribe en el suyo, y ninguna en el otro", async () => {
  const vita = await chat();
  const mkt = await chat({ area: "marketing" });
  const lectura = (id: string, perfil: string) => leer(pedido(`http://local/api/conversations/${id}/messages?bot=1&perfil=${perfil}`), { params: Promise.resolve({ id }) });
  for (const [c, propio, ajeno] of [[vita, "juridico", "marketing"], [mkt, "marketing", "juridico"], [vita, "juridico", "marketing"]] as const) {
    assert.equal((await lectura(c.id, propio)).status, 200);
    const negada = await lectura(c.id, ajeno);
    assert.equal(negada.status, 403);
    assert.equal((await negada.json()).messages, undefined, "no se escapa ningún mensaje");
    const antes = red.enviosA(c.phone).length;
    assert.equal((await mandar(c.id, randomUUID(), { perfil: propio })).status, 200);
    assert.equal((await mandar(c.id, randomUUID(), { perfil: ajeno })).status, 403);
    assert.equal(red.enviosA(c.phone).length, antes + 1);
    const subida = await pedirSubida(pedido(`http://local/api/conversations/${c.id}/subida`, { method: "POST", body: JSON.stringify({ nombre: "nota.pdf", perfil: ajeno }) }), { params: Promise.resolve({ id: c.id }) });
    assert.equal(subida.status, 403, "tampoco se sube un adjunto desde otro negocio");
  }
});

test("escribir con el asistente encendido lo apaga antes de que el mensaje llegue a Meta", async () => {
  const { id } = await chat();
  let durante: boolean | null = null;
  red.alRecibirEnvio = async () => { durante = await atiendeElAsistente(id); };
  try {
    assert.equal((await mandar(id, randomUUID())).status, 200);
  } finally {
    red.alRecibirEnvio = null;
  }
  assert.equal(durante, false);
});

test("0734: se puede aplicar dos veces, no deja borrar y no la lee la clave pública", async () => {
  const { id } = await chat();
  await mandar(id, randomUUID());
  const migracion = readFileSync("docs/ejecucion-plan-2512/migraciones/0734_chat_envios_manuales.sql", "utf8");
  // `preparar_base.sh` ya la aplicó una vez en la base limpia.
  for (let i = 0; i < 2; i++) assert.doesNotThrow(() => sql(migracion));
  assert.deepEqual(await estados(id), ["enviado"], "lo guardado sigue");
  assert.throws(() => sql(`delete from chat_envios_manuales where conversation_id = '${id}'`), /No se elimina \(chat_envios_manuales\)/);
  assert.equal((await db().from("chat_envios_manuales").delete().eq("conversation_id", id)).error?.message.includes("No se elimina"), true, "tampoco con la clave de servicio");
  assert.equal(sql("select relrowsecurity from pg_class where oid = 'public.chat_envios_manuales'::regclass"), "t");
  for (const rol of ["anon", "authenticated"]) {
    assert.equal(sql(`select has_table_privilege('${rol}', 'public.chat_envios_manuales', 'select, insert, update, delete')`), "f", rol);
  }
  assert.equal(sql("select count(*) from pg_trigger where tgrelid = 'public.chat_envios_manuales'::regclass and not tgisinternal"), "1");
});

test("sin la tabla aplicada, conducta de hoy: manda y no reserva nada", async () => {
  const mover = async (de: string, a: string) => {
    sql(`alter table public.${de} rename to ${a}`);
    sql("notify pgrst, 'reload schema'");
    await new Promise((ok) => setTimeout(ok, 1500));
  };
  const { id, phone } = await chat();
  const clave = randomUUID();
  await mover("chat_envios_manuales", "chat_envios_manuales_aparte");
  try {
    assert.ok((await db().from("chat_envios_manuales").select("id").limit(1)).error, "la tabla no está");
    for (const n of [1, 2]) {
      const r = await mandar(id, clave);
      assert.deepEqual([r.status, r.ok, r.code], [200, true, undefined], JSON.stringify(r));
      assert.equal(red.enviosA(phone).length, n);
    }
  } finally {
    await mover("chat_envios_manuales_aparte", "chat_envios_manuales");
  }
  assert.deepEqual(await estados(id), []);
});
