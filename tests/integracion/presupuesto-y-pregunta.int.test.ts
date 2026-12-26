// Marketing: la persona pregunta algo con su presupuesto listo para salir (26/12). Tiene que salir el documento Y contestarse
// la pregunta, una sola vez cada cosa. Recepción real contra la base de prueba; Meta y el modelo de IA, simulados.
import test, { after, afterEach, before } from "node:test";
import assert from "node:assert/strict";
import { RedSimulada, CON_PAUSA, SIN_PAUSA, crearContacto, crearConversacion, db, esperarApi, fijarPausa, pedido, prepararSesionDePrueba, sql } from "./soporte/entorno";
import { POST as accionDeOportunidad } from "@/app/api/oportunidades/[id]/route";
import { usarModeloAgente, type ModeloAgente } from "@/lib/ai-agent/agent";
import { rescatarConversacion } from "@/lib/ai-agent/rescate";
import { handleInboundMessage } from "@/lib/inbound";
import { olvidarCifras } from "@/lib/cifras/memoria";
import { leerQuienesEsperan } from "@/lib/cifras/servidor";
import { dejarFormularioALaVista } from "@/lib/landing-existente";
import { ensureOpportunity } from "@/lib/opportunities";
import { leerPrioritarios } from "@/lib/chats/prioritarios";
import { decidirPorPersona, type TurnoPendiente } from "@/lib/webhooks/lote-retenidos";
import { RUBRO_IDS } from "@/lib/rubros";

process.env.WHATSAPP_MARKETING_PHONE_NUMBER_ID = "100000000000003";
process.env.WHATSAPP_MARKETING_ACCESS_TOKEN = "token-de-prueba";
const MARKETING = RUBRO_IDS.marketing;
const PREGUNTA = "¿Me explicás cómo sigue y cuánto tarda?";
const RESPUESTA = "Tarda dos semanas desde que lo aprobás.";
let red: RedSimulada;
let como24h = "false";
let sinRecordatorios = false;
/** Lo que se le mandó al modelo en cada turno: [quién, texto]. */
let turnos: [string, string][][] = [];
const contesta: ModeloAgente = async (pedido) => {
  turnos.push((pedido.contents as any[]).map((c) => [c.role, (c.parts ?? []).map((p: any) => p.text ?? "").join("\n")]));
  return { parts: [{ text: RESPUESTA }] };
};

before(async () => {
  red = new RedSimulada();
  const base = globalThis.fetch;
  globalThis.fetch = (async (i: any, o: any) => {
    if (sinRecordatorios && String(i?.url ?? i).includes("/rest/v1/recordatorios")) return Response.json({ message: "falla simulada" }, { status: 500 });
    if (String(i?.url ?? i).includes("/storage/v1/object/sign/")) return Response.json({ signedURL: "/object/sign/x?token=prueba" });
    return base(i, o);
  }) as typeof fetch;
  await esperarApi();
  await prepararSesionDePrueba();
  await fijarPausa(SIN_PAUSA);
  sql(`insert into public.ai_agents (area, display_name, system_prompt, active) values ('marketing', 'Agente de prueba', 'Sos un asistente de prueba.', true) on conflict (area) do update set active = true`);
  sql(`insert into public.channels (area, type, label) values ('marketing', 'instagram', 'Instagram de prueba') on conflict (area, type) do nothing`);
  como24h = sql(`select coalesce(inbound_24h_enabled, false) from public.rubros where id = '${MARKETING}'`) === "t" ? "true" : "false";
  sql(`update public.rubros set brand_name = 'Marca de Prueba', agent_presentation_name = 'Asistente de Prueba', inbound_24h_enabled = true where id = '${MARKETING}'`);
  usarModeloAgente(contesta);
});
afterEach(async () => {
  red.alRecibirEnvio = null;
  turnos = [];
  usarModeloAgente(contesta);
  await fijarPausa(SIN_PAUSA);
});
after(() => {
  sql(`update public.ai_agents set active = false where area = 'marketing'`);
  sql(`update public.rubros set inbound_24h_enabled = ${como24h} where id = '${MARKETING}'`);
  usarModeloAgente(null);
  red.restaurar();
});

