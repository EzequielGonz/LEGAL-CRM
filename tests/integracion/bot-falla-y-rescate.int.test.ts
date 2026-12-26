/**
 * 25/12 · Qué pasa cuando el bot no puede contestar, contra PostgreSQL y PostgREST reales: la persona recibe un solo
 * aviso y el chat queda a cargo de alguien; un contestador, un «no» o una baja no molestan a nadie; «Devolver al bot»
 * dice la verdad. Datos inventados, Meta y el modelo simulados: nada sale afuera.
 */
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { RedSimulada, CON_PAUSA, SIN_PAUSA, SUPABASE_URL, crearContacto, crearConversacion, db, esperarApi, fijarPausa, pedido, prepararSesionDePrueba, sql } from "./soporte/entorno";
import { runAgentTurn, usarModeloAgente, type ModeloAgente } from "@/lib/ai-agent/agent";
import { COLUMNAS_DE_ESPERA } from "@/lib/ai-agent/espera";
import { rescatarConversacion } from "@/lib/ai-agent/rescate";
import { cierreDeReserva } from "@/lib/agentes/cierre-captacion";
import { DESPEDIDA_ANTE_CIERRE } from "@/lib/agentes/ante-cierre";
import { esRespuestaAutomatica } from "@/lib/agentes/automaticos";
import { handleInboundMessage } from "@/lib/inbound";
import { ensureOpportunity } from "@/lib/opportunities";
import { vaciarCachePresupuesto } from "@/lib/presupuesto/servidor";
import { leerFallas } from "@/lib/salud/fallas";
import { POST as accionOportunidad } from "@/app/api/oportunidades/[id]/route";

const JURIDICO = "11111111-1111-1111-1111-111111111111";
const AVISO = cierreDeReserva("civil", "Persona De Prueba");
/** Un saludo comercial que el filtro de siempre no reconoce: llega al modelo. */
const CONTESTADOR = "¡Hola! Bienvenido a Ferretería Inventada 🔧 Abrimos de lunes a viernes de 9 a 18 hs. Dejanos tu consulta por acá.";

let red: RedSimulada;
let llamadas = 0;
let guion: ModeloAgente = async () => ({ parts: [{ text: "Hola, contame." }] });
const vacio: ModeloAgente = async () => ({ parts: [], motivoVacio: "fin: STOP" });
const caido: ModeloAgente = async () => {
  throw new Error("El modelo no respondió en 30 segundos.");
};

before(async () => {
  red = new RedSimulada();
  await esperarApi();
  await prepararSesionDePrueba();
  await fijarPausa(SIN_PAUSA);
  sql(`insert into public.ai_agents (area, display_name, system_prompt, active) values ('civil', 'Agente de prueba', 'Prueba.', true) on conflict (area) do update set active = true`);
  sql(`update public.rubros set brand_name = 'Estudio de Prueba', agent_presentation_name = 'Asistente de Prueba', inbound_24h_enabled = true where id = '${JURIDICO}'`);
  usarModeloAgente(async (req) => (llamadas++, guion(req)));
});
after(() => {
  sql(`update public.ai_agents set active = false where area = 'civil'`);
  sql(`update public.rubros set inbound_24h_enabled = false where id = '${JURIDICO}'`);
  sql(`update public.system_settings set value = '{"sin_credito_at": null, "ok_at": null}' where key = 'ia_sin_credito'`);
  usarModeloAgente(null);
  red.restaurar();
});

/** Errores esperados: no ensucian la salida. */
async function callado<T>(t: { mock: any }, hacer: () => Promise<T>): Promise<T> {
  const mudos = [t.mock.method(console, "error", () => {}), t.mock.method(console, "warn", () => {})];
  try {
    return await hacer();
  } finally {
    for (const m of mudos) m.mock.restore();
  }
}

