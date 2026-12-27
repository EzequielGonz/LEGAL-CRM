/**
 * 26/12 · lineas-06 y lineas-07, contra PostgreSQL y PostgREST reales: con «Agente» destildado en la línea por la que se
 * contesta, el bot no responde y el chat queda para una persona; y lo que entró durante una pausa larga se contesta de a
 * poco al reanudar. Datos inventados, Meta y el modelo simulados: nada sale afuera.
 */
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { RedSimulada, SIN_PAUSA, crearContacto, crearConversacion, db, esperarApi, fijarPausa, pedido, prepararSesionDePrueba, sql } from "./soporte/entorno";
import { usarModeloAgente } from "@/lib/ai-agent/agent";
import { rescatarTurnosPerdidos } from "@/lib/ai-agent/rescate";
import { handleInboundMessage } from "@/lib/inbound";
import { registrarDetencion } from "@/lib/captacion";
import { POST as pausa } from "@/app/api/acceso/pausa/route";
import { TEXTO_PEDIDO_TEXTO } from "@/lib/fuente";
import { setOpportunityState } from "@/lib/opportunities";

const JURIDICO = "11111111-1111-1111-1111-111111111111";
const PIN = () => process.env.ACCESS_PIN && /^[0-9]{6}$/.test(process.env.ACCESS_PIN) ? process.env.ACCESS_PIN : "482915";

let red: RedSimulada;
let llamadas = 0;

before(async () => {
  red = new RedSimulada();
  await esperarApi();
  await prepararSesionDePrueba();
  await fijarPausa(SIN_PAUSA);
  sql(`insert into public.ai_agents (area, display_name, system_prompt, active) values ('civil', 'Agente de prueba', 'Prueba.', true) on conflict (area) do update set active = true`);
  sql(`update public.rubros set brand_name = 'Estudio de Prueba', agent_presentation_name = 'Asistente de Prueba', inbound_24h_enabled = true where id = '${JURIDICO}'`);
  usarModeloAgente(async () => (llamadas++, { parts: [{ text: "Hola, contame." }] }));
});
after(async () => {
  await fijarPausa(SIN_PAUSA);
  sql(`update public.ai_agents set active = false where area = 'civil'`);
  sql(`update public.rubros set inbound_24h_enabled = false where id = '${JURIDICO}'`);
  usarModeloAgente(null);
  red.restaurar();
});

let n = 0;
async function linea(campos: { agente: boolean; activa?: boolean }) {
  const clave = `PRUEBA_AGENTE_${++n}`;
  process.env[`${clave}_PHONE_NUMBER_ID`] = `9000${n}`;
  process.env[`${clave}_ACCESS_TOKEN`] = "valor-de-prueba";
  const { data, error } = await (db().from("profile_lines") as any)
    .insert({ rubro_id: JURIDICO, area: "civil", label: `Línea de prueba ${n}`, credential_key: clave, answers_with_agent: campos.agente, active: campos.activa ?? true })
    .select("id")
    .single();
  assert.ifError(error);
  return data.id as string;
}
const apagarLineas = () => sql(`update public.profile_lines set active = false where rubro_id = '${JURIDICO}'`);

async function persona(lineId: string | null) {
  const c = await crearContacto({ area: "civil", rubroId: JURIDICO });
  const conv = await crearConversacion(c.id, { area: "civil" });
  if (lineId) sql(`update public.conversations set line_id = '${lineId}' where id = '${conv}'`);
  return { ...c, conv };
}
const escribe = (p: { phone: string }, body: string, lineId: string | null) =>
  handleInboundMessage({ area: "civil", channelType: "whatsapp", externalUserId: p.phone, phone: p.phone, body, lineId, externalMessageId: `wamid.ag.${p.phone}.${Math.random()}` } as any);
const envios = (phone: string) => red.enviosA(phone).length;
const chat = async (conv: string) => (await db().from("conversations").select("ai_enabled, status, turn_rescue_at").eq("id", conv).single()).data as any;
const motivo = (conv: string) => sql(`select attention_state || '|' || coalesce(attention_reason, '') from public.opportunities where conversation_id = '${conv}'`);