async function conPresupuestoListo(previo: Record<string, unknown> = { ai_enabled: true }, adjuntos: { path: string }[] = []) {
  const c = await crearContacto({ area: "marketing", rubroId: MARKETING });
  const conv = await crearConversacion(c.id, { area: "marketing", aiEnabled: true });
  assert.equal((await db().from("conversations").update(previo as never).eq("id", conv)).error, null);
  const b = await db().from("marketing_budgets").insert({ contact_id: c.id, conversation_id: conv, detalle_pedido: "x", estado: "listo", archivo_path: "x/1.pdf", archivo_nombre: "p.pdf", adjuntos, listo_at: new Date().toISOString() } as never).select("id").single();
  assert.equal(b.error, null);
  await ensureOpportunity({ contactId: c.id, conversationId: conv });
  return { id: c.id, conv, phone: c.phone as string, budget: (b.data as any).id as string };
}
const escribe = (phone: string, body = PREGUNTA, id = `wamid.${Math.random()}`) =>
  handleInboundMessage({ area: "marketing", channelType: "whatsapp", externalUserId: phone, phone, body, externalMessageId: id });
const salio = (phone: string) => red.enviosA(phone).map((e) => e.type);
const enviado = async (id: string) => ((await db().from("marketing_budgets").select("enviado_at").eq("id", id).single()).data as any).enviado_at !== null;

