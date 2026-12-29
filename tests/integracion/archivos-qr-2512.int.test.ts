// Archivos de las líneas por QR (25/12, tanda 4). Base de pruebas y red simulada: nada sale afuera. Datos inventados.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { RedSimulada, SIN_PAUSA, crearContacto, esperarApi, fijarPausa, pedido, prepararSesionDePrueba, sql, telefonoFicticio } from "./soporte/entorno";
import { procesarWebhook } from "@/lib/wasender/entrada";
import { cifrar } from "@/lib/wasender/cifrado";
import { usarModeloAgente } from "@/lib/ai-agent/agent";
import { reintentarAdjuntos } from "@/lib/adjuntos/reintentos";
import { GET as abrir } from "@/app/api/adjuntos/mensaje/[messageId]/route";

const JURIDICO = "11111111-1111-1111-1111-111111111111";
const SECRETO = "secreto-de-prueba";
let red: RedSimulada;
let linea = "";
/** Qué contesta el proveedor al pedir el archivo: cuántas veces falla antes de andar. */
let fallas = 0;
let bajadas = 0;

before(async () => {
  red = new RedSimulada();
  const simulada = globalThis.fetch;
  globalThis.fetch = (async (entrada: any, init?: any) => {
    const url = new URL(typeof entrada === "string" ? entrada : entrada.url ?? entrada.href);
    if (url.hostname === "www.wasenderapi.com" && url.pathname.endsWith("/decrypt-media")) {
      bajadas++;
      if (fallas-- > 0) return Response.json({ success: false, message: "falla de prueba" }, { status: 500 });
      return Response.json({ success: true, publicUrl: "https://archivos.pruebas.invalid/a" });
    }
    if (url.hostname === "archivos.pruebas.invalid") return new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/jpeg" } });
    return simulada(entrada, init);
  }) as typeof fetch;
  await esperarApi();
  await prepararSesionDePrueba();
  await fijarPausa(SIN_PAUSA);
  process.env.WASENDER_HABILITADO = "true";
  process.env.WASENDER_CLAVE_CIFRADO = "clave-de-cifrado-solo-de-prueba";
  linea = sql(
    `insert into public.wasender_lineas (rubro_id, area, nombre, telefono, estado, habilitada, responde_con_bot, api_key_cifrada, webhook_secret_cifrado) values ('${JURIDICO}', 'civil', 'PRUEBA archivos', '+${telefonoFicticio()}', 'connected', true, true, '${cifrar("llave-de-prueba")}', '${cifrar(SECRETO)}') returning id`
  ).split("\n")[0];
});
after(() => red.restaurar());

async function llega(message: unknown, opciones: { deMi?: boolean; telefono?: string } = {}) {
  const telefono = opciones.telefono ?? (await crearContacto({ area: "civil", rubroId: JURIDICO })).phone;
  const id = `PRUEBA${randomUUID().replace(/-/g, "").toUpperCase()}`;
  const r = await procesarWebhook(
    { lineaId: linea, firma: SECRETO, payload: { event: "messages.upsert", data: { messages: [{ key: { id, fromMe: !!opciones.deMi, remoteJid: `${telefono}@s.whatsapp.net` }, message, messageTimestamp: 1 }] } } },
    { esperar: async () => {} }
  );
  return { ...r, id, telefono, mensaje: sql(`select id from public.messages where external_message_id = '${id}'`), adjunto: () => sql(`select a.status || '|' || a.attempts from public.message_attachments a join public.messages m on m.id = a.message_id where m.external_message_id = '${id}'`) };
}
const foto = { imageMessage: { mimetype: "image/jpeg", mediaKey: "clave-de-prueba" } };

test("si la primera bajada falla, se intenta de nuevo y el archivo queda guardado", async () => {
  fallas = 1;
  bajadas = 0;
  assert.match((await llega(foto)).adjunto(), /^guardado\|/);
  assert.equal(bajadas, 2);
});