/** Una persona escribe, el bot falla en ese turno y pasan cinco minutos. */
async function escribeYFalla(t: { mock: any }, body: string, falla: ModeloAgente = caido) {
  const c = await crearContacto({ area: "civil", rubroId: JURIDICO });
  const conv = await crearConversacion(c.id, { area: "civil" });
  const opp = (await ensureOpportunity({ contactId: c.id, conversationId: conv })).id;
  guion = falla;
  await callado(t, () => handleInboundMessage({ area: "civil", channelType: "whatsapp", externalUserId: c.phone, phone: c.phone, body, externalMessageId: `wamid.falla.${c.phone}.${Math.random()}` }).catch(() => null));
  envejecer(conv);
  return { ...c, conv, opp };
}
const envejecer = (conv: string) => sql(`update public.messages set created_at = created_at - interval '5 minutes' where conversation_id = '${conv}'; update public.agent_turn_logs set created_at = created_at - interval '5 minutes' where conversation_id = '${conv}'`);
const rescatar = (t: { mock: any }, conv: string) => callado(t, () => rescatarConversacion(conv, new Date()).catch((e: Error) => `falló: ${e.message}`));
const textos = (phone: string) => red.enviosA(phone).map((e: any) => e.body.text?.body);
async function chat(conv: string) {
  const { data } = await db().from("conversations").select("ai_enabled, status, ai_ack_token, turn_rescue_at").eq("id", conv).single();
  return data as any;
}
const atencion = (opp: string) => sql(`select attention_state from public.opportunities where id = '${opp}'`);
const detenciones = (contactId: string) => sql(`select count(*) from public.contact_detentions where contact_id = '${contactId}' and lifted_at is null`);
const turnos = (conv: string) => sql(`select string_agg(resultado, ',' order by created_at) from public.agent_turn_logs where conversation_id = '${conv}'`);

test("si el bot falla y el único reintento también, el chat pasa a una persona y quien escribió recibe un solo aviso", async (t) => {
  const p = await escribeYFalla(t, "Tuve un choque, ¿me pueden ayudar?");
  assert.deepEqual(textos(p.phone), [], "con la primera falla todavía se reintenta");
  assert.equal((await chat(p.conv)).ai_enabled, true);
  assert.match(String(await rescatar(t, p.conv)), /^falló/);
  assert.deepEqual(textos(p.phone), [AVISO]);
  assert.deepEqual(await chat(p.conv).then((c) => [c.ai_enabled, c.status, c.ai_ack_token]), [false, "requiere_atencion_humana", null], "el permiso era de un solo uso");
  assert.equal(atencion(p.opp), "requiere_humano");
  await rescatar(t, p.conv);
  await callado(t, () => runAgentTurn(p.conv).catch(() => undefined));
  assert.equal(textos(p.phone).length, 1, "no se repite");
});

test("respuesta vacía ante una consulta de verdad: se reintenta y termina en una persona", async (t) => {
  const p = await escribeYFalla(t, "Hola, quería saber si toman casos en Quilmes", vacio);
  assert.equal(turnos(p.conv), "error");
  await rescatar(t, p.conv);
  assert.equal(atencion(p.opp), "requiere_humano");
  assert.deepEqual(textos(p.phone), [AVISO]);
});

test("respuesta vacía ante un contestador: es lo que corresponde; no se reintenta, no se deriva y no cuenta como falla", async (t) => {
  assert.equal(esRespuestaAutomatica(CONTESTADOR), false);
  const antes = (await leerFallas("juridico")).find((f) => f.clave === "bot")?.cantidad ?? 0;
  const previas = llamadas;
  const p = await escribeYFalla(t, CONTESTADOR, vacio);
  assert.equal(llamadas, previas + 1, "lo leyó el modelo y decidió callar");
  assert.equal(turnos(p.conv), "bloqueado");
  const ya = llamadas;
  assert.equal(await rescatar(t, p.conv), null);
  assert.equal(llamadas, ya, "no se gasta otra llamada");
  assert.deepEqual([(await chat(p.conv)).ai_enabled, atencion(p.opp), textos(p.phone).length], [true, "ia", 0]);
  assert.equal((await leerFallas("juridico")).find((f) => f.clave === "bot")?.cantidad ?? 0, antes, "Salud no lo muestra como falla del bot");
  // Cuando escribe una persona de verdad, el bot contesta.
  guion = async () => ({ parts: [{ text: "¡Hola! ¿En qué te ayudo?" }] });
  await handleInboundMessage({ area: "civil", channelType: "whatsapp", externalUserId: p.phone, phone: p.phone, body: "Hola, soy Ana, recién veo tu mensaje", externalMessageId: `wamid.persona.${p.phone}` });
  assert.deepEqual(textos(p.phone), ["¡Hola! ¿En qué te ayudo?"]);
});