test("sale el documento y se contesta la pregunta, una vez cada cosa; el aviso repetido de Meta no repite nada", async () => {
  const k = await conPresupuestoListo();
  const id = `wamid.${Math.random()}`;
  await escribe(k.phone, PREGUNTA, id);
  assert.deepEqual(salio(k.phone), ["document", "text"]);
  assert.equal(await enviado(k.budget), true);
  assert.equal(turnos.length, 1);
  const [ultimo, anterior] = [...turnos[0]].reverse();
  assert.deepEqual([ultimo[0], ultimo[1].includes(PREGUNTA)], ["user", true], "lo último que lee es la pregunta");
  assert.deepEqual([anterior?.[0], anterior?.[1].includes("p.pdf")], ["model", true], "y sabe que el documento ya salió");
  await escribe(k.phone, PREGUNTA, id);
  assert.deepEqual(salio(k.phone), ["document", "text"]);
});
test("igual con fotos que acompañan, y con el chat en pausa simple", async () => {
  const conFotos = await conPresupuestoListo({ ai_enabled: true }, [{ path: "x/a.jpg" }, { path: "x/b.jpg" }]);
  await escribe(conFotos.phone);
  assert.deepEqual(salio(conFotos.phone), ["document", "image", "image", "text"]);
  const enPausa = await conPresupuestoListo({ ai_enabled: false, status: "requiere_atencion_humana", human_takeover_at: null });
  await escribe(enPausa.phone);
  assert.deepEqual(salio(enPausa.phone), ["document", "text"]);
});
test("después sigue la charla: la próxima pregunta se contesta una vez y el documento no se repite", async () => {
  const k = await conPresupuestoListo();
  await escribe(k.phone);
  await escribe(k.phone, "¿Y se puede pagar en cuotas?");
  assert.deepEqual(salio(k.phone), ["document", "text", "text"]);
});
test("escribe otra cosa mientras sale el documento: contesta el turno de ese mensaje, no los dos", async () => {
  const k = await conPresupuestoListo();
  // El segundo mensaje ya está guardado y su turno todavía no contestó.
  red.alRecibirEnvio = async (e: any) => {
    if (e.type !== "document") return;
    red.alRecibirEnvio = null;
    assert.equal((await db().from("messages").insert({ conversation_id: k.conv, sender_type: "prospecto", direction: "entrante", body: "¿Y las cuotas?" } as never)).error, null);
  };
  await escribe(k.phone);
  assert.deepEqual(salio(k.phone), ["document"]);
  // Y con los dos mensajes enteros, uno adentro del otro: un documento y una sola respuesta.
  const j = await conPresupuestoListo();
  red.alRecibirEnvio = async (e: any) => {
    if (e.type !== "document") return;
    red.alRecibirEnvio = null;
    await escribe(j.phone, "¿Y las cuotas?");
  };
  await escribe(j.phone);
  assert.deepEqual([...salio(j.phone)].sort(), ["document", "text"]);
});
test("su WhatsApp de negocio contesta solo mientras el asistente piensa: la pregunta se contesta igual, una vez", async () => {
  const k = await conPresupuestoListo();
  let primera = true;
  usarModeloAgente(async (pedido) => {
    if (primera) {
      primera = false;
      await escribe(k.phone, "Gracias por comunicarte con Ferretería Inventada. Te respondemos a la brevedad.");
    }
    return contesta(pedido);
  });
  await escribe(k.phone);
  assert.deepEqual(salio(k.phone), ["document", "text"]);
});
test("un mensaje que había quedado retenido, con otro más nuevo ya guardado: se contesta", async () => {
  const k = await conPresupuestoListo();
  assert.equal((await db().from("messages").insert({ conversation_id: k.conv, sender_type: "prospecto", direction: "entrante", body: "Gracias" } as never)).error, null);
  await handleInboundMessage({ area: "marketing", channelType: "whatsapp", externalUserId: k.phone, phone: k.phone, body: PREGUNTA, externalMessageId: `wamid.${Math.random()}`, recibidoAt: new Date(Date.now() - 20 * 60_000).toISOString() });
  assert.deepEqual(salio(k.phone), ["document", "text"]);
  assert.ok(turnos[0].at(-1)![1].includes(PREGUNTA));
});
test("vuelve a escribir a los tres días: el modelo lo sabe aunque el documento haya salido en el medio", async () => {
  const k = await conPresupuestoListo();
  const hace = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
  assert.equal((await db().from("messages").insert([
    { conversation_id: k.conv, sender_type: "prospecto", direction: "entrante", body: "Pasame presupuesto", created_at: hace(73) },
    { conversation_id: k.conv, sender_type: "agente_ia", direction: "saliente", body: "Dale, te lo preparo.", created_at: hace(72) },
  ] as never)).error, null);
  await escribe(k.phone);
  assert.match(turnos[0].at(-1)![1], /^\[[^\]]*3 días/);
});
test("«Devolver al bot» con la pregunta tapada por el documento y las respuestas en pausa: dice que quedó sin contestar", async () => {
  const k = await conPresupuestoListo({ ai_enabled: false, status: "requiere_atencion_humana", human_takeover_at: new Date().toISOString() });
  await escribe(k.phone);
  assert.deepEqual(salio(k.phone), ["document"]);
  await fijarPausa(CON_PAUSA);
  const { id } = (await db().from("opportunities").select("id").eq("contact_id", k.id).single()).data as any;
  const r = await accionDeOportunidad(pedido(`http://x/api/oportunidades/${id}?perfil=marketing`, { method: "POST", body: JSON.stringify({ accion: "atencion", estado: "ia", perfil: "marketing" }) }) as never, { params: Promise.resolve({ id }) });
  const j = await r.json();
  assert.deepEqual([r.status, j.respondio, j.sin_contestar], [200, false, true], JSON.stringify(j));
});
test("el modelo falla después del documento: la pregunta sigue esperando y el rescate la contesta sin repetir el documento", async () => {
  const k = await conPresupuestoListo();
  usarModeloAgente(async () => { throw new Error("falla simulada"); });
  await escribe(k.phone).catch(() => null);
  assert.deepEqual(salio(k.phone), ["document"]);
  usarModeloAgente(contesta);
  assert.equal(await rescatarConversacion(k.conv, new Date(Date.now() + 3 * 60_000)), k.conv);
  assert.deepEqual(salio(k.phone), ["document", "text"]);
  assert.equal(await rescatarConversacion(k.conv, new Date(Date.now() + 6 * 60_000)), null);
  assert.deepEqual(salio(k.phone), ["document", "text"]);
});
test("el equipo ya le contestó después del documento: el rescate no escribe", async () => {
  const k = await conPresupuestoListo();
  usarModeloAgente(async () => { throw new Error("falla simulada"); });
  await escribe(k.phone).catch(() => null);
  usarModeloAgente(contesta);
  await db().from("messages").insert({ conversation_id: k.conv, sender_type: "admin", direction: "saliente", body: "Te cuento: dos semanas.", origin: "atencion_humana" } as never);
  assert.equal(await rescatarConversacion(k.conv, new Date(Date.now() + 3 * 60_000)), null);
  assert.deepEqual(salio(k.phone), ["document"]);
});

/* ───────────── Los frenos de siempre ───────────── */

