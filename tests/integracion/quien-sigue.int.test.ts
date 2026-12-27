/**
 * 25/12 · Reabrir con plantilla y quién sigue (plano 04, lote 4C), por la ruta real y contra PostgreSQL y PostgREST: qué
 * queda en el chat con cada resultado de Meta y las dos carreras (contesta mientras sale la plantilla y justo después de
 * encender el asistente). Datos inventados; Meta y el modelo, simulados: nada sale afuera.
 */
import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { RedSimulada, SIN_PAUSA, CON_PAUSA, crearContacto, crearConversacion, db, esperarApi, fijarPausa, pedido, prepararSesionDePrueba, sql, sqlAparte } from "./soporte/entorno";
import { runAgentTurn, usarModeloAgente } from "@/lib/ai-agent/agent";
import { rescatarConversacion } from "@/lib/ai-agent/rescate";
import { handleInboundMessage } from "@/lib/inbound";
import { sendOutboundMessage } from "@/lib/messaging";
import { ensureOpportunity } from "@/lib/opportunities";
import { analyzeTemplate } from "@/lib/plantillas/catalogo";
import { RUBRO_IDS } from "@/lib/rubros";
import { GET, POST } from "@/app/api/conversations/[id]/plantilla/route";
import { contextoDeReapertura, enviarReapertura } from "@/lib/chat/reapertura-servidor";

type Area = "civil" | "marketing";
const RUBRO = { civil: RUBRO_IDS.juridico, marketing: RUBRO_IDS.marketing };
const PERFIL = { civil: "juridico", marketing: "marketing" };
const WABA = { civil: "200000000000071", marketing: "200000000000072" };
const CLAVE = { civil: "PRUEBA_SIGUE_CIVIL", marketing: "PRUEBA_SIGUE_MKT" };
const DEL_BOT = "¡Hola! Seguimos por acá.";
const RECHAZO = { status: 400, body: { error: { message: "No se puede", code: 131026 } } };

for (const a of ["civil", "marketing"] as const) {
  process.env[`${CLAVE[a]}_PHONE_NUMBER_ID`] = `1${WABA[a].slice(1)}`;
  process.env[`${CLAVE[a]}_ACCESS_TOKEN`] = "token-de-prueba";
  process.env[`${CLAVE[a]}_WABA_ID`] = WABA[a];
}

let red: RedSimulada;
const linea = {} as Record<Area, string>;
const plantilla = {} as Record<string, string>;
const enMeta = new Map<string, unknown>();
/** Se corre después de que la base encendió el asistente y antes de que el servidor siga. */
let alEncender: (() => Promise<void>) | null = null;
let encendidos: string[] = [];

async function ok<T>(p: PromiseLike<{ data: T; error: any }>): Promise<any> {
  const r = await p;
  assert.equal(r.error, null, r.error?.message);
  return r.data;
}

before(async () => {
  red = new RedSimulada();
  const base = globalThis.fetch;
  globalThis.fetch = (async (i: any, o: any) => {
    const u = new URL(String(i?.url ?? i));
    if (u.hostname === "graph.facebook.com" && u.pathname.endsWith("/message_templates")) {
      const t = enMeta.get(u.searchParams.get("name") ?? "");
      return Response.json({ data: t ? [t] : [] });
    }
    const r = await base(i, o);
    if (u.pathname === "/rest/v1/conversations" && String(o?.method).toUpperCase() === "PATCH" && String(o?.body).includes('"ai_enabled":true')) {
      encendidos.push(u.searchParams.get("id")?.slice(3) ?? "");
      const hacer = alEncender;
      alEncender = null;
      await hacer?.();
    }
    return r;
  }) as typeof fetch;
  await esperarApi();
  await prepararSesionDePrueba();
  usarModeloAgente(async () => {
    await new Promise((sigue) => setTimeout(sigue, 40));
    return { parts: [{ text: DEL_BOT }] };
  });
  const s = db();
  for (const a of ["civil", "marketing"] as const) {
    sql(`insert into public.ai_agents (area, display_name, system_prompt, active) values ('${a}', 'Agente de prueba', 'Prueba.', true) on conflict (area) do update set active = true`);
    sql(`update public.rubros set brand_name = 'Marca ${a}', agent_presentation_name = 'Asesor de Prueba', inbound_24h_enabled = true where id = '${RUBRO[a]}'`);
    linea[a] = (await ok(s.from("profile_lines").insert({ rubro_id: RUBRO[a], area: a, label: `Línea ${a}`, credential_key: CLAVE[a], answers_with_agent: true, use_for_campaigns: false }).select("id").single())).id;
    const prefijo = a === "civil" ? "jur" : "mkt";
    for (const [nombre, texto] of [[`${prefijo}_otra`, "Hola {{1}}, retomamos tu consulta."], [`${prefijo}_saludo_corto_b`, "Hola {{1}}, ¿cómo estás? Te escribo de {{2}} para retomar tu consulta."]]) {
      const meta = { id: `meta-${nombre}`, name: nombre, language: "es_AR", status: "APPROVED", category: "MARKETING", components: [{ type: "BODY", text: texto, example: { body_text: [["Ana", "Marca"].slice(0, texto.includes("{{2}}") ? 2 : 1)] } }] };
      enMeta.set(nombre, meta);
      const an = analyzeTemplate(meta as any);
      plantilla[nombre] = (await ok(s.from("whatsapp_templates").insert({ waba_id: WABA[a], meta_template_id: meta.id, name: nombre, language: meta.language, category: meta.category, status: meta.status, parameter_format: an.format, components: meta.components, body_text: an.bodyText, variables: an, campaign_compatible: an.campaignCompatible, incompatibilities: an.incompatibilities } as any).select("id").single())).id;
    }
  }
});
beforeEach(async () => {
  red.alRecibirEnvio = null;
  red.demoraEnvioMs = 0;
  alEncender = null;
  encendidos = [];
  await fijarPausa(SIN_PAUSA);
});
after(() => {
  for (const a of ["civil", "marketing"] as const) {
    sql(`update public.ai_agents set active = false where area = '${a}'; update public.rubros set inbound_24h_enabled = false where id = '${RUBRO[a]}'; update public.profile_lines set active = false where credential_key = '${CLAVE[a]}'`);
  }
  usarModeloAgente(null);
  red.restaurar();
});