test("si el modelo está caído y del otro lado hay un contestador dudoso, lo mira una persona pero no se le manda el aviso", async (t) => {
  const p = await escribeYFalla(t, CONTESTADOR);
  await rescatar(t, p.conv);
  assert.equal(atencion(p.opp), "requiere_humano");
  assert.deepEqual(textos(p.phone), []);
});

test("a quien dijo que no le sale la despedida, a quien pidió la baja no le sale nada, y ninguno va a una persona", async (t) => {
  const no = await escribeYFalla(t, "No me interesa, gracias");
  await rescatar(t, no.conv);
  assert.deepEqual([textos(no.phone), atencion(no.opp), (await chat(no.conv)).ai_enabled], [[DESPEDIDA_ANTE_CIERRE], "ia", true]);
  for (const texto of ["No me escriban más", "No me escriban más, yo nunca pedí nada", "ya les dije que no me escriban más, no sé quiénes son", "por favor no me contacten más, no autoricé esto"]) {
    const baja = await escribeYFalla(t, texto);
    await rescatar(t, baja.conv);
    assert.deepEqual([textos(baja.phone), atencion(baja.opp), detenciones(baja.id)], [[], "ia", "1"], texto);
  }
});

test("un «ya lo resolví» o un «número equivocado» con el bot caído lo mira una persona, sin aviso: si se leyó mal, alguien lo ve", async (t) => {
  for (const texto of ["Ya lo resolví, gracias", "Número equivocado"]) {
    const p = await escribeYFalla(t, texto);
    await rescatar(t, p.conv);
    assert.deepEqual([textos(p.phone), atencion(p.opp), detenciones(p.id)], [[], "requiere_humano", "0"], texto);
  }
});

test("lo que dice un audio vale como si lo hubiera escrito", async (t) => {
  const decir = async (dicho: string, modelo: ModeloAgente) => {
    const c = await crearContacto({ area: "civil", rubroId: JURIDICO });
    const conv = await crearConversacion(c.id, { area: "civil" });
    const opp = (await ensureOpportunity({ contactId: c.id, conversationId: conv })).id;
    const fila = await db().from("messages").insert({ conversation_id: conv, direction: "entrante", sender_type: "prospecto", body: "[Audio]", message_type: "audio", audio_texto: dicho, audio_texto_estado: "hecha" } as any);
    assert.equal(fila.error, null, fila.error?.message);
    guion = modelo;
    await callado(t, () => runAgentTurn(conv, { desdeRescate: true }).catch(() => undefined));
    return { ...c, conv, opp };
  };
  const pregunta: ModeloAgente = async () => ({ parts: [{ text: "Entiendo. ¿Querés que te llame un abogado?" }] });
  for (const modelo of [caido, pregunta]) {
    const baja = await decir("No me escriban más.", modelo);
    assert.deepEqual([textos(baja.phone), atencion(baja.opp), detenciones(baja.id)], [[], "ia", "1"]);
    const no = await decir("No me interesa, gracias.", modelo);
    assert.deepEqual([textos(no.phone), detenciones(no.id)], [[DESPEDIDA_ANTE_CIERRE], "0"]);
  }
});

test("si pidió la baja y el modelo contesta otra cosa sin registrarla, no sale nada y queda registrada igual", async (t) => {
  const c = await crearContacto({ area: "civil", rubroId: JURIDICO });
  guion = async () => ({ parts: [{ text: "¿Seguro? ¿Te puedo hacer una pregunta?" }] });
  await handleInboundMessage({ area: "civil", channelType: "whatsapp", externalUserId: c.phone, phone: c.phone, body: "No me escriban más, yo nunca pedí nada", externalMessageId: `wamid.baja.${c.phone}` });
  assert.deepEqual([textos(c.phone), detenciones(c.id)], [[], "1"]);
});