test("lineas-06: con «Agente» destildado el bot no contesta y el chat queda para una persona, con el motivo", async () => {
  apagarLineas();
  const sinAgente = await linea({ agente: false });
  const p = await persona(sinAgente);
  const antes = llamadas;
  await escribe(p, "Hola, tuve un accidente", sinAgente);
  assert.equal(envios(p.phone), 0);
  assert.equal(llamadas, antes, "ni se llama al modelo");
  assert.equal((await chat(p.conv)).ai_enabled, false);
  assert.equal(motivo(p.conv), "requiere_humano|linea_sin_agente");
});

test("lineas-06: tampoco salen las respuestas fijas (pedido de que lo escriba) por una línea sin agente", async () => {
  apagarLineas();
  const sinAgente = await linea({ agente: false });
  const p = await persona(sinAgente);
  await handleInboundMessage({ area: "civil", channelType: "whatsapp", externalUserId: p.phone, phone: p.phone, body: "[Audio]", messageType: "audio", lineId: sinAgente, externalMessageId: `wamid.au.${p.phone}` } as any);
  assert.equal(envios(p.phone), 0);
});

test("lineas-06: una baja por la línea sin agente se registra y no queda como consulta para una persona", async () => {
  apagarLineas();
  const sinAgente = await linea({ agente: false });
  const p = await persona(sinAgente);
  await escribe(p, "No me escriban más", sinAgente);
  assert.equal(envios(p.phone), 0);
  assert.equal(sql(`select count(*) from public.contact_detentions where contact_id = '${p.id}' and lifted_at is null`), "1");
});

test("lineas-06: línea vieja apagada con «Agente» en falso y línea nueva activa con bot: se contesta", async () => {
  apagarLineas();
  const vieja = await linea({ agente: false, activa: false });
  await linea({ agente: true });
  const p = await persona(vieja);
  await escribe(p, "Hola, tuve un accidente", null);
  assert.equal(envios(p.phone), 1);
  assert.equal((await chat(p.conv)).ai_enabled, true);
});

/** Reanudar o pausar desde la ruta del panel, como lo hace la pantalla. */
async function panel(iaPausada: boolean) {
  const r = await pausa(pedido("http://panel.pruebas.invalid/api/acceso/pausa", { method: "POST", body: JSON.stringify({ pin: PIN(), ai_replies_paused: iaPausada }) }) as any);
  assert.equal(r.status, 200, await r.clone().text());
}
/** La pausa arrancó hace 4 horas. */
const pausaVieja = () => sql(`update public.system_settings set value = jsonb_set(value, '{ai_paused_since}', to_jsonb((now() - interval '4 hours')::text)) || jsonb_build_object('since', now() - interval '4 hours') where key = 'automation_pause'`);
const hace = (conv: string, intervalo: string) => sql(`update public.messages set created_at = now() - interval '${intervalo}' where conversation_id = '${conv}'`);

test("lineas-07: lo que entró en una pausa de horas se contesta al reanudar, de a uno y una sola vez", async () => {
  apagarLineas();
  const l = await linea({ agente: true });
  sql(`update public.messages set created_at = created_at - interval '3 days'`);
  await panel(true);
  pausaVieja();
  const a = await persona(l);
  const b = await persona(l);
  const tomado = await persona(l);
  const baja = await persona(l);
  const antes = await persona(l);
  for (const p of [a, b, tomado, baja, antes]) await escribe(p, "Hola, tuve un accidente", l);
  hace(a.conv, "3 hours");
  hace(b.conv, "2 hours");
  hace(tomado.conv, "2 hours");
  hace(baja.conv, "2 hours");
  hace(antes.conv, "10 hours"); // anterior a la pausa: no es de la pausa
  sql(`update public.conversations set ai_enabled = false where id = '${tomado.conv}'`);
  await registrarDetencion({ contactId: baja.id, motivo: "no_contacto", actor: "operador", nota: "Prueba" });
  assert.deepEqual([a, b].map((p) => envios(p.phone)), [0, 0]);
  await rescatarTurnosPerdidos();
  assert.equal(envios(a.phone) + envios(b.phone), 0, "en pausa no sale nada");

  await panel(false);
  await rescatarTurnosPerdidos();
  assert.deepEqual([envios(a.phone), envios(b.phone)], [1, 0], "de a uno, el que más esperó primero");
  await rescatarTurnosPerdidos();
  await rescatarTurnosPerdidos();
  await rescatarTurnosPerdidos();
  assert.deepEqual([a, b, tomado, baja, antes].map((p) => envios(p.phone)), [1, 1, 0, 0, 0]);
});