const TOMADO = { ai_enabled: false, status: "requiere_atencion_humana", human_takeover_at: "2026-12-20T12:00:00+00:00" };
const DEL_ASISTENTE = { ai_enabled: true, status: "en_conversacion", human_takeover_at: null };

/** Una persona que escribió hace dos días. */
async function caso({ area = "civil" as Area, previo = TOMADO as Record<string, unknown>, atencion = "ia" } = {}) {
  const c = await crearContacto({ area, rubroId: RUBRO[area], nombre: "Ana Prueba" });
  const conv = await crearConversacion(c.id, { area });
  await ok(db().from("conversations").update({ line_id: linea[area], ...previo }).eq("id", conv));
  await ok(db().from("messages").insert({ conversation_id: conv, sender_type: "prospecto", direction: "entrante", body: "Hola", message_type: "text", created_at: new Date(Date.now() - 48 * 3_600_000).toISOString() }));
  const opp = (await ensureOpportunity({ contactId: c.id, conversationId: conv })).id;
  await ok(db().from("opportunities").update({ attention_state: atencion }).eq("id", opp));
  encendidos = encendidos.filter((x) => x !== conv);
  return { ...c, conv, opp, area };
}
type Caso = Awaited<ReturnType<typeof caso>>;

const params = (id: string) => ({ params: Promise.resolve({ id }) });
async function mandar(c: Caso, quien_sigue: unknown, extra: Record<string, unknown> = {}) {
  const template_id = plantilla[c.area === "civil" ? "jur_otra" : "mkt_otra"];
  const r = await POST(pedido("http://panel.invalid/x", { method: "POST", body: JSON.stringify({ template_id, valores: [], confirmar: true, quien_sigue, perfil: PERFIL[c.area], ...extra }) }), params(c.conv));
  return { status: r.status, d: (await r.json()) as any };
}
async function ver(c: Caso, perfil: string | null = PERFIL[c.area]) {
  const r = await GET(pedido(`http://panel.invalid/x${perfil ? `?perfil=${perfil}` : ""}`), params(c.conv));
  return { status: r.status, d: (await r.json()) as any };
}
const chat = async (c: Caso) => (await ok(db().from("conversations").select("ai_enabled, status, human_takeover_at").eq("id", c.conv).single())) as any;
const atencion = (c: Caso) => sql(`select attention_state from public.opportunities where id = '${c.opp}'`);
const enElChat = async (c: Caso) => (await ok(db().from("messages").select("body, metadata, created_at, delivery_status_at").eq("conversation_id", c.conv).contains("metadata", { reapertura: true }))) as any[];
const salidas = (c: Caso, tipo: string) => red.enviosA(c.phone).filter((e) => e.type === tipo);
const escribe = (c: Caso, body = "Hola, sí, contame") =>
  handleInboundMessage({ area: c.area, channelType: "whatsapp", externalUserId: c.phone, phone: c.phone, body, externalMessageId: `wamid.${randomUUID()}`, lineId: linea[c.area] });
/** El pedido que toma el chat para mandar la plantilla. */
const tomaElChat = (u: string, o: any) => u.includes("/rest/v1/conversations?") && String(o?.method).toUpperCase() === "PATCH" && String(o?.body).includes('"ai_ack_token":null');
/** Manda con algo en el medio de un pedido a la base o a Meta: recibe la dirección, el pedido y cómo seguir. */
async function conRed<T>(medio: (u: string, o: any, seguir: () => Promise<Response>) => Promise<Response>, hacer: () => Promise<T>): Promise<T> {
  const real = globalThis.fetch;
  globalThis.fetch = ((i: any, o: any) => medio(decodeURIComponent(String(i?.url ?? i)), o, () => real(i, o))) as typeof fetch;
  try {
    return await hacer();
  } finally {
    globalThis.fetch = real;
  }
}
const FALLA = () => Response.json({ message: "falla de prueba" }, { status: 500 });
/** Errores esperados: no ensucian la salida. */
function callado(t: { mock: any }) {
  t.mock.method(console, "error", () => {});
  t.mock.method(console, "warn", () => {});
}
/** Nada salió: el chat, la atención y el historial están como antes. */
async function sigueComoEstaba(c: Caso, previo: Record<string, unknown>, atencionAntes = "ia") {
  const f = await chat(c);
  assert.deepEqual([f.ai_enabled, f.status, f.human_takeover_at], [previo.ai_enabled, previo.status, previo.human_takeover_at]);
  assert.equal(atencion(c), atencionAntes);
  assert.deepEqual(await enElChat(c), [], "sin elección guardada");
  // Si estaba con el asistente vuelve a él una vez, y no por la elección.
  assert.equal(encendidos.filter((x) => x === c.conv).length, previo.ai_enabled ? 1 : 0);
}