test("un sticker, una reacción o una foto no hacen perder la consulta: el reintento la contesta o la ve una persona", async (t) => {
  const mandar = (p: { phone: string }, messageType: string) =>
    handleInboundMessage({ area: "civil", channelType: "whatsapp", externalUserId: p.phone, phone: p.phone, body: { sticker: "[Sticker]", reaction: "[Reacción 👍]", image: "[Foto]" }[messageType]!, messageType, aiReadable: false, externalMessageId: `wamid.${messageType}.${p.phone}` });
  for (const tipo of ["sticker", "reaction", "image"]) {
    // Llega después de la primera falla: el reintento igual contesta la consulta.
    const a = await escribeYFalla(t, "Tuve un choque, ¿me pueden ayudar?");
    await mandar(a, tipo);
    const antes = textos(a.phone).length;
    guion = async () => ({ parts: [{ text: "Sí, contame qué pasó." }] });
    assert.equal(await rescatar(t, a.conv), a.conv, tipo);
    assert.deepEqual(textos(a.phone).slice(antes), ["Sí, contame qué pasó."], tipo);
    // Llega mientras el reintento está fallando: pasa a una persona, con su aviso.
    const b = await escribeYFalla(t, "Tuve un choque, ¿me pueden ayudar?");
    guion = async () => {
      await mandar(b, tipo);
      throw new Error("se cortó");
    };
    await rescatar(t, b.conv);
    assert.deepEqual([textos(b.phone).at(-1), atencion(b.opp)], [AVISO, "requiere_humano"], tipo);
  }
});

test("una consulta que trae una frase de cierre adentro no se despide: pasa a una persona", async (t) => {
  for (const consulta of ["ya compre el auto y me salio fallado, que hago", "tengo un abogado que no me contesta hace meses"]) {
    const p = await escribeYFalla(t, consulta);
    await rescatar(t, p.conv);
    assert.deepEqual([textos(p.phone), atencion(p.opp)], [[AVISO], "requiere_humano"], consulta);
  }
});

test("una persona que habla de horarios o pide respuesta pronto no se confunde con un contestador", async (t) => {
  for (const consulta of ["El sábado a las 22 hs me chocaron, necesito ayuda lo antes posible", "Vi en www.facebook.com su aviso, qué horarios tienen?", "Gracias por escribirme. Te cuento: tuve un choque el martes a las 18 hs", "Hola, contanos horarios"]) {
    const p = await escribeYFalla(t, consulta, vacio);
    assert.equal(turnos(p.conv), "error", consulta);
    await rescatar(t, p.conv);
    assert.deepEqual([textos(p.phone), atencion(p.opp)], [[AVISO], "requiere_humano"], consulta);
  }
  // Un corte por largo o por seguridad tampoco es una decisión de callar, aunque parezca un contestador.
  const p = await escribeYFalla(t, CONTESTADOR, async () => ({ parts: [], motivoVacio: "fin: MAX_TOKENS" }));
  assert.equal(turnos(p.conv), "error");
});

test("quien pidió la baja queda registrado aunque el bot falle al redactar la disculpa: no recibe «te contacta un asesor»", async (t) => {
  let vuelta = 0;
  const p = await escribeYFalla(t, "Basta, no quiero saber nada con ustedes", async () => {
    if (vuelta++ === 0) return { parts: [{ functionCall: { name: "detener_contacto", args: { motivo: "no_quiere_mensajes", detalle: "Pidió que no le escriban." } } }] };
    throw new Error("se cortó");
  });
  assert.equal(vuelta, 2);
  assert.deepEqual([textos(p.phone), atencion(p.opp)], [[], "ia"]);
  assert.equal(sql(`select count(*) from public.contact_detentions where contact_id = '${p.id}' and lifted_at is null`), "1");
});

test("si no se pudo marcar para una persona, el chat no queda pausado a escondidas y el reintento sigue disponible", async (t) => {
  const p = await escribeYFalla(t, "Necesito hablar con alguien por una estafa");
  const anterior = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    if (url.origin === SUPABASE_URL && url.pathname.endsWith("/opportunities") && url.searchParams.get("select") === "*" && url.searchParams.get("id") === `eq.${p.opp}`) return new Response(JSON.stringify({ code: "57014", message: "falla simulada" }), { status: 500, headers: { "content-type": "application/json" } });
    return anterior(input, init);
  };
  try {
    await rescatar(t, p.conv);
  } finally {
    globalThis.fetch = anterior;
  }
  assert.deepEqual(await chat(p.conv).then((c) => [c.ai_enabled, c.turn_rescue_at]), [true, null]);
  await rescatar(t, p.conv);
  assert.deepEqual([textos(p.phone), atencion(p.opp)], [[AVISO], "requiere_humano"]);
});