test("lineas-07: los chats de la pausa que ya se contestaron no se vuelven a revisar en cada latido", async () => {
  apagarLineas();
  const l = await linea({ agente: true });
  sql(`update public.messages set created_at = created_at - interval '3 days'`);
  await panel(true);
  pausaVieja();
  const contestado = await persona(l);
  await escribe(contestado, "Hola, tuve un accidente", l);
  hace(contestado.conv, "3 hours");
  await panel(false);
  assert.equal((((await rescatarTurnosPerdidos({ maximo: 0 })) as any) ?? {}).revisadas, 0);
  sql(`insert into public.messages (conversation_id, sender_type, direction, body) values ('${contestado.conv}', 'admin', 'saliente', 'Ya te llamo')`);
  const r = (await rescatarTurnosPerdidos()) as { revisadas: number; rescatadas: number };
  assert.deepEqual(r, { revisadas: 0, rescatadas: 0 });
  assert.equal(envios(contestado.phone), 0);
});

test("lineas-07: pasadas las 23 horas no se contesta, y otra pausa no borra la anterior", async () => {
  apagarLineas();
  const l = await linea({ agente: true });
  sql(`update public.messages set created_at = created_at - interval '3 days'`);
  await panel(true);
  pausaVieja();
  const p = await persona(l);
  const vencido = await persona(l);
  await escribe(p, "Hola, tuve un accidente", l);
  await escribe(vencido, "Hola, tuve un accidente", l);
  hace(p.conv, "2 hours");
  hace(vencido.conv, "24 hours");
  await panel(false);
  await panel(true);
  await panel(false);
  for (let i = 0; i < 3; i++) await rescatarTurnosPerdidos();
  assert.deepEqual([envios(p.phone), envios(vencido.phone)], [1, 0]);
});

test("lineas-07: lo último de la pausa no gasta su intento fuera de horario ni le contesta a quien pidió la baja", async (t) => {
  apagarLineas();
  const l = await linea({ agente: true });
  sql(`update public.messages set created_at = created_at - interval '3 days'`);
  await fijarPausa({ ai_replies_paused: true, outbound_automations_paused: false });
  const p = await persona(l);
  const baja = await persona(l);
  await escribe(p, "Hola, tuve un accidente", l);
  await escribe(baja, "Hola, tuve un accidente", l);
  await registrarDetencion({ contactId: baja.id, motivo: "no_contacto", actor: "operador", nota: "Prueba" });
  // Un domingo, con el tramo en pausa guardado y los dos mensajes de hace media hora.
  const domingo = new Date("2027-01-03T15:00:00Z");
  const haceMedia = new Date(domingo.getTime() - 30 * 60_000).toISOString();
  sql(`update public.messages set created_at = '${haceMedia}' where conversation_id in ('${p.conv}', '${baja.conv}')`);
  sql(`update public.contact_detentions set created_at = '${new Date(domingo.getTime() - 20 * 60_000).toISOString()}' where contact_id = '${baja.id}'`);
  await fijarPausa({ ...SIN_PAUSA, ai_pause_windows: [{ desde: "2027-01-03T10:00:00Z", hasta: "2027-01-03T14:45:00Z" }] });
  sql(`update public.rubros set inbound_24h_enabled = false where id = '${JURIDICO}'`);
  t.after(() => void sql(`update public.rubros set inbound_24h_enabled = true where id = '${JURIDICO}'`));
  await rescatarTurnosPerdidos({ ahora: domingo, maximo: 5 });
  assert.deepEqual([envios(p.phone), (await chat(p.conv)).turn_rescue_at], [0, null]);
  sql(`update public.rubros set inbound_24h_enabled = true where id = '${JURIDICO}'`);
  await rescatarTurnosPerdidos({ ahora: domingo, maximo: 5 });
  assert.deepEqual([envios(p.phone), envios(baja.phone)], [1, 0]);
});