test("seguir yo: el asistente queda apagado y, cuando contesta, no responde", async () => {
  const c = await caso({ previo: DEL_ASISTENTE });
  const r = await mandar(c, "persona");
  assert.deepEqual([r.status, r.d.quienSigue, r.d.aviso], [200, "persona", null], JSON.stringify(r.d));
  assert.equal((await chat(c)).ai_enabled, false);
  assert.equal((await enElChat(c))[0].metadata.quien_sigue, "persona");
  await escribe(c);
  assert.equal(salidas(c, "text").length, 0);
});

test("sin elección (la propuesta de Jarvis), sigue una persona como hasta ahora", async () => {
  const c = await caso();
  const r = await mandar(c, undefined);
  assert.deepEqual([r.status, r.d.quienSigue], [200, "persona"]);
  assert.equal((await mandar(c, "ia")).status, 400, "una elección que no existe se rechaza");
});

test("seguir el asistente: se enciende solo después del sí de Meta, la atención vuelve a él y contesta una vez", async () => {
  for (const espera of ["requiere_humano", "humano_en_curso"]) {
    const c = await caso({ atencion: espera });
    let durante: any;
    red.alRecibirEnvio = async (e) => {
      if (e.to === c.phone && e.type === "template") durante = [await chat(c), encendidos.includes(c.conv), await enElChat(c)];
    };
    const antes = Date.now();
    const r = await mandar(c, "asistente");
    assert.deepEqual([r.status, r.d.quienSigue, r.d.aviso], [200, "asistente", null], JSON.stringify(r.d));
    assert.deepEqual([durante[0].ai_enabled, durante[1], durante[2].length], [false, false, 0], "mientras Meta no contesta, el chat está tomado");
    const f = await chat(c);
    assert.deepEqual([f.ai_enabled, f.status, f.human_takeover_at, atencion(c)], [true, "en_conversacion", null, "ia"]);
    const [m] = await enElChat(c);
    assert.equal(m.metadata.quien_sigue, "asistente");
    assert.equal(Date.parse(m.created_at), Date.parse(m.delivery_status_at));
    assert.ok(Date.parse(m.created_at) >= antes);
    assert.equal(sql(`select after->>'quien_sigue' || ' ' || (after->>'quedo_con') from public.ops_change_log where action = 'reabrir_con_plantilla' and target = 'conversations:${c.conv}'`), "asistente asistente");
    await escribe(c);
    assert.deepEqual(salidas(c, "text").map((e) => e.body.text.body), [DEL_BOT]);
  }
});

test("Meta la rechaza: el chat vuelve como estaba, lo tuviera quien lo tuviera, y se puede reintentar enseguida", async (t) => {
  callado(t);
  for (const previo of [TOMADO, DEL_ASISTENTE, { ...TOMADO, human_takeover_at: null }]) {
    const c = await caso({ previo, atencion: "requiere_humano" });
    red.responder(c.phone, RECHAZO);
    const r = await mandar(c, "asistente");
    assert.deepEqual([r.status, r.d.incierto], [502, false], JSON.stringify(r.d));
    await sigueComoEstaba(c, previo, "requiere_humano");
    assert.equal((await mandar(c, "asistente")).status, 200);
  }
});

test("se corta: queda con la persona, no se sabe si salió y un reintento inmediato no manda otra", async (t) => {
  callado(t);
  const c = await caso({ previo: DEL_ASISTENTE });
  red.responder(c.phone, { red: "sin_respuesta" });
  const r = await mandar(c, "asistente");
  assert.deepEqual([r.status, r.d.incierto], [502, true]);
  assert.equal((await chat(c)).ai_enabled, false);
  assert.deepEqual([encendidos.includes(c.conv), (await enElChat(c)).length], [false, 0]);
  assert.equal((await mandar(c, "asistente")).status, 429);
  assert.equal(salidas(c, "template").length, 1);
});

test("frenado por el entorno, antes de empezar o a mitad de camino: no salió y todo sigue como estaba", async (t) => {
  callado(t);
  const env = process.env.VERCEL_ENV;
  t.after(() => { if (env === undefined) delete process.env.VERCEL_ENV; else process.env.VERCEL_ENV = env; });
  const real = globalThis.fetch;
  t.after(() => { globalThis.fetch = real; });
  // El entorno pasa a frenar en cada paso: al comprobar el negocio (ni se empieza) y con el chat ya tomado, donde frena
  // el candado del punto de salida (`SalidaFrenadaError`).
  for (const [paso, estado] of [["/rest/v1/conversations?select=id%2Ccontacts%28area%29", 409], ["toma", 502]] as const) {
    for (const previo of [DEL_ASISTENTE, TOMADO]) {
      const c = await caso({ previo });
      globalThis.fetch = (async (i: any, o: any) => {
        const res = await real(i, o);
        if (paso === "toma" ? tomaElChat(String(i?.url ?? i), o) : String(i?.url ?? i).includes(paso)) process.env.VERCEL_ENV = "preview";
        return res;
      }) as typeof fetch;
      const r = await mandar(c, "asistente");
      globalThis.fetch = real;
      delete process.env.VERCEL_ENV;
      assert.deepEqual([r.status, r.d.incierto], [estado, false], `${paso} ${JSON.stringify(r)}`);
      assert.match(r.d.error, /^No salió: estás en la preview/);
      const f = await chat(c);
      assert.deepEqual([f.ai_enabled, f.status, f.human_takeover_at, (await enElChat(c)).length, red.enviosA(c.phone).length], [previo.ai_enabled, previo.status, previo.human_takeover_at, 0, 0]);
    }
  }
});