test("si la base no autoriza el envío porque no responde, la respuesta se reintenta y sale una sola vez", async (t) => {
  red.fallasRpc.set("claim_ai_send", 99);
  const p = await escribeYFalla(t, "Hola, ¿hacen divorcios?", async () => ({ parts: [{ text: "Sí, contame." }] }));
  red.fallasRpc.clear();
  assert.deepEqual([textos(p.phone), turnos(p.conv)], [[], "error"], "Salud lo cuenta como falla");
  assert.equal(await rescatar(t, p.conv), p.conv);
  assert.deepEqual(textos(p.phone), ["Sí, contame."]);
});

test("si una persona tomó el chat mientras el bot fallaba, el aviso no sale", async (t) => {
  const p = await escribeYFalla(t, "Necesito un abogado");
  guion = async () => {
    await db().from("conversations").update({ ai_enabled: false, status: "requiere_atencion_humana" }).eq("id", p.conv);
    throw new Error("se cortó");
  };
  await rescatar(t, p.conv);
  assert.deepEqual(textos(p.phone), []);
  assert.equal((await chat(p.conv)).ai_enabled, false);
});

test("si mientras el reintento está colgado otro turno ya contestó, la falla no deriva ni manda nada", async (t) => {
  const p = await escribeYFalla(t, "Hola, ¿atienden sucesiones?");
  let primera = true;
  guion = async () => {
    if (!primera) return { parts: [{ text: "Sí, atendemos sucesiones." }] };
    primera = false;
    await handleInboundMessage({ area: "civil", channelType: "whatsapp", externalUserId: p.phone, phone: p.phone, body: "¿Hola?", externalMessageId: `wamid.otro.${p.phone}` });
    throw new Error("se cortó");
  };
  await rescatar(t, p.conv);
  assert.deepEqual(textos(p.phone), ["Sí, atendemos sucesiones."]);
  assert.deepEqual([(await chat(p.conv)).ai_enabled, atencion(p.opp)], [true, "ia"]);
});

test("si la base no deja leer ni derivar, el reintento no se da por usado y el próximo contesta", async (t) => {
  const p = await escribeYFalla(t, "¿Cuánto tarda un juicio laboral?");
  guion = async () => ({ parts: [{ text: "Depende del caso." }] });
  let lecturas = 0;
  const anterior = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    // La primera es la del rescate, que sí puede leer; la que falla es la de antes de responder.
    const antesDeResponder = url.pathname.endsWith("/messages") && url.searchParams.get("select") === COLUMNAS_DE_ESPERA.replace(/\s/g, "") && lecturas++ > 0;
    const alDerivar = url.pathname.endsWith("/opportunities") && url.searchParams.get("select") === "*" && url.searchParams.get("id") === `eq.${p.opp}`;
    if (url.origin === SUPABASE_URL && (antesDeResponder || alDerivar)) return new Response(JSON.stringify({ code: "57014", message: "falla simulada" }), { status: 500, headers: { "content-type": "application/json" } });
    return anterior(input, init);
  };
  try {
    assert.equal(await rescatar(t, p.conv), null);
  } finally {
    globalThis.fetch = anterior;
  }
  assert.deepEqual([textos(p.phone).length, atencion(p.opp), (await chat(p.conv)).turn_rescue_at], [0, "ia", null]);
  assert.equal(await rescatar(t, p.conv), p.conv);
  assert.deepEqual(textos(p.phone), ["Depende del caso."]);
});