/** Un audio o una foto sin texto, como llega de Meta: el agente no lo puede leer. */
const mandaAudio = (p: { phone: string }, lineId: string | null) =>
  handleInboundMessage({ area: "civil", channelType: "whatsapp", externalUserId: p.phone, phone: p.phone, body: "[Audio]", messageType: "audio", aiReadable: false, lineId, externalMessageId: `wamid.au.${p.phone}.${Math.random()}` } as any);

test("lineas-06: un audio que el bot no puede leer, por una línea sin agente, queda para una persona", async () => {
  apagarLineas();
  const sinAgente = await linea({ agente: false });
  const p = await persona(sinAgente);
  await mandaAudio(p, sinAgente);
  assert.equal(envios(p.phone), 0);
  assert.equal((await chat(p.conv)).ai_enabled, false);
  assert.equal(motivo(p.conv), "requiere_humano|linea_sin_agente");
  assert.equal(sql(`select coalesce(text_request_at::text, '') from public.conversations where id = '${p.conv}'`), "", "no gasta la marca del pedido de texto");
});

test("lineas-06: fuera de horario y sin 24 h, lo escrito a una línea sin agente igual queda para una persona", async (t) => {
  apagarLineas();
  const sinAgente = await linea({ agente: false });
  const p = await persona(sinAgente);
  sql(`update public.rubros set inbound_24h_enabled = false where id = '${JURIDICO}'`);
  t.after(() => void sql(`update public.rubros set inbound_24h_enabled = true where id = '${JURIDICO}'`));
  await handleInboundMessage({ area: "civil", channelType: "whatsapp", externalUserId: p.phone, phone: p.phone, body: "Hola, tuve un accidente", lineId: sinAgente, externalMessageId: `wamid.no.${p.phone}`, now: new Date("2027-01-03T03:00:00Z") } as any);
  assert.equal(envios(p.phone), 0);
  assert.equal(motivo(p.conv), "requiere_humano|linea_sin_agente");
});

test("lineas-07: los chats de un área que no puede responder no traban a los demás", async () => {
  apagarLineas();
  const l = await linea({ agente: true });
  sql(`update public.messages set created_at = created_at - interval '3 days'`);
  sql(`update public.ai_agents set active = false where area = 'penal'`);
  await panel(true);
  pausaVieja();
  const trabados: string[] = [];
  for (let i = 0; i < 3; i++) {
    const c = await crearContacto({ area: "penal", rubroId: JURIDICO });
    const conv = await crearConversacion(c.id, { area: "penal" });
    sql(`insert into public.messages (conversation_id, sender_type, direction, body, created_at) values ('${conv}', 'prospecto', 'entrante', 'Hola', now() - interval '3 hours')`);
    trabados.push(conv);
  }
  const civil = await persona(l);
  await escribe(civil, "Hola, tuve un accidente", l);
  hace(civil.conv, "2 hours");
  await panel(false);
  const r = (await rescatarTurnosPerdidos()) as { revisadas: number; rescatadas: number };
  assert.deepEqual(r, { revisadas: 1, rescatadas: 1 }, "los de Penal ni se recorren");
  assert.equal(envios(civil.phone), 1);
  for (const conv of trabados) assert.equal((await chat(conv)).turn_rescue_at, null);
});

test("lineas-07: el audio que entró en la pausa recibe al reanudar el pedido de que lo escriba, una sola vez", async () => {
  apagarLineas();
  const l = await linea({ agente: true });
  sql(`update public.messages set created_at = created_at - interval '3 days'`);
  await panel(true);
  pausaVieja();
  const p = await persona(l);
  await mandaAudio(p, l);
  hace(p.conv, "2 hours");
  assert.equal(envios(p.phone), 0);
  await panel(false);
  const antes = llamadas;
  for (let i = 0; i < 3; i++) await rescatarTurnosPerdidos();
  assert.equal(envios(p.phone), 1);
  assert.equal(llamadas, antes, "es un texto fijo: no se llama al modelo");
  assert.equal(sql(`select body from public.messages where conversation_id = '${p.conv}' and direction = 'saliente'`), TEXTO_PEDIDO_TEXTO);
});