test("captado: no deja elegir asistente aunque el pedido venga armado a mano; en Marketing con presupuesto pedido, sí", async () => {
  const c = await caso();
  await ok(db().from("opportunities").update({ capture_state: "captado" }).eq("id", c.opp));
  const { d } = await ver(c);
  assert.deepEqual([d.asistente.puede, d.asistente.texto], [false, "Ya está captado: sus mensajes los atendés vos"]);
  const r = await mandar(c, "asistente");
  assert.equal(r.status, 409);
  assert.match(r.d.error, /Ya está captado/);
  assert.equal(red.enviosA(c.phone).length, 0);
  assert.equal((await mandar(c, "persona")).status, 200, "seguir él, siempre");

  const m = await caso({ area: "marketing" });
  await ok(db().from("opportunities").update({ capture_state: "captado" }).eq("id", m.opp));
  assert.equal((await ver(m)).d.asistente.puede, false);
  await ok(db().from("marketing_leads").insert({ contact_id: m.id, source_kind: "directa", sale_stage: "presupuesto_pedido" } as any));
  assert.equal((await ver(m)).d.asistente.puede, true);
  assert.equal((await mandar(m, "asistente")).d.quienSigue, "asistente");
});

test("los demás motivos salen de la base: detenido, reclamo, asistente apagado, pausa, línea y horario", async (t) => {
  callado(t);
  const motivo = async (c: Caso) => (await ver(c)).d.asistente;
  const c = await caso();
  assert.deepEqual(await motivo(c), { puede: true, aviso: null });
  sql(`update public.rubros set inbound_24h_enabled = false where id = '${RUBRO.civil}'`);
  assert.match((await motivo(c)).aviso, /Fuera de horario/);
  sql(`update public.rubros set inbound_24h_enabled = true where id = '${RUBRO.civil}'`);
  await ok(db().from("profile_lines").update({ answers_with_agent: false }).eq("id", linea.civil));
  assert.equal((await motivo(c)).motivo, "linea_sin_asistente");
  await ok(db().from("profile_lines").update({ answers_with_agent: true }).eq("id", linea.civil));
  await fijarPausa(CON_PAUSA);
  assert.equal((await motivo(c)).motivo, "respuestas_en_pausa");
  await fijarPausa(SIN_PAUSA);
  sql(`update public.ai_agents set active = false where area = 'civil'`);
  assert.equal((await motivo(c)).motivo, "asistente_apagado");
  sql(`update public.ai_agents set active = true where area = 'civil'`);
  await ok(db().from("incidences" as any).insert({ rubro_id: RUBRO.civil, kind: "crisis", contact_id: c.id, conversation_id: c.conv, detail: {}, created_by: "sistema" } as any));
  assert.equal((await motivo(c)).motivo, "lo_atiende_una_persona");
  const d = await caso();
  await ok(db().from("contact_detentions").insert({ rubro_id: RUBRO.civil, contact_id: d.id, phone_normalized: d.phone, motive: "desinteres", motives: ["desinteres"], source: "operador", evidence: {}, created_by: "operador" } as any));
  assert.equal((await motivo(d)).motivo, "lo_atiende_una_persona");
  // Una lectura fallida nunca habilita al asistente.
  const real = globalThis.fetch;
  globalThis.fetch = (async (i: any, o: any) => (String(i?.url ?? i).includes("/rest/v1/incidences") ? Response.json({ message: "falla de prueba" }, { status: 500 }) : real(i, o))) as typeof fetch;
  try {
    assert.equal((await motivo(await caso())).motivo, "sin_comprobar");
  } finally {
    globalThis.fetch = real;
  }
});

test("con el negocio de otro chat: 403 al leer y al mandar; sin negocio, como hasta ahora", async () => {
  const c = await caso();
  assert.equal((await ver(c, "marketing")).status, 403);
  assert.equal((await ver(c, "inventado")).status, 400);
  assert.equal((await ver(c, null)).status, 200);
  assert.equal((await mandar(c, "persona", { perfil: "marketing" })).status, 403);
  assert.equal(red.enviosA(c.phone).length, 0);
  assert.deepEqual((await chat(c)).human_takeover_at, TOMADO.human_takeover_at);
});

test("dos clics a la vez mandan una (ni dos ni ninguna)", async () => {
  red.demoraEnvioMs = 100;
  for (let i = 0; i < 4; i++) {
    const c = await caso();
    const r = await Promise.all([mandar(c, "asistente"), mandar(c, i % 2 ? "persona" : "asistente"), mandar(c, "asistente")]);
    assert.deepEqual(r.map((x) => x.status).sort(), [200, 429, 429], JSON.stringify(r));
    assert.equal(salidas(c, "template").length, 1);
  }
});