test("«Devolver al bot»: si no puede contestar, el panel dice que el chat sigue con vos y no sale ningún aviso", async (t) => {
  const devolver = async (opp: string) => (await accionOportunidad(pedido("http://local/api", { method: "POST", body: JSON.stringify({ accion: "atencion", estado: "ia" }) }), { params: Promise.resolve({ id: opp }) })).json();
  const p = await escribeYFalla(t, "Hola, necesito asesoramiento");
  sql(`update public.conversations set ai_enabled = false where id = '${p.conv}'`);
  assert.deepEqual(await callado(t, () => devolver(p.opp)), { ok: true, respondio: false, sigue_con_persona: true, sin_contestar: true });
  assert.deepEqual([(await chat(p.conv)).ai_enabled, atencion(p.opp), textos(p.phone).length], [false, "requiere_humano", 0]);

  const q = await escribeYFalla(t, "Hola, necesito otra cosa");
  sql(`update public.conversations set ai_enabled = false where id = '${q.conv}'`);
  guion = async () => ({ parts: [{ text: "Contame." }] });
  assert.deepEqual(await devolver(q.opp), { ok: true, respondio: true, sigue_con_persona: false, sin_contestar: false });
  assert.deepEqual(textos(q.phone), ["Contame."]);

  // Contestó y en la misma respuesta lo pasó a una persona: las dos cosas son ciertas.
  const d = await escribeYFalla(t, "Quiero hablar con un abogado");
  sql(`update public.conversations set ai_enabled = false where id = '${d.conv}'`);
  let vuelta = 0;
  guion = async () => (vuelta++ ? { parts: [{ text: "Listo, en breve te contacta alguien del equipo." }] } : { parts: [{ functionCall: { name: "escalar_a_humano", args: { motivo: "pide_persona", detalle: "Quiere hablar con un abogado." } } }] });
  assert.deepEqual(await devolver(d.opp), { ok: true, respondio: true, sigue_con_persona: true, sin_contestar: false });
  assert.deepEqual(textos(d.phone), ["Listo, en breve te contacta alguien del equipo."]);

  // Del otro lado hay un contestador: el bot vuelve a atender, pero no dice que le contestó.
  const r = await escribeYFalla(t, CONTESTADOR, caido);
  sql(`update public.conversations set ai_enabled = false where id = '${r.conv}'`);
  guion = vacio;
  assert.deepEqual(await devolver(r.opp), { ok: true, respondio: false, sigue_con_persona: false, sin_contestar: true });
});

test("sin crédito de IA: el aviso sale en el mismo turno, sin esperar el reintento", async (t) => {
  const p = await escribeYFalla(t, "Me echaron del trabajo", async () => {
    throw new Error('{"error":{"code":402,"message":"Your prepayment credits are depleted.","status":"RESOURCE_EXHAUSTED"}}');
  });
  assert.deepEqual(textos(p.phone), [AVISO]);
  assert.deepEqual([(await chat(p.conv)).ai_enabled, atencion(p.opp)], [false, "requiere_humano"]);
});

test("sin crédito y con dos mensajes seguidos: los dos turnos fallan a la vez y sale un solo aviso (seis rondas)", async (t) => {
  guion = async () => {
    throw new Error('{"error":{"code":402,"message":"Your prepayment credits are depleted.","status":"RESOURCE_EXHAUSTED"}}');
  };
  for (let ronda = 0; ronda < 6; ronda++) {
    const c = await crearContacto({ area: "civil", rubroId: JURIDICO });
    const conv = await crearConversacion(c.id, { area: "civil" });
    await ensureOpportunity({ contactId: c.id, conversationId: conv });
    const fila = (body: string, hace: number) => ({ conversation_id: conv, direction: "entrante", sender_type: "prospecto", body, created_at: new Date(Date.now() - hace).toISOString() });
    const cargados = await db().from("messages").insert([fila("Hola", 2000), fila("¿Están?", 1000)] as any);
    assert.equal(cargados.error, null, cargados.error?.message);
    await callado(t, () => Promise.allSettled([runAgentTurn(conv), runAgentTurn(conv)]));
    assert.deepEqual(textos(c.phone), [AVISO], `ronda ${ronda + 1}`);
    assert.equal((await chat(conv)).ai_enabled, false);
  }
});

const SIN_CREDITO = '{"error":{"code":402,"message":"Your prepayment credits are depleted.","status":"RESOURCE_EXHAUSTED"}}';
const escribir = (p: { phone: string }, body: string, mas: Record<string, unknown> = {}) =>
  handleInboundMessage({ area: "civil", channelType: "whatsapp", externalUserId: p.phone, phone: p.phone, body, externalMessageId: `wamid.mas.${p.phone}.${Math.random()}`, ...mas });
/** Cambia lo que contesta la base para los pedidos que elija `ante`, mientras dura `hacer`. */
async function conLaBase<T>(ante: (url: URL, metodo: string) => Response | null, hacer: () => Promise<T>): Promise<T> {
  const anterior = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    const metodo = String(init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    return (url.origin === SUPABASE_URL ? ante(url, metodo) : null) ?? anterior(input, init);
  };
  try {
    return await hacer();
  } finally {
    globalThis.fetch = anterior;
  }
}
const fallaDeBase = () => new Response(JSON.stringify({ code: "57014", message: "falla simulada" }), { status: 500, headers: { "content-type": "application/json" } });