test("si no se puede bajar, queda para reintentar y el latido lo trae después", async () => {
  fallas = 99;
  const m = await llega(foto);
  assert.match(m.adjunto(), /^error\|/, "no queda como vencido");
  fallas = 0;
  sql(`update public.message_attachments set last_attempt_at = now() - interval '2 hours', expires_at = now() + interval '1 hour' where message_id = '${m.mensaje}'`);
  assert.equal((await reintentarAdjuntos()).guardados >= 1, true);
  assert.match(m.adjunto(), /^guardado\|/);
});

test("si falla el turno del bot, el archivo igual quedó guardado", async (t) => {
  t.mock.method(console, "error", () => {});
  fallas = 0;
  sql(`insert into public.ai_agents (area, display_name, system_prompt, active) values ('civil', 'Agente de prueba', 'Prueba', true) on conflict (area) do update set active = true`);
  sql(`update public.rubros set brand_name = 'Estudio de Prueba', agent_presentation_name = 'Asistente de Prueba', inbound_24h_enabled = true where id = '${JURIDICO}'`);
  let turnos = 0;
  usarModeloAgente(async () => {
    turnos++;
    throw new Error("falla de prueba del modelo");
  });
  try {
    const m = await llega({ imageMessage: { mimetype: "image/jpeg", caption: "Este es el telegrama que me mandaron" } });
    assert.ok(turnos > 0, "el bot leyó el texto que acompaña a la foto");
    assert.match(m.adjunto(), /^guardado\|/);
  } finally {
    usarModeloAgente(null);
    sql(`update public.ai_agents set active = false where area = 'civil'`);
  }
});

test("lo que se manda desde el celular guarda su archivo y se puede abrir", async () => {
  fallas = 0;
  const m = await llega(foto, { deMi: true });
  assert.deepEqual(m.resultados, ["propio:desde_celular"]);
  assert.match(m.adjunto(), /^guardado\|/);
  const r = await abrir(pedido(`http://local/api/adjuntos/mensaje/${m.mensaje}`), { params: Promise.resolve({ messageId: m.mensaje }) });
  assert.equal(r.status, 302);
});

test("si no se pudo guardar lo escrito desde el celular, se pide el reintento y no se pierde", async (t) => {
  t.mock.method(console, "error", () => {});
  const c = await crearContacto({ area: "civil", rubroId: JURIDICO });
  sql(`create or replace function public.prueba_frena() returns trigger language plpgsql as $$ begin raise exception 'falla de prueba' using errcode = 'XX000'; end $$; create trigger prueba_frena before insert on public.messages for each row when (new.body = 'falla de prueba') execute function public.prueba_frena()`);
  try {
    const m = await llega({ conversation: "falla de prueba" }, { deMi: true, telefono: c.phone });
    assert.equal(m.reintentar, true);
    assert.deepEqual(m.resultados, ["error"]);
  } finally {
    sql(`drop trigger prueba_frena on public.messages`);
  }
});

test("la foto que se mandó desde el panel se abre desde el hilo", async () => {
  const c = await crearContacto({ area: "civil", rubroId: JURIDICO });
  await llega({ conversation: "hola" }, { telefono: c.phone });
  const conv = sql(`select id from public.conversations where contact_id = '${c.id}'`);
  const ruta = `${conv}/1.jpg`;
  red.storage.set(`chat-salientes/${ruta}`, { bytes: new Uint8Array([1]), contentType: "image/jpeg", upsert: null } as any);
  const id = sql(`insert into public.messages (conversation_id, sender_type, direction, body, message_type, metadata) values ('${conv}', 'admin', 'saliente', '[Foto]', 'image', jsonb_build_object('saliente_path', '${ruta}', 'saliente_bucket', 'chat-salientes')) returning id`).split("\n")[0];
  const r = await abrir(pedido(`http://local/api/adjuntos/mensaje/${id}`), { params: Promise.resolve({ messageId: id }) });
  assert.equal(r.status, 302);
  assert.match(r.headers.get("location") ?? "", /chat-salientes/);
});