test("el saludo corto viene elegido solo y el {{2}} del repuesto sale con la marca, también asignado a la línea", async () => {
  const c = await caso();
  const primera = (await ver(c)).d.plantillas[0];
  assert.deepEqual([primera.nombre, primera.vistaPrevia], ["jur_saludo_corto_b", "Hola Ana, ¿cómo estás? Te escribo de Marca civil para retomar tu consulta."]);
  await ok(db().from("template_assignments").insert({ rubro_id: RUBRO.civil, line_id: linea.civil, purpose: "reapertura", template_id: plantilla.jur_saludo_corto_b, variable_sources: ["contacto.nombre", "perfil.presentacion"] } as any));
  await mandar(c, "persona", { template_id: plantilla.jur_saludo_corto_b });
  assert.deepEqual(salidas(c, "template")[0].body.template.components[0].parameters.map((p: any) => p.text), ["Ana", "Marca civil"]);
});

// ------------------------------------------------------------------ carreras

test("carrera 1: contesta mientras sale la plantilla, antes de guardarla: una sola contestación y queda después de la plantilla", async () => {
  const c = await caso({ atencion: "requiere_humano" });
  red.alRecibirEnvio = async (e) => {
    if (e.to !== c.phone || e.type !== "template") return;
    const r: any = await escribe(c);
    assert.equal(r.respuesta.motivo, "chat_tomado", "la recepción no lo atiende: el chat está tomado");
  };
  const r = await mandar(c, "asistente");
  assert.deepEqual([r.status, r.d.quienSigue], [200, "asistente"], JSON.stringify(r.d));
  assert.deepEqual(salidas(c, "text").map((e) => e.body.text.body), [DEL_BOT]);
  const orden = await ok(db().from("messages").select("direction").eq("conversation_id", c.conv).order("created_at", { ascending: true }));
  assert.deepEqual((orden as any[]).map((m) => m.direction), ["entrante", "saliente", "entrante", "saliente"]);
  await rescatarConversacion(c.conv, new Date(), { minMin: 0 });
  assert.equal(salidas(c, "text").length, 1, "el latido no la repite");
});

test("la misma carrera, siguiendo él: no contesta nadie y su mensaje queda como lo último", async () => {
  const c = await caso();
  red.alRecibirEnvio = async (e) => { if (e.to === c.phone && e.type === "template") await escribe(c); };
  await mandar(c, "persona");
  assert.equal(salidas(c, "text").length, 0);
  const u = await ok(db().from("messages").select("direction").eq("conversation_id", c.conv).order("created_at", { ascending: false }).limit(1));
  assert.equal((u as any[])[0].direction, "entrante", "no parece contestado: sigue esperando");
});

test("carrera 2: contesta justo después de encender el asistente: la atiende la recepción, una sola vez", async () => {
  const c = await caso();
  alEncender = async () => void (await escribe(c));
  const r = await mandar(c, "asistente");
  assert.equal(r.d.quienSigue, "asistente");
  assert.equal(salidas(c, "text").length, 1);
});

test("contesta en cualquier momento alrededor del envío: siempre una contestación", async () => {
  red.demoraEnvioMs = 60;
  const casos = [];
  for (let i = 0; i < 16; i++) casos.push(await caso());
  await Promise.all(casos.map(async (c, i) => {
    let escribio: Promise<unknown> = Promise.resolve();
    const envio = new Promise<void>((salio) => {
      const antes = red.alRecibirEnvio;
      red.alRecibirEnvio = async (e) => { await antes?.(e); if (e.to === c.phone && e.type === "template") salio(); };
    });
    const r = mandar(c, "asistente");
    await envio;
    escribio = new Promise((ya) => setTimeout(ya, i * 25)).then(() => escribe(c));
    await Promise.all([r, escribio]);
  }));
  let porElLatido = 0;
  for (const c of casos) {
    const n = salidas(c, "text").length;
    assert.ok(n <= 1, `${n} contestaciones`);
    if (n === 0) {
      // Entró en el instante de encender: ni la recepción ni el rescate del envío. Lo toma el latido.
      porElLatido++;
      await rescatarConversacion(c.conv, new Date(), { minMin: 0 });
      assert.equal(salidas(c, "text").length, 1, "el latido la contesta");
    }
  }
  assert.ok(porElLatido < casos.length / 2, `${porElLatido} quedaron para el latido`);
});

test("si él escribe mientras sale la plantilla, o la persona reclama, el asistente no se enciende y se avisa", async (t) => {
  callado(t);
  const c = await caso();
  red.alRecibirEnvio = async (e) => { if (e.to === c.phone && e.type === "template") await sendOutboundMessage({ conversationId: c.conv, senderType: "admin", body: "Te escribo yo" }); };
  const r = await mandar(c, "asistente");
  assert.deepEqual([r.status, r.d.quienSigue, r.d.aviso], [200, "persona", "Salió, pero el chat quedó con vos."]);
  assert.equal((await chat(c)).ai_enabled, false);
  const d = await caso();
  red.alRecibirEnvio = async (e) => { if (e.to === d.phone && e.type === "template") await escribe(d, "Los voy a denunciar, borren mis datos"); };
  const r2 = await mandar(d, "asistente");
  assert.deepEqual([r2.status, r2.d.quienSigue], [200, "persona"]);
  assert.equal((await chat(d)).ai_enabled, false);
});

