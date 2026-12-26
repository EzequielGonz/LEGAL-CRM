/**
 * Plan de errores de Supabase (19/12), tanda T3 · webhook y momentos en que el bot tiene que callarse.
 * Regla: si la base falla al apagar o devolver el bot, o al leer lo que decide si responde, el código lanza o
 * no sale nada. Nunca se informa «chat tomado» con la IA prendida, ni el bot contesta a ciegas, ni se
 * contesta dos veces. El webhook deja el evento con resultado «error» y la ruta responde 503 si fue una falla de la base (Wasender puede
 * reintentar; si no lo hace, queda el evento con error para revisarlo, y el mensaje de una persona no se pierde en silencio
 * porque la ruta lo avisa).
 * Sin datos personales: teléfonos, nombres e ids son inventados.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { FallaDeBase } from "@/lib/base/resultado";
import { cifrar } from "@/lib/wasender/cifrado";
import { procesarWebhook } from "@/lib/wasender/entrada";
import { solicitarAtencion } from "@/lib/captacion";
import { ejecutarAccionChat } from "@/lib/asistente/chats";
import { cambiarAtencionDelChat } from "@/lib/atencion/chat";
import { reabrirAhoraNo } from "@/lib/agentes/reabrir-ahora-no";
import { estadoAntesDeResponder } from "@/lib/ai-agent/agent";
import { TEXTO_PEDIDO_TEXTO } from "@/lib/fuente";
import { rescatarConversacion } from "@/lib/ai-agent/rescate";
import { RUBRO_IDS } from "@/lib/rubros";
import { clienteFalso, falla, fetchFalso } from "./soporte/base-falsa";

const CLAVE_CIFRADO = "frase-larga-de-prueba-que-no-es-real";
const SECRETO = "secreto-ficticio";
const LINEA_ID = "0f0e0d0c-0b0a-4908-8706-050403020100";
const TEL = "5491100000000";
const ahora = new Date("2026-12-19T15:00:00Z");

/** Silencia el registro del servidor durante la prueba y devuelve lo que se anotó. */
function silenciarRegistro(t: import("node:test").TestContext): string[] {
  const anotado: string[] = [];
  t.mock.method(console, "error", (...args: unknown[]) => {
    anotado.push(args.map(String).join(" "));
  });
  t.mock.method(console, "warn", () => {});
  return anotado;
}

/** Pone la clave de cifrado de Wasender mientras dura la prueba. */
function conClaveDeCifrado(t: import("node:test").TestContext) {
  const anterior = process.env.WASENDER_CLAVE_CIFRADO;
  const habilitado = process.env.WASENDER_HABILITADO;
  process.env.WASENDER_CLAVE_CIFRADO = CLAVE_CIFRADO;
  process.env.WASENDER_HABILITADO = "true";
  t.after(() => {
    if (anterior === undefined) delete process.env.WASENDER_CLAVE_CIFRADO;
    else process.env.WASENDER_CLAVE_CIFRADO = anterior;
    if (habilitado === undefined) delete process.env.WASENDER_HABILITADO;
    else process.env.WASENDER_HABILITADO = habilitado;
  });
}

function lineaDePrueba(extra: Record<string, unknown> = {}) {
  return {
    id: LINEA_ID,
    rubro_id: RUBRO_IDS.marketing,
    area: "marketing",
    nombre: "Prueba",
    estado: "connected",
    habilitada: true,
    responde_con_bot: true,
    modo_prueba: false,
    archivada_at: null,
    api_key_cifrada: null,
    webhook_secret_cifrado: cifrar(SECRETO, { WASENDER_CLAVE_CIFRADO: CLAVE_CIFRADO }),
    ...extra,
  };
}

const esperarYa = async () => {};

/** Eventos que el webhook dejó en `wasender_eventos`. */
function eventosDe(s: ReturnType<typeof clienteFalso>) {
  return s.llamadas.filter((l) => l.tabla === "wasender_eventos" && l.metodo === "insert").map((l) => l.args[0] as { resultado: string; detalle: string | null });
}