test("chat tomado por una persona: sale el documento y el asistente no contesta", async () => {
  const k = await conPresupuestoListo({ ai_enabled: false, status: "requiere_atencion_humana", human_takeover_at: new Date().toISOString() });
  await escribe(k.phone);
  assert.deepEqual([salio(k.phone), turnos.length], [["document"], 0]);
});
test("lo toman mientras sale el documento: el asistente no contesta", async () => {
  const k = await conPresupuestoListo();
  red.alRecibirEnvio = async () => { await db().rpc("claim_manual_send", { p_conversation: k.conv }); };
  await escribe(k.phone);
  assert.deepEqual(salio(k.phone), ["document"]);
});
test("pausa general: el asistente no contesta; si la ponen mientras sale el documento, tampoco", async () => {
  await fijarPausa(CON_PAUSA);
  const k = await conPresupuestoListo();
  await escribe(k.phone).catch(() => null);
  assert.deepEqual([salio(k.phone).includes("text"), turnos.length], [false, 0]);
  await fijarPausa(SIN_PAUSA);
  const j = await conPresupuestoListo();
  red.alRecibirEnvio = async () => { await fijarPausa(CON_PAUSA); };
  await escribe(j.phone);
  assert.deepEqual([salio(j.phone), turnos.length], [["document"], 0]);
});
test("pide la baja con el presupuesto listo: no sale el documento", async () => {
  const k = await conPresupuestoListo();
  await escribe(k.phone, "No me escriban más, por favor");
  assert.deepEqual([salio(k.phone).includes("document"), await enviado(k.budget)], [false, false]);
});
test("contacto dado de baja que pregunta: no sale el documento", async () => {
  const k = await conPresupuestoListo();
  await escribe(k.phone, "No me escriban más, por favor");
  const antes = salio(k.phone).length;
  await escribe(k.phone);
  assert.deepEqual([salio(k.phone).includes("document"), await enviado(k.budget)], [false, false]);
  assert.ok(salio(k.phone).length <= antes + 1, "a lo sumo, una respuesta a lo que escribió");
});
test("pregunta por Instagram: se le contesta ahí; el documento sale por WhatsApp solo si esa ventana está abierta", async () => {
  for (const horas of [30, 3]) {
    const k = await conPresupuestoListo();
    assert.equal((await db().from("messages").insert({ conversation_id: k.conv, sender_type: "prospecto", direction: "entrante", body: "Hola", created_at: new Date(Date.now() - horas * 3_600_000).toISOString() } as never)).error, null);
    turnos = [];
    const r = await handleInboundMessage({ area: "marketing", channelType: "instagram", externalUserId: `ig-${k.phone}`, phone: k.phone, body: PREGUNTA, externalMessageId: `mid.${Math.random()}` }).catch((e: Error) => e);
    const ig = (await db().from("conversations").select("id, channels(type)").eq("contact_id", k.id)).data!.find((c: any) => c.channels.type === "instagram") as any;
    assert.ok(ig, `es la misma persona (${r instanceof Error ? r.message : r.status})`);
    assert.deepEqual([salio(k.phone), await enviado(k.budget), turnos.length], horas > 24 ? [[], false, 1] : [["document"], true, 1]);
    assert.ok(turnos[0].at(-1)![1].includes(PREGUNTA));
  }
});

/* ───────────── El presupuesto que salió solo no es una respuesta del equipo ───────────── */

const PIDE_PERSONA = () => ({ ai_enabled: false, status: "requiere_atencion_humana", human_takeover_at: null });
const pidioPersona = (contacto: string) => sql(`update public.opportunities set attention_state = 'requiere_humano', attention_reason = 'pide_persona' where contact_id = '${contacto}'`);
const contestaElEquipo = async (conv: string) => assert.equal((await db().from("messages").insert({ conversation_id: conv, sender_type: "admin", direction: "saliente", body: "Hola, soy del equipo.", origin: "atencion_humana" } as never)).error, null);
const espera = async (contacto: string) => {
  olvidarCifras();
  const { lista } = await leerQuienesEsperan(MARKETING, ["marketing"]);
  assert.ok(lista, "la lista se pudo leer");
  return lista.some((p) => p.contactId === contacto);
};