test("salió pero la base no dejó devolverlo: queda con la persona y se dice", async (t) => {
  callado(t);
  const c = await caso({ atencion: "requiere_humano" });
  const real = globalThis.fetch;
  globalThis.fetch = (async (i: any, o: any) =>
    String(i?.url ?? i).includes("/rest/v1/conversations") && String(o?.body).includes('"ai_enabled":true') ? Response.json({ message: "falla de prueba" }, { status: 500 }) : real(i, o)) as typeof fetch;
  let r;
  try {
    r = await mandar(c, "asistente");
  } finally {
    globalThis.fetch = real;
  }
  assert.deepEqual([r.status, r.d.quienSigue, r.d.aviso], [200, "persona", "Salió, pero el chat quedó con vos."]);
  assert.deepEqual([(await chat(c)).ai_enabled, atencion(c)], [false, "requiere_humano"]);
});

test("escribe justo antes de mandarle la plantilla: no sale, y el chat vuelve como estaba", async (t) => {
  callado(t);
  const c = await caso({ previo: TOMADO });
  const real = globalThis.fetch;
  let una = true;
  globalThis.fetch = (async (i: any, o: any) => {
    if (una && String(i?.url ?? i).includes("/rest/v1/ops_change_log")) { una = false; await escribe(c); }
    return real(i, o);
  }) as typeof fetch;
  let r;
  try {
    r = await mandar(c, "asistente");
  } finally {
    globalThis.fetch = real;
  }
  assert.equal(r.status, 409);
  assert.match(r.d.error, /te acaba de escribir/);
  assert.equal(salidas(c, "template").length, 0);
  await sigueComoEstaba(c, TOMADO);
});

test("si él escribe mientras atiende el asistente, el asistente se pausa y no sale nada encima", async () => {
  const c = await caso();
  await mandar(c, "asistente");
  await sendOutboundMessage({ conversationId: c.conv, senderType: "admin", body: "Sigo yo" });
  assert.equal((await chat(c)).ai_enabled, false);
  await runAgentTurn(c.conv);
  await escribe(c);
  assert.deepEqual(salidas(c, "text").map((e) => e.body.text.body), ["Sigo yo"]);
});

// ------------------------------------------------------------------ revisión del 25/12

const AMENAZA = "Si me siguen escribiendo los voy a denunciar por acoso";
const CRISIS = "No quiero vivir más, me quiero matar";

test("Meta la rechaza y en el medio entró un reclamo o una crisis: el asistente no vuelve; sin nada en el medio, sí", async (t) => {
  callado(t);
  for (const [texto, sigue] of [[AMENAZA, false], [CRISIS, false], ["Hola, sí", true], [null, true]] as const) {
    const c = await caso({ previo: DEL_ASISTENTE });
    red.responder(c.phone, RECHAZO);
    red.alRecibirEnvio = async (e) => { if (e.to === c.phone && e.type === "template" && texto) { red.alRecibirEnvio = null; await escribe(c, texto); } };
    await mandar(c, "persona");
    assert.equal((await chat(c)).ai_enabled, sigue, String(texto));
    if (!sigue) {
      assert.equal(sql(`select count(*) from public.incidences where contact_id = '${c.id}' and status = 'abierta'`), "1");
      const antes = salidas(c, "text").length;
      await escribe(c, "¿Hola?");
      assert.equal(salidas(c, "text").length, antes, "el asistente no le contesta encima");
    }
  }
});

test("lo mismo si la recepción todavía no lo dejó anotado, o si no se puede leer", async (t) => {
  callado(t);
  const guardar = (c: Caso, body: string) => ok(db().from("messages").insert({ conversation_id: c.conv, sender_type: "prospecto", direction: "entrante", body, message_type: "text" }));
  const c = await caso({ previo: DEL_ASISTENTE });
  red.responder(c.phone, RECHAZO);
  red.alRecibirEnvio = async (e) => { if (e.to === c.phone) await guardar(c, AMENAZA); };
  await mandar(c, "persona");
  assert.equal((await chat(c)).ai_enabled, false, "el mensaje ya está, la incidencia todavía no");
  // Con el sí de Meta, tampoco se le da.
  const s = await caso();
  red.alRecibirEnvio = async (e) => { if (e.to === s.phone) await guardar(s, CRISIS); };
  assert.equal((await mandar(s, "asistente")).d.quienSigue, "persona");
  red.alRecibirEnvio = null;
  // Un reclamo viejo, de antes del envío, no cuenta como «en el medio».
  const v = await caso({ previo: DEL_ASISTENTE });
  await ok(db().from("messages").update({ body: AMENAZA }).eq("conversation_id", v.conv));
  red.responder(v.phone, RECHAZO);
  await mandar(v, "persona");
  assert.equal((await chat(v)).ai_enabled, true);
  const f = await caso({ previo: DEL_ASISTENTE });
  red.responder(f.phone, RECHAZO);
  await conRed(async (u, _o, seguir) => (u.includes("/rest/v1/incidences") ? FALLA() : seguir()), () => mandar(f, "persona"));
  assert.equal((await chat(f)).ai_enabled, false);
});