test("pausa general: si no se pudo leer lo guardado, reanudar no lo pisa", async () => {
  await panel(true);
  pausaVieja();
  const guardado = () => sql(`select value::text from public.system_settings where key = 'automation_pause'`);
  const antes = guardado();
  const real = globalThis.fetch;
  globalThis.fetch = (async (url: any, init?: any) =>
    String(url?.url ?? url).includes("system_settings?select=value&key=eq.automation_pause")
      ? new Response(JSON.stringify({ message: "caída simulada" }), { status: 500 })
      : real(url, init)) as typeof fetch;
  try {
    const r = await pausa(pedido("http://panel.pruebas.invalid/api/acceso/pausa", { method: "POST", body: JSON.stringify({ pin: PIN(), ai_replies_paused: false }) }) as any);
    assert.equal(r.status, 503);
  } finally {
    globalThis.fetch = real;
  }
  assert.equal(guardado(), antes);
  await panel(false);
});

const perder = async (conv: string) =>
  setOpportunityState({ opportunityId: sql(`select id from public.opportunities where conversation_id = '${conv}'`), dimension: "captacion", field: "capture_state", value: "perdido", actor: "operador", reason: "Prueba" });
/** El cierre quedó anotado hace ese tiempo. */
const cerradoHace = (p: { id: string; conv: string }, intervalo: string) => {
  // El historial no se edita: solo acá, para simular el paso del tiempo.
  sql(`set session_replication_role = replica; update public.opportunity_events set at = now() - interval '${intervalo}' where to_value = 'perdido' and opportunity_id = (select id from public.opportunities where conversation_id = '${p.conv}')`);
  sql(`update public.contact_detentions set created_at = now() - interval '${intervalo}' where contact_id = '${p.id}'`);
};
/** Un tramo de pausa que empezó hace `desde` minutos y ya terminó. */
const pausaTerminada = (desde: number) =>
  fijarPausa({ ...SIN_PAUSA, ai_pause_windows: [{ desde: new Date(Date.now() - desde * 60_000).toISOString(), hasta: new Date(Date.now() - 1000).toISOString() }] });

test("revisión 26/12: a quien se cerró como «Perdido» durante la pausa no se le escribe al reanudar", async () => {
  apagarLineas();
  const l = await linea({ agente: true });
  sql(`update public.messages set created_at = created_at - interval '3 days'`);
  await panel(true);
  pausaVieja();
  const p = await persona(l);
  await escribe(p, "Hola, tuve un accidente", l);
  hace(p.conv, "2 hours");
  await perder(p.conv);
  await panel(false);
  for (let i = 0; i < 3; i++) await rescatarTurnosPerdidos();
  assert.equal(envios(p.phone), 0);
});

test("revisión 26/12: quien volvió a escribir ya cerrado: en una pausa corta contesta el bot; en una larga, queda para una persona", async () => {
  apagarLineas();
  const l = await linea({ agente: true });
  for (const [minutos, contesta] of [[20, true], [120, false]] as const) {
    sql(`update public.messages set created_at = created_at - interval '3 days'`);
    await fijarPausa({ ai_replies_paused: true, outbound_automations_paused: false });
    const [perdido, detenido] = [await persona(l), await persona(l)];
    for (const p of [perdido, detenido]) {
      await escribe(p, "Hola", l);
      hace(p.conv, "2 days");
    }
    await perder(perdido.conv);
    await registrarDetencion({ contactId: detenido.id, motivo: "no_contacto", actor: "operador", nota: "Prueba" });
    for (const p of [perdido, detenido]) {
      cerradoHace(p, "1 day");
      const antes = sql(`select id from public.messages where conversation_id = '${p.conv}'`);
      await escribe(p, "Al final necesito que me ayuden", l);
      sql(`update public.messages set created_at = now() - interval '${minutos} minutes' where conversation_id = '${p.conv}' and id <> '${antes}'`);
    }
    await pausaTerminada(minutos + 60);
    for (let i = 0; i < 4; i++) await rescatarTurnosPerdidos();
    for (const p of [perdido, detenido]) {
      assert.equal(envios(p.phone), contesta ? 1 : 0, `${minutos} minutos`);
      if (!contesta) assert.equal(motivo(p.conv), "requiere_humano|contacto_detenido_escribio");
    }
  }
});