test("pidió una persona y le salió el presupuesto: sigue en «Esperan respuesta» hasta que le contesta el equipo", async () => {
  const k = await conPresupuestoListo(PIDE_PERSONA());
  pidioPersona(k.id);
  await escribe(k.phone);
  assert.deepEqual(salio(k.phone), ["document"]);
  assert.equal(await espera(k.id), true);
  await contestaElEquipo(k.conv);
  assert.equal(await espera(k.id), false);
});
test("vuelve a consultar por la web sin que se pueda dejar el recordatorio: el presupuesto no la da por contestada; el equipo, sí", async () => {
  const k = await conPresupuestoListo(PIDE_PERSONA());
  pidioPersona(k.id);
  await escribe(k.phone);
  const oportunidad = (await db().from("opportunities").select("id, attention_state, capture_state, attention_category, conversation_id, last_inbound_at, updated_at").eq("contact_id", k.id).single()).data as any;
  sinRecordatorios = true;
  try {
    assert.equal(await dejarFormularioALaVista({ contactId: k.id, oportunidad, area: "marketing" }), true);
    await contestaElEquipo(k.conv);
    assert.equal(await dejarFormularioALaVista({ contactId: k.id, oportunidad, area: "marketing" }), false);
  } finally {
    sinRecordatorios = false;
  }
});
test("un mensaje retenido con un presupuesto que salió después: se contesta; si ya le escribió el equipo, solo se guarda", async () => {
  for (const [equipo, esperado] of [[false, { decididas: 1, soloGuardadas: 0 }], [true, { decididas: 0, soloGuardadas: 1 }]] as const) {
    const k = await conPresupuestoListo();
    await db().from("marketing_budgets").update({ estado: "enviado", enviado_at: new Date().toISOString() } as never).eq("id", k.budget);
    const turnosRetenidos: TurnoPendiente[] = [];
    await handleInboundMessage({ area: "marketing", channelType: "whatsapp", externalUserId: k.phone, phone: k.phone, body: PREGUNTA, externalMessageId: `wamid.${Math.random()}`, recibidoAt: new Date(Date.now() - 60 * 60_000).toISOString(), decidirDespues: (t) => turnosRetenidos.push(t) });
    assert.equal(turnosRetenidos.length, 1);
    assert.equal((await db().from("messages").insert({ conversation_id: k.conv, sender_type: "admin", direction: "saliente", body: "Presupuesto", message_type: "document", origin: "atencion_humana", metadata: { presupuesto_al_escribir: true } } as never)).error, null);
    if (equipo) await contestaElEquipo(k.conv);
    const r = await decidirPorPersona(turnosRetenidos);
    assert.deepEqual({ decididas: r.decididas, soloGuardadas: r.soloGuardadas }, esperado);
    assert.deepEqual(salio(k.phone), equipo ? [] : ["text"]);
  }
});

test("con las respuestas en pausa sale el documento y nadie contesta: queda en Prioritarios hasta que alguien le conteste", async () => {
  const EN_UN_RATO = () => new Date(Date.now() + 15 * 60_000);
  const enPrioritarios = async (contacto: string, ahora = EN_UN_RATO()) => {
    olvidarCifras();
    return (await leerPrioritarios("marketing", ahora)).filas.filter((f) => f.contactId === contacto).map((f) => f.motivo);
  };
  const MOTIVO = ["Nadie le contestó: solo salió el presupuesto"];
  await fijarPausa({ ...SIN_PAUSA, ai_replies_paused: true });
  const k = await conPresupuestoListo();
  await escribe(k.phone);
  assert.deepEqual(salio(k.phone), ["document"]);
  assert.deepEqual(await enPrioritarios(k.id, new Date()), [], "recién escribió: se le da el tiempo de siempre");
  assert.deepEqual(await enPrioritarios(k.id), MOTIVO);
  await contestaElEquipo(k.conv);
  assert.deepEqual(await enPrioritarios(k.id), []);
  // Si contesta el asistente, tampoco está; y si vio el mensaje y calló a propósito, no es urgente.
  await fijarPausa(SIN_PAUSA);
  const j = await conPresupuestoListo();
  await escribe(j.phone);
  assert.deepEqual(salio(j.phone), ["document", "text"]);
  assert.deepEqual(await enPrioritarios(j.id), []);
  await fijarPausa({ ...SIN_PAUSA, ai_replies_paused: true });
  const c = await conPresupuestoListo();
  await escribe(c.phone);
  assert.equal((await (db().from("agent_turn_logs" as any) as any).insert({ conversation_id: c.conv, rubro_id: MARKETING, proveedor: "gemini_api", modelo_pedido: "prueba", resultado: "sin_texto" })).error, null);
  assert.deepEqual(await enPrioritarios(c.id), []);
});
