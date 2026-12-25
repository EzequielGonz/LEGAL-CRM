/**
 * 25/12 · Reabrir con plantilla y quién sigue (plano 04, lote 4C), por la ruta real y contra PostgreSQL y PostgREST: qué
 * queda en el chat con cada resultado de Meta y las dos carreras (contesta mientras sale la plantilla y justo después de
 * encender el asistente). Datos inventados; Meta y el modelo, simulados: nada sale afuera.
 */
import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { RedSimulada, SIN_PAUSA, CON_PAUSA, crearContacto, crearConversacion, db, esperarApi, fijarPausa, pedido, prepararSesionDePrueba, sql } from "./soporte/entorno";
import { runAgentTurn, usarModeloAgente } from "@/lib/ai-agent/agent";
import { rescatarConversacion } from "@/lib/ai-agent/rescate";
import { handleInboundMessage } from "@/lib/inbound";
import { sendOutboundMessage } from "@/lib/messaging";
import { ensureOpportunity } from "@/lib/opportunities";
import { analyzeTemplate } from "@/lib/plantillas/catalogo";
import { RUBRO_IDS } from "@/lib/rubros";
import { GET, POST } from "@/app/api/conversations/[id]/plantilla/route";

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
  for (const [paso, estado] of [["/rest/v1/conversations?select=id%2Ccontacts%28area%29", 409], ["/rpc/claim_manual_send", 502]] as const) {
    for (const previo of [DEL_ASISTENTE, TOMADO]) {
      const c = await caso({ previo });
      globalThis.fetch = (async (i: any, o: any) => {
        const res = await real(i, o);
        if (String(i?.url ?? i).includes(paso)) process.env.VERCEL_ENV = "preview";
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

test("con el negocio de otro chat: 404 al leer y al mandar; sin negocio, como hasta ahora", async () => {
  const c = await caso();
  assert.equal((await ver(c, "marketing")).status, 404);
  assert.equal((await ver(c, "inventado")).status, 400);
  assert.equal((await ver(c, null)).status, 200);
  assert.equal((await mandar(c, "persona", { perfil: "marketing" })).status, 404);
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
    if (una && String(i?.url ?? i).includes("/rpc/claim_manual_send")) { una = false; await escribe(c); }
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