test("la baja partida en dos mensajes («no me escriban más» + «gracias») vale igual, conteste o falle el modelo", async (t) => {
  for (const modelo of [caido, async () => ({ parts: [{ text: "¡De nada! ¿Te ayudo con algo más?" }] })] as ModeloAgente[]) {
    const c = await crearContacto({ area: "civil", rubroId: JURIDICO });
    const conv = await crearConversacion(c.id, { area: "civil" });
    const opp = (await ensureOpportunity({ contactId: c.id, conversationId: conv })).id;
    const hace = (seg: number) => new Date(Date.now() - seg * 1000).toISOString();
    const cargados = await db().from("messages").insert([
      { conversation_id: conv, direction: "entrante", sender_type: "prospecto", body: "No me escriban más", message_type: "text", created_at: hace(9) },
      { conversation_id: conv, direction: "entrante", sender_type: "prospecto", body: "[Sticker]", message_type: "sticker", created_at: hace(6) },
      { conversation_id: conv, direction: "entrante", sender_type: "prospecto", body: "gracias", message_type: "text", created_at: hace(3) },
    ] as any);
    assert.equal(cargados.error, null, cargados.error?.message);
    guion = modelo;
    await callado(t, () => runAgentTurn(conv).catch(() => undefined));
    assert.deepEqual([textos(c.phone), atencion(opp), detenciones(c.id)], [[], "ia", "1"]);
  }
});

test("la baja queda registrada aunque el bot ya haya usado herramientas antes de fallar", async (t) => {
  let vuelta = 0;
  const p = await escribeYFalla(t, "No me escriban más, yo nunca pedí nada", async () => {
    if (vuelta++ === 0) return { parts: [{ functionCall: { name: "herramienta_inventada", args: {} } }] };
    throw new Error("se cortó");
  });
  assert.equal(vuelta, 2);
  assert.deepEqual([textos(p.phone), detenciones(p.id), (await chat(p.conv)).ai_enabled], [[], "1", true]);
});

test("si la base falla al registrar la baja se prueba de nuevo; si no hay caso, lo carga una persona", async (t) => {
  let fallas = 0;
  const altaDeDetencion = (cuantas: number) => (url: URL, metodo: string) => (metodo === "POST" && url.pathname.endsWith("/contact_detentions") && fallas < cuantas ? (fallas++, fallaDeBase()) : null);
  const a = await conLaBase(altaDeDetencion(2), () => escribeYFalla(t, "No me escriban más, yo nunca pedí nada"));
  assert.equal(fallas, 2);
  assert.deepEqual([textos(a.phone), detenciones(a.id), atencion(a.opp)], [[], "1", "ia"]);
  fallas = 0;
  const b = await conLaBase(altaDeDetencion(99), () => escribeYFalla(t, "No me escriban más, yo nunca pedí nada"));
  assert.deepEqual([textos(b.phone), detenciones(b.id), atencion(b.opp), (await chat(b.conv)).ai_enabled], [[], "0", "requiere_humano", false]);
});

test("lo que puede ser un rechazo lo mira una persona, sin mandarle el aviso y sin detenerlo", async (t) => {
  for (const texto of ["No me escriban más, cuando quiera yo les escribo", "Al final no", "Ok, gracias", "Ya tengo abogado laboral, esto es por un choque"]) {
    const p = await escribeYFalla(t, texto);
    await rescatar(t, p.conv);
    assert.deepEqual([textos(p.phone), atencion(p.opp), detenciones(p.id)], [[], "requiere_humano", "0"], texto);
  }
});

test("sin crédito y con el «no» en dos mensajes, sale una sola despedida", async (t) => {
  const c = await crearContacto({ area: "civil", rubroId: JURIDICO });
  await crearConversacion(c.id, { area: "civil" });
  let primera = true;
  guion = async () => {
    if (primera) {
      primera = false;
      await escribir(c, "gracias").catch(() => null);
    }
    throw new Error(SIN_CREDITO);
  };
  await callado(t, () => escribir(c, "No me interesa").catch(() => null));
  assert.deepEqual(textos(c.phone), [DESPEDIDA_ANTE_CIERRE]);
});