test("envío dudoso: no deja un mensaje en el chat, se avisa después de un minuto y se va con uno confirmado o a las 24 h", async (t) => {
  callado(t);
  const c = await caso({ previo: DEL_ASISTENTE });
  // El registro solo admite agregar: en vez de mover filas al pasado, se mira y se manda «dentro de unos minutos».
  const en = (min: number) => new Date(Date.now() + min * 60_000);
  const duda = async (min = 0) => { const x = (await contextoDeReapertura(c.conv, en(min)))!; return [x.sinConfirmar?.plantilla ?? null, x.enCurso]; };
  const otra = (min: number) => enviarReapertura(c.conv, { templateId: plantilla.jur_otra, valores: [], quienSigue: "persona" }, en(min)).then(() => "salió", (e) => (e.incierto ? "dudoso" : "no salió"));
  assert.deepEqual(await duda(), [null, false]);
  red.responder(c.phone, { red: "sin_respuesta" });
  const r = await mandar(c, "persona");
  assert.match(r.d.error, /^El saludo de las \d\d:\d\d quedó sin confirmar\. Si no le llegó, mandalo de nuevo\.$/);
  assert.deepEqual([(await ver(c)).d.enCurso, (await enElChat(c)).length], [true, 0]);
  assert.deepEqual([await duda(), await duda(2)], [[null, true], ["jur_otra", false]]);
  red.responder(c.phone, RECHAZO);
  assert.equal(await otra(2), "no salió");
  assert.deepEqual(await duda(2), ["jur_otra", false], "un reintento que no salió no la resuelve");
  assert.equal(await otra(2), "salió", "mandar otra se puede");
  assert.deepEqual(await duda(2), [null, false]);
  red.responder(c.phone, { red: "tiempo_vencido" });
  assert.equal(await otra(4), "dudoso");
  assert.deepEqual([await duda(4), await duda(24 * 60 + 5)], [["jur_otra", false], [null, false]], "uno posterior al confirmado; al día siguiente ya no");
  const g = await conRed(async (u, _o, seguir) => (u.includes("/rest/v1/ops_change_log") ? FALLA() : seguir()), () => ver(c));
  assert.equal(g.status, 500, "si no se puede leer, no se dice que no hay nada");
});

test("no se pudo leer cómo estaba el chat: no se toma ni se manda, y se puede reintentar enseguida", async (t) => {
  callado(t);
  const c = await caso({ previo: DEL_ASISTENTE });
  const r = await conRed(async (u, _o, seguir) => (u.includes("/rest/v1/conversations?select=ai_enabled,status,human_takeover_at") ? FALLA() : seguir()), () => mandar(c, "persona"));
  assert.deepEqual([r.status, r.d.incierto, salidas(c, "template").length], [502, false, 0]);
  assert.deepEqual([(await chat(c)).ai_enabled, encendidos.includes(c.conv)], [true, false], "ni se tocó");
  assert.equal((await mandar(c, "persona")).status, 200);
});

test("la toma quedó guardada pero su respuesta se perdió: se deshace, no se manda y la pantalla relee", async (t) => {
  callado(t);
  for (const previo of [DEL_ASISTENTE, TOMADO]) {
    const c = await caso({ previo });
    const r = await conRed(async (u, o, seguir) => {
      const res = await seguir();
      if (tomaElChat(u, o)) throw new TypeError("fetch failed");
      return res;
    }, () => mandar(c, "asistente"));
    assert.deepEqual([r.status, r.d.incierto, r.d.releer, salidas(c, "template").length], [502, false, true, 0]);
    const f = await chat(c);
    assert.deepEqual([f.ai_enabled, f.status, f.human_takeover_at], [previo.ai_enabled, previo.status, previo.human_takeover_at]);
  }
});

test("otra persona toma el chat antes o justo después de nuestra toma: la suya queda", async (t) => {
  callado(t);
  const suya = "2026-12-25T10:00:00.123456+00:00";
  for (const cuando of ["antes", "después"]) {
    const c = await caso({ previo: DEL_ASISTENTE });
    const tomar = () => ok(db().from("conversations").update({ ai_enabled: false, status: "requiere_atencion_humana", human_takeover_at: suya }).eq("id", c.conv));
    const r = await conRed(async (u, o, seguir) => {
      if (!tomaElChat(u, o)) return seguir();
      if (cuando === "antes") await tomar();
      const res = await seguir();
      if (cuando === "después") await tomar();
      return res;
    }, () => mandar(c, "asistente"));
    const f = await chat(c);
    assert.deepEqual([f.ai_enabled, f.human_takeover_at], [false, suya], cuando);
    if (cuando === "antes") assert.deepEqual([r.status, r.d.releer, salidas(c, "template").length], [409, true, 0], "no se manda");
    else assert.deepEqual([r.status, r.d.quienSigue, r.d.aviso], [200, "persona", "Salió, pero el chat quedó con vos."]);
  }
});