test("revisión 26/12: si algo no se puede leer, el único intento no se gasta y contesta en el próximo latido", async () => {
  apagarLineas();
  const l = await linea({ agente: true });
  const real = globalThis.fetch;
  const lecturas: Record<string, (u: string) => boolean> = {
    "la pausa": (u) => u.includes("system_settings?") && u.includes("automation_pause"),
    "el negocio": (u) => u.includes("/rubros?select="),
    "el agente": (u) => u.includes("/ai_agents?select="),
    "el calendario": (u) => u.includes("/contact_calendar"),
    "la detención": (u) => u.includes("/rpc/contact_detention"),
    "el chat del turno": (u) => /conversations\?select=(\*|%2A)/.test(u),
    "la charla": (u) => u.includes("/messages?select=id%2Cdirection") || u.includes("/messages?select=id,direction"),
  };
  for (const [que, es] of Object.entries(lecturas)) {
    for (let desde = 0; desde < 3; desde++) {
      sql(`update public.messages set created_at = created_at - interval '3 days'`);
      await fijarPausa({ ai_replies_paused: true, outbound_automations_paused: false });
      const p = await persona(l);
      await escribe(p, "Hola, tuve un accidente", l);
      hace(p.conv, "2 hours");
      await pausaTerminada(180);
      let vistas = 0;
      let caidas = 0;
      globalThis.fetch = (async (url: any, init?: any) => {
        if (es(String(url?.url ?? url)) && vistas++ >= desde) return caidas++, new Response(JSON.stringify({ message: "caída simulada" }), { status: 500 });
        return real(url, init);
      }) as typeof fetch;
      try {
        await rescatarTurnosPerdidos().catch(() => {});
      } finally {
        globalThis.fetch = real;
      }
      if (desde === 0) assert.ok(caidas > 0, `${que}: la prueba no cortó ninguna lectura`);
      for (let i = 0; i < 2; i++) await rescatarTurnosPerdidos();
      // Si lo que no se pudo leer fue justo antes de enviar, el turno ya corrió: contesta el bot o queda para una persona.
      const paraUnaPersona = motivo(p.conv).startsWith("requiere_humano|");
      assert.ok(envios(p.phone) === 1 || (desde > 0 && paraUnaPersona), `${que}, falla desde la lectura ${desde + 1}: ${envios(p.phone)} envíos, ${motivo(p.conv)}`);
    }
  }
});

test("revisión 26/12: el audio con el que contestó una campaña enviada en la pausa no se da por contestado", async () => {
  apagarLineas();
  const l = await linea({ agente: true });
  sql(`update public.messages set created_at = created_at - interval '3 days'`);
  await panel(true);
  pausaVieja();
  const p = await persona(l);
  sql(`insert into public.messages (conversation_id, sender_type, direction, body, created_at) values ('${p.conv}', 'agente_ia', 'saliente', 'Hola, ¿tuviste un accidente?', now() - interval '3 hours')`);
  await mandaAudio(p, l);
  sql(`update public.messages set created_at = now() - interval '2 hours' where conversation_id = '${p.conv}' and direction = 'entrante'`);
  await panel(false);
  for (let i = 0; i < 2; i++) await rescatarTurnosPerdidos();
  assert.equal(envios(p.phone), 1);
  assert.equal(sql(`select body from public.messages where conversation_id = '${p.conv}' and direction = 'saliente' order by created_at desc limit 1`), TEXTO_PEDIDO_TEXTO);
});

test("revisión 26/12: «Pausar» con lo guardado sin leer pausa igual y avisa que falta el tramo anterior", async () => {
  await fijarPausa(SIN_PAUSA);
  const real = globalThis.fetch;
  globalThis.fetch = (async (url: any, init?: any) =>
    String(url?.url ?? url).includes("system_settings?select=value&key=eq.automation_pause")
      ? new Response(JSON.stringify({ message: "caída simulada" }), { status: 500 })
      : real(url, init)) as typeof fetch;
  try {
    const r = await pausa(pedido("http://panel.pruebas.invalid/api/acceso/pausa", { method: "POST", body: JSON.stringify({ pin: PIN(), ai_replies_paused: true }) }) as any);
    assert.equal(r.status, 200);
    assert.match(((await r.json()) as any).aviso, /quedó en pausa/);
  } finally {
    globalThis.fetch = real;
  }
  assert.equal(sql(`select value->>'ai_replies_paused' from public.system_settings where key = 'automation_pause'`), "true");
  await panel(false);
});