function escrituras(s: ReturnType<typeof clienteFalso>, tabla: string) {
  return s.llamadas.filter((l) => l.tabla === tabla && l.metodo !== "select");
}

// ---------------------------------------------------------------- webhook de Wasender

test("webhook: si falla el update del estado de la línea, el resultado es «error», queda el evento, pide reintento y el aviso de la caída sale igual", async (t) => {
  conClaveDeCifrado(t);
  silenciarRegistro(t);
  // Claves VAPID de relleno (solo el largo en base64url: 65 y 32 bytes) para que el aviso llegue a leer los dispositivos.
  const vapid = { VAPID_PUBLIC_KEY: Buffer.alloc(65, 1).toString("base64url"), VAPID_PRIVATE_KEY: Buffer.alloc(32, 1).toString("base64url"), VAPID_SUBJECT: "mailto:prueba@example.com" };
  const previas = Object.fromEntries(Object.keys(vapid).map((k) => [k, process.env[k]]));
  Object.assign(process.env, vapid);
  t.after(() => {
    for (const [k, v] of Object.entries(previas)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });
  const { pedidos } = fetchFalso(t, []);
  const s = clienteFalso([
    { tabla: "wasender_lineas", metodo: "select", responde: { data: lineaDePrueba() } },
    { tabla: "wasender_lineas", metodo: "update", responde: falla() },
  ]);
  const r = await procesarWebhook(
    { lineaId: LINEA_ID, firma: SECRETO, payload: { event: "session.status", data: { status: "LOGGED_OUT" } } },
    { supabase: s, esperar: esperarYa }
  );
  assert.equal(r.ok, true, "el webhook responde, no revienta");
  assert.deepEqual(r.resultados, ["error"], "Wasender no recibe «sesion:logged_out» si no se guardó");
  assert.equal(r.reintentar, true, "la ruta responde 503");
  const eventos = eventosDe(s);
  const error = eventos.find((e) => e.resultado === "error");
  assert.ok(error, "queda el evento con resultado error");
  assert.match(String(error.detalle), /actualizar el estado de la línea/);
  assert.ok(
    pedidos.some((p) => p.tabla?.startsWith("push_")),
    "aunque el estado no se guardó, se intenta avisar la caída de la línea (nadie más se enteraría)"
  );
});

test("webhook: un mensaje escrito desde el celular con falla al pasar el chat al equipo da «error» y no se guarda el mensaje", async (t) => {
  conClaveDeCifrado(t);
  silenciarRegistro(t);
  fetchFalso(t, []);
  const s = clienteFalso([
    { tabla: "wasender_lineas", metodo: "select", responde: { data: lineaDePrueba() } },
    { tabla: "channels", responde: { data: { id: "canal-1" } } },
    { tabla: "contacts", responde: { data: { id: "contacto-1" } } },
    { tabla: "conversations", metodo: "update", responde: falla() },
    { tabla: "conversations", metodo: "select", responde: { data: { id: "conv-1", ai_enabled: true } } },
  ]);
  const r = await procesarWebhook(
    {
      lineaId: LINEA_ID,
      firma: SECRETO,
      payload: {
        event: "messages.upsert",
        data: { messages: [{ key: { id: "ABC1", remoteJid: `${TEL}@s.whatsapp.net`, fromMe: true }, message: { conversation: "Te escribo desde mi celular" } }] },
      },
    },
    { supabase: s, esperar: esperarYa }
  );
  assert.deepEqual(r.resultados, ["error"]);
  const error = eventosDe(s).find((e) => e.resultado === "error");
  assert.ok(error, "queda el evento con resultado error");
  assert.match(String(error.detalle), /pasar el chat al equipo/);
  assert.equal(escrituras(s, "messages").length, 0, "el mensaje no se guarda: un reintento no cae en «duplicado» y el bot no sigue contestando");
});

test("webhook: modo prueba, si falla devolver el chat a la IA, da «error» y el mensaje no llega al bot", async (t) => {
  conClaveDeCifrado(t);
  silenciarRegistro(t);
  const { pedidos } = fetchFalso(t, [
    // findOrCreateContact y findOrCreateConversation usan su propio cliente: el chat existe y lo tomó el modo prueba.
    { tabla: "channels", filas: { id: "canal-1" } },
    { tabla: "contact_identities", filas: { contact_id: "contacto-1" } },
    { tabla: "contacts", filas: { id: "contacto-1", area: "marketing", phone: TEL } },
    { tabla: "conversations", metodo: "GET", filas: { id: "conv-1", contact_id: "contacto-1", ai_enabled: false, human_takeover_at: null, wasender_toma_automatica_at: "2026-12-19T14:00:00Z" } },
  ]);
  const s = clienteFalso([
    { tabla: "wasender_lineas", metodo: "select", responde: { data: lineaDePrueba({ modo_prueba: true }) } },
    { tabla: "channels", responde: { data: { id: "canal-1" } } },
    { tabla: "conversations", metodo: "update", responde: falla() },
  ]);
  const r = await procesarWebhook(
    {
      lineaId: LINEA_ID,
      firma: SECRETO,
      payload: { event: "messages.received", data: { messages: [{ key: { id: "ABC2", remoteJid: `${TEL}@s.whatsapp.net`, fromMe: false }, message: { conversation: "Hola" } }] } },
    },
    { supabase: s, esperar: esperarYa }
  );
  assert.deepEqual(r.resultados, ["error"]);
  const error = eventosDe(s).find((e) => e.resultado === "error");
  assert.ok(error);
  assert.match(String(error.detalle), /devolver el chat a la IA/);
  assert.equal(escrituras(s, "messages").length, 0, "no se procesó el mensaje");
  // Lo entrante lo guarda `handleInboundMessage` con su propio cliente: nunca pasa por `s`, se mira en los pedidos.
  assert.equal(pedidos.filter((p) => p.tabla === "messages" && p.metodo !== "GET").length, 0, "el mensaje no se guardó");
});

test("control de la de arriba: con el mismo armado y sin la falla, el mensaje sí se guarda", async (t) => {
  conClaveDeCifrado(t);
  silenciarRegistro(t);
  const { pedidos } = fetchFalso(t, [
    // findOrCreateContact y findOrCreateConversation usan su propio cliente: el chat existe y lo tomó el modo prueba.
    { tabla: "channels", filas: { id: "canal-1" } },
    { tabla: "contact_identities", filas: { contact_id: "contacto-1" } },
    { tabla: "contacts", filas: { id: "contacto-1", area: "marketing", phone: TEL } },
    { tabla: "conversations", metodo: "GET", filas: { id: "conv-1", contact_id: "contacto-1", ai_enabled: false, human_takeover_at: null, wasender_toma_automatica_at: "2026-12-19T14:00:00Z" } },
  ]);
  const s = clienteFalso([
    { tabla: "wasender_lineas", metodo: "select", responde: { data: lineaDePrueba({ modo_prueba: true }) } },
    { tabla: "channels", responde: { data: { id: "canal-1" } } },
      ]);
  const r = await procesarWebhook(
    {
      lineaId: LINEA_ID,
      firma: SECRETO,
      payload: { event: "messages.received", data: { messages: [{ key: { id: "ABC2", remoteJid: `${TEL}@s.whatsapp.net`, fromMe: false }, message: { conversation: "Hola" } }] } },
    },
    { supabase: s, esperar: esperarYa }
  );
  // Sin esto, el «no se guardó» de arriba podría dar verde solo porque el armado nunca llega a guardar.
  assert.ok(r, "el webhook contesta");
  assert.ok(pedidos.some((p) => p.tabla === "messages" && p.metodo === "POST"), "con todo sano se guarda el mensaje");
});

test("webhook: si la línea no puede responder y falla apagar el bot del chat, da «error» (no sigue contestando)", async (t) => {
  conClaveDeCifrado(t);
  silenciarRegistro(t);
  fetchFalso(t, [
    { tabla: "contact_identities", filas: { contact_id: "contacto-1" } },
    { tabla: "contacts", filas: { id: "contacto-1", area: "marketing", phone: TEL } },
    { tabla: "conversations", metodo: "GET", filas: { id: "conv-1", contact_id: "contacto-1", ai_enabled: true } },
  ]);
  const s = clienteFalso([
    // La línea está apagada: el chat tiene que quedar para una persona.
    { tabla: "wasender_lineas", metodo: "select", responde: { data: lineaDePrueba({ habilitada: false }) } },
    { tabla: "channels", responde: { data: { id: "canal-1" } } },
    { tabla: "conversations", metodo: "update", responde: falla() },
  ]);
  const r = await procesarWebhook(
    {
      lineaId: LINEA_ID,
      firma: SECRETO,
      payload: { event: "messages.received", data: { messages: [{ key: { id: "ABC3", remoteJid: `${TEL}@s.whatsapp.net`, fromMe: false }, message: { conversation: "Hola" } }] } },
    },
    { supabase: s, esperar: esperarYa }
  );
  assert.deepEqual(r.resultados, ["error"]);
  const error = eventosDe(s).find((e) => e.resultado === "error");
  assert.ok(error);
  assert.match(String(error.detalle), /tomar el chat de la IA/);
});

test("webhook: si falla guardar la bitácora del evento, el webhook igual responde (la bitácora no lanza)", async (t) => {
  conClaveDeCifrado(t);
  const anotado = silenciarRegistro(t);
  fetchFalso(t, []);
  const s = clienteFalso([
    { tabla: "wasender_lineas", metodo: "select", responde: { data: lineaDePrueba() } },
    { tabla: "wasender_eventos", responde: falla() },
  ]);
  const r = await procesarWebhook(
    { lineaId: LINEA_ID, firma: SECRETO, payload: { event: "qrcode.updated", data: { qr: "2@x" } } },
    { supabase: s, esperar: esperarYa }
  );
  assert.deepEqual(r, { ok: true, resultados: ["qr"] });
  assert.ok(
    anotado.some((x) => /registrar evento de wasender/.test(x)),
    "la falla queda en el registro del servidor"
  );
});

// ---------------------------------------------------------------- captación: solicitarAtencion

test("solicitarAtencion: si falla el PATCH que pausa el chat, lanza (no se da la atención por tomada con la IA prendida)", async (t) => {
  silenciarRegistro(t);
  const { pedidos } = fetchFalso(t, [
    { tabla: "conversations", metodo: "PATCH", falla: { code: "XX000" } },
    { tabla: "opportunities", metodo: "GET", filas: { id: "opp-1", conversation_id: "conv-1", contact_id: null, attention_state: "ia" } },
  ]);
  // Con y sin oportunidad: sin ella nunca se escribe en `opportunities`, y la comprobación de abajo no podía fallar.
  for (const opportunityId of [null, "opp-1"]) {
    await assert.rejects(
      solicitarAtencion({ conversationId: "conv-1", contactId: null, opportunityId, motivo: "pide_persona", actor: "sistema" }),
      (e: unknown) => e instanceof FallaDeBase && /solicitarAtencion: pausar el chat/.test((e as Error).message)
    );
  }
  assert.ok(pedidos.some((p) => p.tabla === "opportunities" && p.metodo === "GET"), "leyó la oportunidad que tenía para marcar");
  assert.ok(pedidos.some((p) => p.tabla === "conversations" && p.metodo === "PATCH"), "intentó pausarlo");
  assert.equal(
    pedidos.some((p) => p.tabla === "opportunities" && p.metodo !== "GET"),
    false,
    "no se marcó la oportunidad como «requiere humano» si el chat no se pausó"
  );
});

test("solicitarAtencion: si falla la lectura de la oportunidad, lanza antes de pausar el chat", async (t) => {
  silenciarRegistro(t);
  const { pedidos } = fetchFalso(t, [{ tabla: "opportunities", metodo: "GET", falla: { code: "XX000" } }]);
  await assert.rejects(
    solicitarAtencion({ opportunityId: "opp-1", conversationId: "conv-1", motivo: "pide_persona", actor: "sistema" }),
    (e: unknown) => e instanceof FallaDeBase && /leer la oportunidad/.test((e as Error).message)
  );
  assert.equal(pedidos.some((p) => p.tabla === "conversations" && p.metodo === "PATCH"), false);
});

// ---------------------------------------------------------------- asistente: tomar y soltar chat

test("asistente: tomar_chat falla con «No se pudo tomar el chat» si la base no guarda el cambio", async (t) => {
  silenciarRegistro(t);
  const { pedidos } = fetchFalso(t, [
    { tabla: "conversations", metodo: "GET", filas: { id: "conv-1", area: "civil", ai_enabled: true } },
    { tabla: "conversations", metodo: "PATCH", falla: { code: "XX000" } },
  ]);
  await assert.rejects(
    ejecutarAccionChat({ tipo: "tomar_chat", rubro_id: RUBRO_IDS.juridico, payload: { conversation_id: "conv-1" } }),
    (e: unknown) => e instanceof FallaDeBase && /No se pudo tomar el chat/.test((e as Error).message)
  );
  assert.ok(pedidos.some((p) => p.metodo === "PATCH"), "intentó guardarlo");
});

test("asistente: soltar_chat falla si la base no guarda el cambio (no se informa «devuelto al bot»)", async (t) => {
  silenciarRegistro(t);
  fetchFalso(t, [
    { tabla: "conversations", metodo: "GET", filas: { id: "conv-1", area: "civil", ai_enabled: false } },
    { tabla: "conversations", metodo: "PATCH", falla: { code: "XX000" } },
  ]);
  await assert.rejects(
    ejecutarAccionChat({ tipo: "soltar_chat", rubro_id: RUBRO_IDS.juridico, payload: { conversation_id: "conv-1" } }),
    (e: unknown) => e instanceof FallaDeBase && /No se pudo devolver el chat al bot/.test((e as Error).message)
  );
});

test("asistente: soltar_chat devuelve el chat del todo: vacía la hora de la toma (25/12)", async (t) => {
  const { pedidos } = fetchFalso(t, [
    { tabla: "conversations", metodo: "GET", filas: { id: "conv-1", area: "civil", ai_enabled: false } },
    { tabla: "conversations", metodo: "PATCH", filas: [{ id: "conv-1" }] },
  ]);
  await ejecutarAccionChat({ tipo: "soltar_chat", rubro_id: RUBRO_IDS.juridico, payload: { conversation_id: "conv-1" } });
  const cambio = pedidos.find((p) => p.metodo === "PATCH");
  assert.deepEqual(cambio?.cuerpo, { ai_enabled: true, human_takeover_at: null, wasender_toma_automatica_at: null, status: "en_conversacion" });
});

test("asistente: si falla leer el chat, no se ejecuta nada (no se confunde con «el chat ya no existe»)", async (t) => {
  silenciarRegistro(t);
  const { pedidos } = fetchFalso(t, [{ tabla: "conversations", metodo: "GET", falla: { code: "XX000" } }]);
  await assert.rejects(
    ejecutarAccionChat({ tipo: "tomar_chat", rubro_id: RUBRO_IDS.juridico, payload: { conversation_id: "conv-1" } }),
    (e: unknown) => e instanceof FallaDeBase && /No se pudo leer el chat/.test((e as Error).message)
  );
  assert.equal(pedidos.some((p) => p.metodo === "PATCH"), false);
});

// ---------------------------------------------------------------- ruta de oportunidades: cambiarAtencionDelChat

test("cambiarAtencionDelChat: tomar el chat falla si el update falla (la ruta responde 500)", async (t) => {
  silenciarRegistro(t);
  const s = clienteFalso([{ tabla: "conversations", metodo: "update", responde: falla() }]);
  await assert.rejects(cambiarAtencionDelChat(s, "conv-1", "persona", ahora), (e: unknown) => e instanceof FallaDeBase && /tomar el chat/.test((e as Error).message));
});

test("cambiarAtencionDelChat: devolver al bot falla si el update falla, y no sigue con el cambio de estado", async (t) => {
  silenciarRegistro(t);
  const s = clienteFalso([{ tabla: "conversations", metodo: "update", responde: falla() }]);
  await assert.rejects(cambiarAtencionDelChat(s, "conv-1", "ia", ahora), (e: unknown) => e instanceof FallaDeBase && /devolver el chat al bot/.test((e as Error).message));
  assert.equal(escrituras(s, "conversations").length, 1, "se frena en el primer update");
});

test("cambiarAtencionDelChat: con la base bien, tomar guarda una sola vez y no lanza (control)", async () => {
  const s = clienteFalso([{ tabla: "conversations", metodo: "update", responde: {} }]);
  await cambiarAtencionDelChat(s, "conv-1", "persona", ahora);
  const [u] = escrituras(s, "conversations");
  assert.equal((u.args[0] as any).ai_enabled, false);
});

test("cambiarAtencionDelChat: devolver al bot vacía la hora de la toma en el mismo guardado que lo prende (25/12)", async () => {
  const s = clienteFalso([{ tabla: "conversations", metodo: "update", responde: {} }]);
  await cambiarAtencionDelChat(s, "conv-1", "ia", ahora);
  const [u] = escrituras(s, "conversations");
  assert.deepEqual(u.args[0], { ai_enabled: true, human_takeover_at: null, wasender_toma_automatica_at: null });
});

test("ruta de oportunidades: la atención del chat va por cambiarAtencionDelChat y un error interno responde 500", () => {
  const ruta = readFileSync("src/app/api/oportunidades/[id]/route.ts", "utf8");
  assert.match(ruta, /await cambiarAtencionDelChat\(supabase, opp\.conversation_id/);
  assert.match(ruta, /respuestaErrorInterno\(err, "oportunidades\/\[id\]", 500\)/);
  // La ruta ya no apaga ni prende la IA por su cuenta (sin mirar el error).
  assert.equal(/\.update\(\{ ai_enabled: (true|false)/.test(ruta), false);
  // La forma vieja era `.update(cond ? { ai_enabled: true } : { ai_enabled: false, … })`, que la regla de arriba no ve.
  assert.doesNotMatch(ruta, /\bai_enabled\b\s*[:=](?!=)/);
});

// ---------------------------------------------------------------- reabrir «ahora no»

test("reabrirAhoraNo: si falla leer los mensajes posteriores, se omite y no se levanta ninguna detención ni se prende el bot", async (t) => {
  silenciarRegistro(t);
  const { pedidos } = fetchFalso(t, [
    {
      tabla: "messages",
      metodo: "GET",
      cuando: (p) => p.url.search.includes("provider_type"),
      filas: [{ conversation_id: "conv-1", body: "Ahora no", created_at: "2026-12-10T12:00:00Z", conversations: { contact_id: "contacto-1", area: "marketing" } }],
    },
    {
      tabla: "contact_detentions",
      metodo: "GET",
      filas: [{ id: "det-1", motive: "no_interesa", created_by: "agente", created_at: "2026-12-10T12:05:00Z", status: "vigente" }],
    },
    { tabla: "messages", metodo: "GET", falla: { code: "XX000" } },
  ]);
  const r = await reabrirAhoraNo("prueba");
  assert.deepEqual(r, { reabiertos: 0, omitidos: 1 });
  const cambios = pedidos.filter((p) => p.tabla && p.metodo !== "GET" && p.metodo !== "HEAD" && p.tabla !== "ops_change_log");
  assert.deepEqual(
    cambios.map((p) => `${p.metodo} ${p.tabla}`),
    [],
    "ni PATCH ni POST fuera de la bitácora de cambios"
  );
});

// ---------------------------------------------------------------- agente: estado antes de responder

test("estadoAntesDeResponder: si falla la lectura del chat da «sin_lectura» (y solo «sale» deja enviar)", async (t) => {
  silenciarRegistro(t);
  const inicio = "2026-12-19T14:59:00Z";
  const conFalla = clienteFalso([{ tabla: "messages", responde: falla() }]);
  assert.equal(await estadoAntesDeResponder(conFalla, "conv-1", inicio, null), "sin_lectura");

  // Controles: la misma consulta con la base bien.
  const chat = (...delMasNuevo: unknown[]) => clienteFalso([{ tabla: "messages", responde: { data: delMasNuevo } }]);
  const ultimo = (fila: unknown) => chat(...(fila ? [fila] : []));
  assert.equal(await estadoAntesDeResponder(ultimo(null), "conv-1", inicio, null), "sale");
  assert.equal(await estadoAntesDeResponder(ultimo({ direction: "saliente", sender_type: "agente_ia", created_at: "2026-12-19T14:59:30Z" }), "conv-1", inicio, null), "otra_respuesta");
  assert.equal(
    await estadoAntesDeResponder(ultimo({ direction: "entrante", sender_type: "contacto", created_at: "2026-12-19T14:59:40Z" }), "conv-1", inicio, "2026-12-19T14:58:00Z"),
    "otro_entrante"
  );

  // 25/12: un sticker, una reacción, una foto o un audio sin texto no tienen turno propio: si se los espera, nadie contesta.
  const consulta = { direction: "entrante", message_type: "text", body: "¿Me ayudan?", created_at: "2026-12-19T14:58:00Z" };
  const despues = (message_type: string, extra = {}) => ({ direction: "entrante", message_type, body: `[${message_type}]`, created_at: "2026-12-19T14:59:40Z", ...extra });
  const pedido = { direction: "saliente", sender_type: "agente_ia", body: TEXTO_PEDIDO_TEXTO, created_at: "2026-12-19T14:59:41Z" };
  for (const filas of [[despues("sticker")], [despues("reaction"), despues("sticker")], [pedido, despues("image")], [despues("audio", { audio_texto_estado: "error" })]]) {
    assert.equal(await estadoAntesDeResponder(chat(...filas, consulta), "conv-1", inicio, consulta.created_at), "sale", JSON.stringify(filas));
  }
  for (const [filas, estado] of [
    [[despues("text")], "otro_entrante"],
    [[despues("sticker"), despues("text")], "otro_entrante"],
    [[despues("audio", { audio_texto_estado: "hecha" })], "otro_entrante"],
    [[despues("sticker"), { ...pedido, body: "Sí, te ayudamos." }], "otra_respuesta"],
  ] as const) {
    assert.equal(await estadoAntesDeResponder(chat(...filas, consulta), "conv-1", inicio, consulta.created_at), estado, JSON.stringify(filas));
  }
});

test("agente: la respuesta solo se envía si estadoAntesDeResponder dio «sale»; pausar el chat y cancelar la cita duplicada lanzan", () => {
  const fuente = readFileSync("src/lib/ai-agent/agent.ts", "utf8");
  // Guarda de texto: el envío viene después de cortar con cualquier estado distinto de «sale».
  const corte = fuente.indexOf('if (estado !== "sale")');
  const envio = fuente.indexOf('origin: "respuesta_entrante"', corte);
  assert.ok(corte > 0 && envio > corte, "el corte por estado va antes del envío");
  // Entre el corte y el envío tiene que haber un return (el bloque ahora distingue «sin_lectura» del resto).
  assert.match(fuente.slice(corte, envio), /return;/);

  // pauseWithFinalAck no es exportada: se comprueba que sus dos updates pasan por exigir.
  const pausa = fuente.slice(fuente.indexOf("async function pauseWithFinalAck"), fuente.indexOf("function rubroDelAgente"));
  const updates = pausa.match(/\.update\(\{ ai_enabled: false, status/g) ?? [];
  const exigidos = pausa.match(/exigir\(\s*await supabase\s*\.from\("conversations"\)\s*\.update\(\{ ai_enabled: false, status/g) ?? [];
  assert.equal(updates.length, 2);
  assert.equal(exigidos.length, 1, "el update de la rama sin permiso (el bot sigue prendido) lanza si falla");
  // La rama con el permiso ya dado: el RPC ya apagó el bot, así que se reintenta una vez y se anota, sin cortar el turno.
  const conPermiso = pausa.slice(pausa.indexOf("if (ctx.finalAckToken)"), pausa.indexOf("const { data, error } = await supabase.rpc"));
  assert.doesNotMatch(conPermiso, /exigir\(/);
  assert.match(conPermiso, /if \(r\.error\) r = await pausar\(\)/);
  assert.match(conPermiso, /console\.error/);

  // La cita duplicada: la cancelación lanza antes de decirle al bot «se acaba de ocupar».
  const cancelar = fuente.indexOf('exigir(await (supabase.from("appointments") as any).update({ status: "cancelada" })');
  const ocupado = fuente.indexOf("Ese horario se acaba de ocupar");
  assert.ok(cancelar > 0 && ocupado > cancelar, "la cancelación exigida va antes de responder «se acaba de ocupar»");
});

// ---------------------------------------------------------------- rescate de turnos perdidos

const mensajeEntranteReciente = { direction: "entrante", created_at: new Date(ahora.getTime() - 5 * 60_000).toISOString(), message_type: "text" };

test("rescatarConversacion: si falla el conteo de turnos (HEAD agent_turn_logs 500) devuelve null y no llama a Gemini", async (t) => {
  silenciarRegistro(t);
  const externos: string[] = [];
  const { pedidos } = fetchFalso(
    t,
    [
      { tabla: "messages", metodo: "GET", filas: [mensajeEntranteReciente] },
      { tabla: "agent_turn_logs", metodo: "HEAD", falla: { code: "XX000" } },
    ],
    {
      externo: async (p) => {
        externos.push(p.url.host);
        return new Response("{}", { status: 500 });
      },
    }
  );
  const r = await rescatarConversacion("conv-1", ahora);
  assert.equal(r, null);
  assert.deepEqual(externos, [], "no hubo ningún pedido fuera de la base (ni a Gemini)");
  assert.ok(pedidos.some((p) => p.tabla === "agent_turn_logs" && p.metodo === "HEAD"), "sí intentó contar los turnos");
  assert.equal(
    pedidos.some((p) => p.tabla === "conversations"),
    false,
    "no reservó el rescate ni miró el chat: se vuelve a mirar en el próximo latido"
  );
});

test("rescatarConversacion: con el conteo bien (cero turnos) pasa el freno y sigue con el chat (control)", async (t) => {
  silenciarRegistro(t);
  const { pedidos } = fetchFalso(t, [
    { tabla: "messages", metodo: "GET", filas: [mensajeEntranteReciente] },
    { tabla: "agent_turn_logs", metodo: "HEAD", conteo: 0 },
  ]);
  const r = await rescatarConversacion("conv-1", ahora);
  assert.equal(r, null, "el chat de prueba no existe: no hay nada que rescatar");
  assert.ok(pedidos.some((p) => p.tabla === "conversations"), "pasó el freno y pidió el chat");
});