test("la toma protege lo mismo que claim_manual_send: espera el candado del asistente, lo deja sin salida y anula su acuse", async () => {
  const c = await caso({ previo: DEL_ASISTENTE });
  await ok(db().from("conversations").update({ ai_ack_token: randomUUID(), ai_ack_expires_at: new Date(Date.now() + 300_000).toISOString() } as any).eq("id", c.conv));
  let gate: unknown;
  let acuse: string | null = null;
  red.alRecibirEnvio = async (e) => {
    if (e.to !== c.phone) return;
    gate = (await db().rpc("claim_ai_send", { p_conversation: c.conv, p_ack_token: null })).data;
    acuse = sql(`select coalesce(ai_ack_token::text, 'sin acuse') from public.conversations where id = '${c.conv}'`);
  };
  await mandar(c, "persona");
  assert.deepEqual([gate, acuse], ["chat_pausado", "sin acuse"]);
  // Con la fila bloqueada, como la deja `claim_ai_send` mientras decide, la toma espera.
  const d = await caso({ previo: DEL_ASISTENTE });
  const candado = sqlAparte(`begin; select id from public.conversations where id = '${d.conv}' for update; select pg_sleep(3); commit;`);
  // Se manda recién con el candado puesto: con Docker, abrir la conexión tarda.
  const puesto = () => sql(`select count(*) from pg_stat_activity where wait_event = 'PgSleep' and query like '%${d.conv}%' and pid <> pg_backend_pid()`) === "1";
  let desde = Date.now();
  for (let i = 0; i < 50 && !puesto(); i++) desde = Date.now();
  const salio = new Promise<number>((r) => { red.alRecibirEnvio = (e) => { if (e.to === d.phone) r(Date.now()); }; });
  await mandar(d, "persona");
  assert.ok((await salio) - desde >= 1_800, "no llamó a Meta con el candado puesto");
  await candado;
});

test("la plantilla cambió en Meta desde que se mostró (cuerpo, encabezado, pie o botones): no sale y al releer se ve la nueva", async (t) => {
  callado(t);
  const vieja: any = enMeta.get("jur_otra");
  t.after(async () => {
    enMeta.set("jur_otra", vieja);
    await ok(db().from("whatsapp_templates").update({ components: vieja.components, variables: analyzeTemplate(vieja), body_text: analyzeTemplate(vieja).bodyText } as any).eq("id", plantilla.jur_otra));
  });
  const [cuerpo] = vieja.components;
  const cambios: any[][] = [
    [{ ...cuerpo, text: "Hola {{1}}, última oportunidad: tu causa vence hoy." }],
    [{ type: "HEADER", format: "TEXT", text: "Aviso" }, cuerpo],
    [cuerpo, { type: "FOOTER", text: "Un pie" }],
    [cuerpo, { type: "BUTTONS", buttons: [{ type: "QUICK_REPLY", text: "No me escriban más" }] }],
  ];
  const otra = async (c: Caso) => (await ver(c)).d.plantillas.find((p: any) => p.nombre === "jur_otra");
  for (const components of cambios) {
    const c = await caso({ previo: DEL_ASISTENTE });
    const { huella } = await otra(c);
    enMeta.set("jur_otra", { ...vieja, components });
    const r = await mandar(c, "persona", { huella });
    assert.deepEqual([r.status, r.d.error, salidas(c, "template").length], [409, "La plantilla cambió en Meta. Revisala y mandala de nuevo.", 0]);
    assert.deepEqual([(await chat(c)).ai_enabled, encendidos.includes(c.conv)], [true, false], "ni se tomó el chat");
    // Sin tocar nada, la huella vieja sigue sin servir aunque el catálogo ya se haya puesto al día.
    assert.equal((await mandar(c, "persona", { huella })).status, 409);
    const nueva = await otra(c);
    assert.notEqual(nueva.huella, huella);
    assert.equal((await mandar(c, "persona", { huella: nueva.huella })).status, 200);
  }
  const c = await caso();
  const p = await otra(c);
  assert.deepEqual([p.encabezado, p.pie, p.botones], [null, null, ["No me escriban más"]]);
  // Sin huella (Jarvis) se compara con el catálogo de cuando empezó el envío.
  enMeta.set("jur_otra", vieja);
  assert.equal((await mandar(c, "persona")).status, 409);
  // Los ejemplos que Meta cambia solos no cuentan.
  const { huella } = await otra(c);
  enMeta.set("jur_otra", { ...vieja, components: [{ ...cuerpo, example: { body_text: [["Otro"]] } }] });
  assert.equal((await mandar(c, "persona", { huella })).status, 200);
});

test("los rechazos de Meta se dicen en criollo; el detalle va al registro del servidor, sin el teléfono", async (t) => {
  const errores = t.mock.method(console, "error", () => {});
  t.mock.method(console, "warn", () => {});
  for (const [code, texto] of [[131026, /no le puede entregar a este número/], [132001, /no aceptó esta plantilla/], [131042, /frenó la línea o la cuenta/], [131000, /falla momentánea/], [999999, /no aceptó el envío/]] as const) {
    const c = await caso();
    red.responder(c.phone, { status: 400, body: { error: { message: `No se puede a ${c.phone}`, code } } });
    const r = await mandar(c, "persona");
    assert.match(r.d.error, texto);
    assert.doesNotMatch(r.d.error, /[{}]|código|HTTP|\d{3}/);
    const registro = errores.mock.calls.map((x: any) => x.arguments.map(String).join(" ")).join("\n");
    assert.match(registro, new RegExp(String(code)));
    assert.ok(!registro.includes(c.phone), "sin el teléfono");
  }
  const c = await caso();
  const r = await conRed(async (u, _o, seguir) => (u.includes("/message_templates") ? Response.json({ error: { message: "token viejo", code: 190 } }, { status: 401 }) : seguir()), () => mandar(c, "persona"));
  assert.equal(r.d.error, "No se envió: Meta no contestó al comprobar la plantilla. Probá de nuevo en unos minutos.");
});