test("con el tope de gasto: la baja se registra, la duda la ve una persona y la consulta recibe el aviso", async (t) => {
  const alTope = (url: URL) => (url.pathname.endsWith("/rpc/gasto_gemini_resumen") ? new Response(JSON.stringify([{ rubro_id: JURIDICO, tokens_entrada_dia: 0, tokens_salida_dia: 0, tokens_entrada_mes: 9e11, tokens_salida_mes: 9e11 }]), { status: 200, headers: { "content-type": "application/json" } }) : null);
  const previas = llamadas;
  try {
    await conLaBase(alTope, async () => {
      vaciarCachePresupuesto();
      const baja = await escribeYFalla(t, "No me escriban más, yo nunca pedí nada");
      assert.deepEqual([textos(baja.phone), detenciones(baja.id), atencion(baja.opp)], [[], "1", "ia"]);
      const duda = await escribeYFalla(t, "Al final no");
      assert.deepEqual([textos(duda.phone), detenciones(duda.id), atencion(duda.opp)], [[], "0", "requiere_humano"]);
      const consulta = await escribeYFalla(t, "Me echaron del trabajo, ¿me pueden ayudar?");
      assert.deepEqual([textos(consulta.phone), atencion(consulta.opp)], [[AVISO], "requiere_humano"]);
    });
  } finally {
    vaciarCachePresupuesto();
  }
  assert.equal(llamadas, previas, "con el tope alcanzado no se llama a la IA");
});

test("una foto con texto es una consulta: si el bot falla, el reintento la contesta", async (t) => {
  const c = await crearContacto({ area: "civil", rubroId: JURIDICO });
  const conv = await crearConversacion(c.id, { area: "civil" });
  await ensureOpportunity({ contactId: c.id, conversationId: conv });
  guion = caido;
  await callado(t, () => escribir(c, "[Foto] ¿Me sirve este recibo?", { messageType: "image", aiReadable: false, metadata: { epigrafe: "¿Me sirve este recibo?" } }).catch(() => null));
  envejecer(conv);
  guion = async () => ({ parts: [{ text: "Sí, contame qué pasó." }] });
  assert.equal(await rescatar(t, conv), conv);
  assert.deepEqual(textos(c.phone), ["Sí, contame qué pasó."]);
});

test("en Jurídico, quien quiere denunciar una estafa no se toma por una amenaza: el bot lo atiende", async () => {
  guion = async () => ({ parts: [{ text: "Lamento lo que pasó. ¿Cuándo fue?" }] });
  for (const texto of ["quiero hacer la denuncia por estafa", "fui a defensa del consumidor y no me resolvieron nada", "Son unos ladrones, no me pagaron las vacaciones"]) {
    const c = await crearContacto({ area: "civil", rubroId: JURIDICO });
    await escribir(c, texto);
    assert.deepEqual([textos(c.phone), detenciones(c.id)], [["Lamento lo que pasó. ¿Cuándo fue?"], "0"], texto);
  }
});

test("después de pedir la baja, una consulta nueva se contesta: el pedido de antes no la calla", async () => {
  const c = await crearContacto({ area: "civil", rubroId: JURIDICO });
  guion = async () => ({ parts: [{ text: "Lamento lo del choque. ¿Estás bien?" }] });
  await escribir(c, "No me escriban más");
  assert.deepEqual([textos(c.phone), detenciones(c.id)], [[], "1"]);
  await escribir(c, "Hola, perdón. Ayer me chocaron el auto y estoy lastimado");
  assert.deepEqual(textos(c.phone), ["Lamento lo del choque. ¿Estás bien?"]);
});

test("26/12: lo que entra con las respuestas en pausa se contesta al reanudar, una sola vez", async (t) => {
  const c = await crearContacto({ area: "civil", rubroId: JURIDICO });
  const conv = await crearConversacion(c.id, { area: "civil" });
  guion = async () => ({ parts: [{ text: "Hola, contame qué pasó." }] });
  await fijarPausa(CON_PAUSA);
  try {
    await handleInboundMessage({ area: "civil", channelType: "whatsapp", externalUserId: c.phone, phone: c.phone, body: "Hola, tuve un accidente de trabajo", externalMessageId: `wamid.pausa.${c.phone}` });
    envejecer(conv);
    assert.equal(await rescatar(t, conv), null);
    assert.deepEqual(textos(c.phone), [], "en pausa no sale nada");
    assert.equal((await chat(conv)).turn_rescue_at, null, "la pausa no gasta el único rescate");
  } finally {
    await fijarPausa(SIN_PAUSA);
  }
  assert.equal(await rescatar(t, conv), conv);
  await rescatar(t, conv);
  assert.equal(textos(c.phone).length, 1);
});
