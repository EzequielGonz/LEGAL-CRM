// Etapa 1B (25/12) · Matriz de aceptación del motor de envíos, contra la base de pruebas con la migración 0720.
//   2.1 un teléfono, un solo envío automático a la vez    2.2 baja entre la reserva y el envío
//   2.3 medianoche y cupo del día                         2.4 el proveedor no contesta
//   2.5 dos campañas contra el mismo tope                 3.1 línea apagada con reemplazo sin comprobar
//   3.2 retomar el chat mientras llega un acuse
// Datos inventados y proveedores simulados: ninguna llamada sale a internet.
import { DETALLE_SIN_LEER } from "@/lib/base/resultado";
import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { CON_PAUSA, RedSimulada, SIN_PAUSA, canalId, crearContacto, db, esperarApi, fijarPausa, sql, telefonoFicticio } from "./soporte/entorno";
import { AGENCIA, EN_HORARIO, WABA, crearCampana, estadoDestinatarios, lineaYPlantilla } from "./soporte/campanas";
import { enviadosHoyDeCampana, launchCampaign, tickAllActiveCampaigns, tickCampaign } from "@/lib/campaigns";
import { handleInboundMessage } from "@/lib/inbound";
import { sendOutboundMessage } from "@/lib/messaging";
import { crearCitaIa, ejecutarCitaTareasVencidas } from "@/lib/citas";
import { applyDeliveryStatus } from "@/lib/delivery-status";
import { AUTO_CAMPAIGN_NAME, pickNextMarketingContact } from "@/lib/marketing/outreach";
import { planFollowups, runDueFollowups } from "@/lib/seguimiento/motor";
import { procesarSegundosIntentos } from "@/lib/seguimiento/segundo-intento-motor";
import { procesarRecontactos } from "@/lib/recontacto/motor";
import { CLAVE_RECONTACTO } from "@/lib/recontacto/reglas";
import { CLAVE_RECONTACTO_PLANTILLA } from "@/lib/seguimiento/recontacto-plantilla";
import { CLAVE_CALIDAD } from "@/lib/whatsapp/calidad-servidor";
import { envPrefixForArea } from "@/lib/rubros";
import { contactarFormulariosDeLanding } from "@/lib/landing-seguimiento";
import { profileIdForArea } from "@/lib/profiles";
import { cifrar } from "@/lib/wasender/cifrado";
import { estadoDelPlan, fechaArgentina, instanteDelDia, planDelDia } from "@/lib/wasender/ritmo-humano";
import { GENERAL_SCHEDULE } from "@/lib/plantillas/catalogo";

(process.env as Record<string, string>).NODE_ENV = "test"; // sin el desfase al azar de Wasender
process.env.WASENDER_HABILITADO = "true";
process.env.WASENDER_CLAVE_CIFRADO = "clave-de-cifrado-solo-de-prueba";

let red: RedSimulada;
let original: typeof fetch;
let interceptar: ((url: URL, metodo: string) => Promise<Response | void> | Response | void) | null = null;
const salidasQr: string[] = [];

const respuesta = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const RESERVA = "/rest/v1/rpc/envio_reservar";
const qr = (u: URL) => {
  if (u.hostname !== "www.wasenderapi.com") return undefined;
  if (u.pathname.includes("on-whatsapp")) return respuesta(200, { success: true, data: { exists: true } });
  salidasQr.push(u.pathname);
  return respuesta(200, { success: true, data: { msgId: Math.floor(Math.random() * 1e9), status: "in_progress" } });
};

before(async () => {
  original = globalThis.fetch;
  red = new RedSimulada();
  const simulada = globalThis.fetch;
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    const metodo = String(init?.method ?? "GET").toUpperCase();
    return (await interceptar?.(url, metodo)) ?? qr(url) ?? simulada(input, init);
  }) as typeof fetch;
  await esperarApi();
  await fijarPausa(SIN_PAUSA); // solo en la base de pruebas
});
beforeEach(() => {
  interceptar = null;
  salidasQr.length = 0;
  red.fallasRpc.clear();
});
after(() => {
  globalThis.fetch = original;
});

const ok = async (p: PromiseLike<{ data: any; error: any }>) => {
  const r = await p;
  if (r.error) throw new Error(r.error.message);
  return r.data;
};
const s = () => db();
const tick = (id: string, now = EN_HORARIO) => tickCampaign(id, { now });
const masTarde = (d: Date, min: number) => new Date(d.getTime() + min * 60_000);
const sumar = async (campaignId: string, contactId: string, priority = 1): Promise<string> =>
  (await ok(s().from("campaign_contacts").insert({ campaign_id: campaignId, contact_id: contactId, status: "pendiente", priority }).select("id").single())).id;
const fila = async (campaignId: string, ccId: string): Promise<any> => (await estadoDestinatarios(campaignId)).get(ccId);
/** Como si hubieran pasado 11 minutos para esa persona: vencen la reserva y la espera. */
const pasaronOnceMinutos = (contactId: string) =>
  sql(`update envio_reservas set reservado_at = now() - interval '11 minutes' where telefono = (select public.normalize_phone_ar(phone) from contacts where id = '${contactId}');
       update campaign_contacts set diferido_hasta = null where contact_id = '${contactId}'`);

const BASE = new Date("2026-10-15T23:15:00Z"); // jueves 20:15 en Argentina
const HORA = new Date("2026-10-17T23:20:00Z"); // sábado 20:20

async function asignar(lineId: string, purpose: string) {
  const { templateId } = await lineaYPlantilla();
  const ya = await ok(s().from("template_assignments").select("id").eq("line_id", lineId).eq("purpose", purpose).eq("active", true).limit(1));
  if (!ya.length) await ok(s().from("template_assignments").insert({ rubro_id: AGENCIA, line_id: lineId, purpose, template_id: templateId, variable_sources: ["contacto.nombre", "perfil.presentacion", "perfil.marca"] }));
}

/** Un prospecto que respondió y quedó sin contestar, con su contacto 2 programado para HORA. */
async function prospecto(metadata: Record<string, unknown> = {}, lineId?: string) {
  const linea = lineId ?? (await lineaYPlantilla()).lineId;
  await asignar(linea, "seguimiento");
  await ok(s().from("rubros").update({ followup_enabled_since: "2026-10-01T03:00:00Z", followup_target_hours: 60 }).eq("id", AGENCIA));
  const c = await crearContacto({ area: "agencia_0km", rubroId: AGENCIA, nombre: "Ana" });
  const conv = (await ok(s().from("conversations").insert({ contact_id: c.id, channel_id: await canalId("agencia_0km"), area: "agencia_0km", ai_enabled: true, line_id: linea }).select("id").single())).id as string;
  for (const [direction, horas] of [["saliente", 3], ["entrante", 2], ["saliente", 0]] as const) {
    await ok(s().from("messages").insert({ conversation_id: conv, direction, sender_type: direction === "entrante" ? "prospecto" : "agente_ia", body: "Mensaje de prueba", metadata, created_at: new Date(BASE.getTime() - horas * 3600_000).toISOString() } as any));
  }
  await planFollowups({ now: masTarde(BASE, 45) });
  const tarea = async () => (await ok(s().from("followup_tasks").select("id, status, status_reason, scheduled_at, attempts").eq("contact_id", c.id).single())) as any;
  assert.equal((await tarea()).status, "programada");
  const salieron = () => red.enviosA(c.phone).length;
  return { ...c, conv, tarea, salieron };
}
/** Saca de la cola las tareas de una prueba anterior, para que no salgan en la siguiente. */
const limpiarTareas = () => sql("update followup_tasks set status = 'cancelada' where status in ('programada', 'pendiente')");

/** Línea por QR con sus plantillas. */
async function lineaPorQr(extra: Record<string, unknown> = {}) {
  const linea = await ok(
    s().from("wasender_lineas" as any).insert({ rubro_id: AGENCIA, area: "agencia_0km", nombre: `PRUEBA QR ${randomUUID().slice(0, 6)}`, telefono: `+${telefonoFicticio()}`, estado: "connected", habilitada: true, api_key_cifrada: cifrar("llave-de-prueba"), calentamiento_desde: "2026-08-01T00:00:00Z", ...extra } as any).select("id").single()
  );
  const plantillas: Record<string, string> = {};
  // Una campaña por QR pide cuatro textos distintos.
  const variantes = ["Buenas {nombre}, ¿seguís buscando auto?", "{nombre}, ¿te sigo pasando opciones?", "Hola {nombre}, ¿retomamos la búsqueda?"];
  for (const [nombre, uso] of [["matriz_seguimiento_2", "seguimiento"], ["matriz_segundo_intento", "campana"]]) {
    let p = (await ok(s().from("wasender_plantillas" as any).select("id").eq("rubro_id", AGENCIA).eq("nombre", nombre).limit(1)))[0];
    p ??= await ok(s().from("wasender_plantillas" as any).insert({ rubro_id: AGENCIA, nombre, uso, cuerpo: "Hola {nombre}, ¿seguís buscando auto?", variantes } as any).select("id").single());
    plantillas[uso] = p.id;
  }
  return { id: linea.id as string, plantilla: plantillas.campana };
}
/** Una hora del martes en que el plan del día de esa línea deja enviar. */
function horaDeLinea(lineaId: string): Date {
  const plan = planDelDia(lineaId, fechaArgentina(EN_HORARIO), { inicio: GENERAL_SCHEDULE.startHour, fin: GENERAL_SCHEDULE.endHour });
  let minuto = plan.arranque;
  while (!estadoDelPlan(plan, minuto).puede) minuto++;
  return instanteDelDia(EN_HORARIO, minuto);
}

test("2.1: dos campañas y un seguimiento a la vez sobre la misma persona: sale uno y los otros dos quedan diferidos con motivo (ocho rondas)", async () => {
  limpiarTareas();
  const ganaron = new Set<string>();
  for (let ronda = 0; ronda < 8; ronda++) {
    const p = await prospecto();
    const campanas = [];
    for (const n of ["A", "B"]) {
      const c = await crearCampana(`matriz ${ronda}${n}`, 0);
      campanas.push({ id: c.campaignId, cc: await sumar(c.campaignId, p.id) });
    }
    await Promise.all([tick(campanas[0].id), tick(campanas[1].id), runDueFollowups({ now: HORA })]);
    assert.equal(p.salieron(), 1, `ronda ${ronda}: un solo mensaje`);
    const filas = await Promise.all(campanas.map((c) => fila(c.id, c.cc)));
    const t = await p.tarea();
    const todos = [...filas.map((f) => ({ estado: f.status, motivo: f.error })), { estado: t.status, motivo: t.status_reason }];
    const salio = todos.filter((x) => ["enviado", "enviada"].includes(x.estado));
    const diferidos = todos.filter((x) => x.estado === "pendiente");
    assert.equal(salio.length, 1, JSON.stringify(todos));
    assert.equal(diferidos.length, 2, JSON.stringify(todos));
    for (const d of diferidos) assert.match(d.motivo, /^Diferido: este teléfono ya lo tomó/);
    ganaron.add(t.status === "enviada" ? "seguimiento" : "campaña");

    // Pasado el rato, los que perdieron siguen vivos. Las dos campañas usan la misma plantilla: le llega una sola vez (26/12).
    pasaronOnceMinutos(p.id);
    await Promise.all(campanas.map((c) => tick(c.id)));
    assert.equal(p.salieron(), t.status === "enviada" ? 2 : 1, "ganó el seguimiento: sale una campaña; ganó una campaña: la otra no repite el mensaje");
    sql(`update followup_tasks set status = 'cancelada' where contact_id = '${p.id}' and status <> 'enviada'`);
  }
  assert.ok(ganaron.size >= 1);
});

test("2.1: el diferido no traba la cola de su campaña, y en Marketing tampoco se lo vuelve a elegir", async () => {
  const ocupada = await crearCampana("matriz ocupa", 1);
  const [x] = ocupada.destinatarios;
  await tick(ocupada.campaignId);
  const b = await crearCampana("matriz sigue", 1);
  const ccX = await sumar(b.campaignId, x.contactId, 0); // primero en la cola
  await tick(b.campaignId);
  await tick(b.campaignId);
  assert.equal(red.enviosA(b.destinatarios[0].phone).length, 1, "sale el siguiente");
  assert.equal((await fila(b.campaignId, ccX)).status, "pendiente");
  assert.equal(red.enviosA(x.phone).length, 1);
  await tick(b.campaignId);
  assert.equal(sql(`select status from campaigns where id = '${b.campaignId}'`), "en_curso", "con un diferido la campaña no se da por terminada");

  const mk = await ok(s().from("campaigns").insert({ name: "PRUEBA matriz marketing", area: "marketing", channel_id: await canalId("marketing"), message_template_name: "x", status: "en_curso" } as any).select("id").single());
  const [uno, dos] = [await crearContacto({ area: "marketing" }), await crearContacto({ area: "marketing" })];
  const primero = await sumar(mk.id, uno.id, 0);
  const segundo = await sumar(mk.id, dos.id, 1);
  const elegido = async () => ((await pickNextMarketingContact(mk.id)) as any).campaignContactId;
  assert.equal(await elegido(), primero);
  sql(`update campaign_contacts set diferido_hasta = now() + interval '5 minutes' where id = '${primero}'`);
  assert.equal(await elegido(), segundo);
  // Sin la migración no existe la columna: elige como hoy.
  interceptar = (u) => (u.pathname === "/rest/v1/campaign_contacts" && u.searchParams.has("diferido_hasta") ? respuesta(400, { code: "42703", message: "column campaign_contacts.diferido_hasta does not exist" }) : undefined);
  assert.equal(await elegido(), primero);
});

test("2.1: el recontacto por plantilla (candado 0640) y una campaña a la vez: sale uno y ninguno se traba (cinco rondas)", async (t) => {
  limpiarTareas();
  const { lineId } = await lineaYPlantilla();
  await asignar(lineId, "recontacto");
  t.after(() => void sql(`delete from system_settings where key in ('${CLAVE_RECONTACTO_PLANTILLA}', '${CLAVE_CALIDAD}')`));
  await ok(s().from("system_settings").upsert({ key: CLAVE_RECONTACTO_PLANTILLA, value: { agencia_0km: { activo: true, via: "meta_plantilla", max_dia: 1000 } } } as any, { onConflict: "key" }));
  await ok(s().from("system_settings").upsert({ key: CLAVE_CALIDAD, value: { at: HORA.toISOString(), lineas: { [lineId]: { calidad: "alta", leidoAt: HORA.toISOString() } } } } as any, { onConflict: "key" }));
  for (let ronda = 0; ronda < 5; ronda++) {
    const p = await prospecto();
    const c = await crearCampana(`matriz recontacto ${ronda}`, 0);
    const cc = await sumar(c.campaignId, p.id);
    await Promise.all([tick(c.campaignId), runDueFollowups({ now: HORA })]);
    const [f, tarea] = [await fila(c.campaignId, cc), await p.tarea()];
    assert.equal(p.salieron(), 1, JSON.stringify([f, tarea]));
    assert.deepEqual([f.status, tarea.status].sort(), tarea.status === "enviada" ? ["enviada", "pendiente"] : ["enviado", "pendiente"], JSON.stringify([f, tarea]));
    assert.match(tarea.status === "pendiente" ? tarea.status_reason : f.error, /^Diferido/);
    limpiarTareas();
  }
});

test("2.1: el seguimiento diferido queda pendiente sin gastar intento, sale después una vez, y sin la migración envía como hoy", async () => {
  limpiarTareas();
  const p = await prospecto();
  const c = await crearCampana("matriz antes", 0);
  await sumar(c.campaignId, p.id);
  await tick(c.campaignId);
  await runDueFollowups({ now: HORA });
  let t = await p.tarea();
  assert.deepEqual([t.status, t.attempts, p.salieron()], ["pendiente", 0, 1], t.status_reason);
  assert.match(t.status_reason, /^Diferido: este teléfono ya lo tomó un|^Diferido: este teléfono ya lo tomó la campaña|^Diferido: este teléfono ya lo tomó otra/);
  assert.equal(Date.parse(t.scheduled_at) > HORA.getTime(), true, "se corre su hora para no trabar la lista");
  pasaronOnceMinutos(p.id);
  await runDueFollowups({ now: masTarde(HORA, 15) });
  t = await p.tarea();
  assert.deepEqual([t.status, p.salieron()], ["enviada", 2], t.status_reason);

  const q = await prospecto();
  interceptar = (u) => (u.pathname === RESERVA ? respuesta(404, { code: "PGRST202", message: "Could not find the function in the schema cache" }) : undefined);
  await runDueFollowups({ now: HORA });
  assert.deepEqual([(await q.tarea()).status, q.salieron()], ["enviada", 1]);
});

test("2.1 por Wasender: el segundo intento pierde contra un seguimiento, queda pendiente sin gastar su reintento y sale después una vez", async (t) => {
  limpiarTareas();
  const linea = await lineaPorQr();
  const ahora = horaDeLinea(linea.id);
  const { campaignId, destinatarios } = await crearCampana("matriz segundo", 1);
  const [x] = destinatarios;
  await ok(s().from("campaigns").update({ proveedor: "wasender", wasender_line_id: linea.id, status: "finalizada" } as any).eq("id", campaignId));
  await ok(s().from("campaign_contacts").update({ status: "entregado", sent_at: new Date(ahora.getTime() - 8 * 24 * 3600_000).toISOString() }).eq("id", x.ccId));
  await ok(s().from("conversations").insert({ contact_id: x.contactId, channel_id: await canalId("agencia_0km"), area: "agencia_0km", ai_enabled: true }));
  await ok(s().from("rubros").update({ segundo_intento_desde: "2026-10-01T03:00:00Z" } as any).eq("id", AGENCIA));
  t.after(() => void sql(`update rubros set segundo_intento_desde = null where id = '${AGENCIA}'`));
  // Otro envío tiene el teléfono en este momento.
  const c = await crearCampana("matriz ocupa segundo", 0);
  await sumar(c.campaignId, x.contactId);
  await tick(c.campaignId);
  assert.equal(red.enviosA(x.phone).length, 1);

  const registro = async () => (await ok(s().from("wasender_segundos_intentos" as any).select("status, error").eq("contact_id", x.contactId).maybeSingle())) as any;
  await procesarSegundosIntentos({ now: ahora });
  const r = await registro();
  assert.equal(r.status, "pendiente", JSON.stringify(r));
  assert.match(r.error, /^Diferido: este teléfono ya lo tomó/);
  assert.equal(salidasQr.length, 0);
  pasaronOnceMinutos(x.contactId);
  await procesarSegundosIntentos({ now: ahora });
  await procesarSegundosIntentos({ now: masTarde(ahora, 5) });
  assert.deepEqual([(await registro()).status, salidasQr.length], ["enviado", 1]);
});

test("2.1 por Wasender: seguimiento y campaña a la vez sobre la misma persona: sale uno solo (cuatro rondas)", async () => {
  limpiarTareas();
  const linea = await lineaPorQr();
  for (let ronda = 0; ronda < 4; ronda++) {
    salidasQr.length = 0;
    const p = await prospecto({ proveedor: "wasender", wasender_line_id: linea.id });
    const c = await crearCampana(`matriz qr ${ronda}`, 0);
    const cc = await sumar(c.campaignId, p.id);
    await Promise.all([tick(c.campaignId), runDueFollowups({ now: HORA })]);
    assert.equal(p.salieron() + salidasQr.length, 1, JSON.stringify([await fila(c.campaignId, cc), await p.tarea()]));
    limpiarTareas();
  }
});

/** Un chat con una respuesta del bot sin contestar, listo para el recontacto del bot. */
async function paraRecontacto(t: any, lineId: string) {
  const ahora = new Date("2026-10-06T18:00:00Z"); // martes 15:00 en Argentina
  t.mock.timers.enable({ apis: ["Date"], now: ahora });
  const antes = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "clave-de-prueba";
  // La conexión de siempre del área: con la línea del chat apagada, por acá saldría.
  const pre = envPrefixForArea("agencia_0km");
  process.env[`${pre}_PHONE_NUMBER_ID`] = "100000000000099";
  process.env[`${pre}_ACCESS_TOKEN`] = "token-de-prueba";
  t.after(() => {
    if (antes === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = antes;
    delete process.env[`${pre}_PHONE_NUMBER_ID`];
    delete process.env[`${pre}_ACCESS_TOKEN`];
    sql(`delete from ai_agents where display_name = 'PRUEBA matriz'; delete from system_settings where key = '${CLAVE_RECONTACTO}';
         update conversations set ai_enabled = false where id in (select conversation_id from messages where body = '¿Qué modelo buscás?')`);
  });
  await ok(s().from("ai_agents").insert({ area: "agencia_0km", display_name: "PRUEBA matriz", system_prompt: "Texto de prueba.", active: true } as any));
  await ok(s().from("system_settings").upsert({ key: CLAVE_RECONTACTO, value: { juridico: false, coberturas_medicas: false, agencia_0km: true, marketing: false, desde: { agencia_0km: "2026-10-01T03:00:00Z" } } } as any, { onConflict: "key" }));
  const c = await crearContacto({ area: "agencia_0km", rubroId: AGENCIA, nombre: "Ana" });
  const conv = (await ok(s().from("conversations").insert({ contact_id: c.id, channel_id: await canalId("agencia_0km"), area: "agencia_0km", ai_enabled: true, line_id: lineId }).select("id").single())).id as string;
  const hace = (min: number) => new Date(ahora.getTime() - min * 60_000).toISOString();
  await ok(s().from("messages").insert({ conversation_id: conv, direction: "entrante", sender_type: "prospecto", body: "Hola, ¿qué autos tienen?", created_at: hace(300) }));
  const bot = (await ok(s().from("messages").insert({ conversation_id: conv, direction: "saliente", sender_type: "agente_ia", origin: "respuesta_entrante", body: "¿Qué modelo buscás?", created_at: hace(299) }).select("id").single())).id as string;
  const llamadas = { modelo: 0 };
  const gemini = (u: URL) =>
    u.hostname === "generativelanguage.googleapis.com"
      ? (llamadas.modelo++, respuesta(200, { candidates: [{ content: { role: "model", parts: [{ text: JSON.stringify({ escribir: true, texto: "Hola Ana, ¿seguís buscando auto?", motivo: "prueba" }) }] } }] }))
      : undefined;
  const marca = async () => ((await ok(s().from("messages").select("metadata").eq("id", bot).single())).metadata ?? {}) as any;
  const correr = () => procesarRecontactos({ perfil: "agencia_0km", ahora, presupuestoMs: 20_000 });
  return { ...c, conv, bot, gemini, llamadas, marca, correr };
}
/** Otro envío tiene el teléfono en este momento, sin haber escrito todavía en el chat. */
async function ocupar(contactId: string) {
  const c = await crearCampana(`matriz ocupa ${randomUUID().slice(0, 6)}`, 0);
  const cc = await sumar(c.campaignId, contactId);
  await ok(db().rpc("campaign_claim_next", { p_campaign: c.campaignId, p_token: randomUUID() }));
  const r = await ok(db().rpc("envio_reservar" as any, { p_origen: "campana", p_referencia: cc, p_contacto: contactId }));
  assert.equal((r as any).resultado, "ok");
}
/** Identificador del número en Meta, distinto por línea: así se ve por cuál salió. */
const telefonoDeLinea = (clave: string) => `7${parseInt(clave.slice(-8), 16)}`;
/** Línea de Meta propia de una prueba, para no cambiar la que usan las demás. */
async function otraLinea(campos: Record<string, unknown> = {}) {
  // La clave no se repite entre líneas activas, y cada una necesita sus variables de prueba.
  const clave = `PRUEBA_MATRIZ_${randomUUID().slice(0, 8).toUpperCase()}`;
  process.env[`${clave}_PHONE_NUMBER_ID`] = telefonoDeLinea(clave);
  process.env[`${clave}_ACCESS_TOKEN`] = "token-de-prueba";
  process.env[`${clave}_WABA_ID`] = WABA;
  return (await ok(s().from("profile_lines").insert({ rubro_id: AGENCIA, area: "agencia_0km", label: "PRUEBA matriz", credential_key: clave, answers_with_agent: false, use_for_campaigns: true, ...campos } as any).select("id").single())).id as string;
}

test("2.1 recontacto del bot: con el teléfono ocupado espera sin volver a llamar al modelo; después sale", async (t) => {
  const x = await paraRecontacto(t, await otraLinea());
  await ocupar(x.id);
  interceptar = x.gemini;
  await x.correr();
  await x.correr();
  const m = await x.marca();
  assert.deepEqual([m.recontacto_estado ?? null, x.llamadas.modelo, red.enviosA(x.phone).length], [null, 1, 0], JSON.stringify(m));
  assert.match(m.recontacto_motivo, /^Diferido: este teléfono ya lo tomó/);
  pasaronOnceMinutos(x.id);
  t.mock.timers.tick(11 * 60_000);
  await x.correr();
  assert.equal(red.enviosA(x.phone).length, 1, JSON.stringify(await x.marca()));
  assert.equal((await x.marca()).recontacto_estado, "hecho");
});

test("26/12 recontacto del bot: por una línea limitada por spam espera sin llamar al modelo; vencido el freno, sale", async (t) => {
  const linea = await otraLinea();
  const x = await paraRecontacto(t, linea);
  const freno = (horas: number) =>
    sql(`insert into system_settings (key, value) values ('freno_spam:${linea}', '${JSON.stringify({ at: new Date(Date.now() - horas * 3_600_000).toISOString(), label: "PRUEBA matriz", rubroId: AGENCIA, pausadas: [] })}') on conflict (key) do update set value = excluded.value`);
  t.after(() => void sql(`delete from system_settings where key = 'freno_spam:${linea}'`));
  interceptar = x.gemini;
  freno(1);
  const r = await x.correr();
  assert.match(r.detalle.find((d) => d.conversacion === x.conv)?.motivo ?? "", /131048.*nada automático/);
  assert.deepEqual([x.llamadas.modelo, (await x.marca()).recontacto_estado ?? null, red.enviosA(x.phone).length], [0, null, 0]);
  freno(25);
  await x.correr();
  assert.deepEqual([(await x.marca()).recontacto_estado, red.enviosA(x.phone).length], ["hecho", 1]);
});

test("26/12 recontacto del bot: si Meta lo rechaza por spam, la línea queda frenada", async (t) => {
  const linea = await otraLinea();
  const x = await paraRecontacto(t, linea);
  t.after(() => void sql(`delete from system_settings where key = 'freno_spam:${linea}'`));
  interceptar = x.gemini;
  red.responder(x.phone, { status: 400, body: { error: { code: 131048, message: "rechazo de prueba" } } } as any);
  await x.correr();
  assert.equal(red.enviosA(x.phone).length, 1, "se intentó");
  assert.equal(sql(`select count(*) from system_settings where key = 'freno_spam:${linea}'`), "1");
});

test("2.1 y 2.4 recontacto incierto: no se repite y el teléfono queda tomado hasta que alguien escribe en el chat", async (t) => {
  const x = await paraRecontacto(t, await otraLinea());
  red.responder(x.phone, { red: "sin_respuesta" });
  interceptar = x.gemini;
  await x.correr();
  await x.correr();
  assert.equal(red.enviosA(x.phone).length, 1);
  assert.equal((await x.marca()).recontacto_incierto, true);
  const c = await crearCampana("matriz tras incierto", 0);
  const cc = await sumar(c.campaignId, x.id);
  sql("update envio_reservas set reservado_at = now() - interval '1 hour'");
  await tick(c.campaignId);
  assert.match((await fila(c.campaignId, cc)).error, /desde un recontacto y no se sabe si el mensaje salió/);
  await ok(s().from("messages").insert({ conversation_id: x.conv, direction: "entrante", sender_type: "prospecto", body: "Sí, acá estoy" }));
  sql(`update campaign_contacts set diferido_hasta = null where id = '${cc}'`);
  await tick(c.campaignId);
  assert.equal((await fila(c.campaignId, cc)).status, "enviado");
});

test("2.2: una baja que llega entre la reserva y el envío frena el seguimiento y libera el teléfono", async () => {
  limpiarTareas();
  const p = await prospecto();
  let bajas = 0;
  interceptar = (u) => {
    if (u.pathname !== RESERVA || bajas++) return;
    sql(`insert into contact_detentions (rubro_id, contact_id, motive, source) values ('${AGENCIA}', '${p.id}', 'no_contacto', 'agente')`);
  };
  await runDueFollowups({ now: HORA });
  assert.deepEqual([bajas, p.salieron(), (await p.tarea()).status], [1, 0, "cancelada"]);
  const otra = await db().rpc("envio_reservar" as any, { p_origen: "campana", p_referencia: randomUUID(), p_contacto: p.id });
  assert.deepEqual(otra.data, { resultado: "ok" });
});

test("2.4: el proveedor no contesta un seguimiento: queda a revisar, no se reenvía y la campaña espera a que se resuelva", async () => {
  limpiarTareas();
  const p = await prospecto();
  red.responder(p.phone, { red: "sin_respuesta" });
  await runDueFollowups({ now: HORA });
  await runDueFollowups({ now: masTarde(HORA, 30) });
  assert.deepEqual([(await p.tarea()).status, p.salieron()], ["a_revisar", 1]);
  const c = await crearCampana("matriz tras seguimiento incierto", 0);
  const cc = await sumar(c.campaignId, p.id);
  pasaronOnceMinutos(p.id);
  await tick(c.campaignId);
  assert.match((await fila(c.campaignId, cc)).error, /desde un seguimiento y no se sabe si el mensaje salió/);
  sql(`update followup_tasks set status = 'cancelada' where contact_id = '${p.id}'`);
  sql(`update campaign_contacts set diferido_hasta = null where id = '${cc}'`);
  await tick(c.campaignId);
  assert.equal((await fila(c.campaignId, cc)).status, "enviado", "resuelto por una persona: sale");
});

test("2.3: reservado a las 23:59:59 y enviado a las 00:00:01: cuenta una sola vez, en el día en que salió", async () => {
  const linea = await otraLinea();
  const AYER = new Date("2027-03-01T03:00:00Z");
  const HOY = new Date("2027-03-02T03:00:00Z"); // medianoche en Argentina
  const reservar = async (desde: Date, limite: number) => {
    const c = await crearCampana(`matriz medianoche ${randomUUID().slice(0, 6)}`, 1);
    await ok(s().from("campaigns").update({ line_id: linea }).eq("id", c.campaignId));
    const token = randomUUID();
    await ok(db().rpc("campaign_claim_next", { p_campaign: c.campaignId, p_token: token }));
    const r = await ok(db().rpc("envio_reservar" as any, { p_origen: "campana", p_referencia: c.destinatarios[0].ccId, p_contacto: c.destinatarios[0].contactId, p_linea: linea, p_proveedor: "meta", p_limite: limite, p_desde: desde.toISOString() }));
    return { ...c, token, cc: c.destinatarios[0].ccId, resultado: (r as any).resultado as string };
  };
  const a = await reservar(AYER, 1); // 23:59:59
  assert.equal(a.resultado, "ok");
  assert.equal((await reservar(HOY, 1)).resultado, "tope_linea", "todavía saliendo: ya ocupa el cupo del día nuevo");
  await ok(db().rpc("campaign_mark_sending", { p_campaign_contact: a.cc, p_token: a.token }));
  await ok(db().rpc("campaign_finish_send", { p_campaign_contact: a.cc, p_token: a.token, p_status: "enviado", p_message_id: `wamid.${randomUUID()}` }));
  sql(`update campaign_contacts set sent_at = '2027-03-02T03:00:01Z' where id = '${a.cc}'`); // 00:00:01
  assert.equal(await enviadosHoyDeCampana(db() as any, a.campaignId, HOY), 1);
  assert.equal((await reservar(HOY, 1)).resultado, "tope_linea");
  assert.equal((await reservar(HOY, 2)).resultado, "ok", "no se cuenta dos veces");
  // Quien pidió la baja después de recibirlo sigue contando: el cupo no se vuelve a abrir.
  sql(`update campaign_contacts set status = 'opt_out' where id = '${a.cc}'`);
  assert.equal(await enviadosHoyDeCampana(db() as any, a.campaignId, HOY), 1);
});

test("2.5: cuatro campañas a la vez contra el tope de la misma línea de Meta: no se pasan", async (t) => {
  const linea = await otraLinea({ daily_limit: 2 });
  await asignar(linea, "campana");
  // Sale de la cuenta lo que dejaron otras pruebas: la línea es nueva.
  const campanas = [];
  for (let i = 0; i < 4; i++) {
    const c = await crearCampana(`matriz tope meta ${i}`, 2);
    await ok(s().from("campaigns").update({ line_id: linea }).eq("id", c.campaignId));
    campanas.push(c);
  }
  red.demoraEnvioMs = 200;
  t.after(() => void (red.demoraEnvioMs = 0));
  const res = await Promise.all(campanas.map((c) => tick(c.campaignId)));
  await Promise.all(campanas.map((c) => tick(c.campaignId)));
  const salieron = campanas.flatMap((c) => c.destinatarios).reduce((n, d) => n + red.enviosA(d.phone).length, 0);
  assert.equal(salieron, 2, JSON.stringify(res));
  assert.ok(res.filter((r) => r.action !== "sent").every((r) => r.action === "daily_limit_reached" && !!r.detail), JSON.stringify(res));
  for (const c of campanas)
    for (const f of (await estadoDestinatarios(c.campaignId)).values()) {
      assert.ok(["enviado", "pendiente"].includes(f.status) && (f.status === "enviado" || f.attempts === 0), JSON.stringify(f));
      if (f.status === "pendiente" && f.error) assert.match(f.error, /^Diferido: la línea llegó a su límite/);
    }
  const conMotivo = sql(`select count(*) from campaign_contacts where error like 'Diferido: la línea llegó%' and campaign_id in (${campanas.map((c) => `'${c.campaignId}'`).join(",")})`);
  assert.ok(Number(conMotivo) > 0, "quien perdió el lugar queda en cola con el motivo");
});

test("2.5 por Wasender: dos campañas a la vez contra el límite de la línea: no se pasan", async () => {
  const linea = await lineaPorQr({ limite_diario: 1 });
  const ahora = horaDeLinea(linea.id);
  const campanas = [];
  for (let i = 0; i < 2; i++) {
    const c = await crearCampana(`matriz tope qr ${i}`, 1);
    await ok(s().from("campaigns").update({ proveedor: "wasender", wasender_line_id: linea.id, wasender_plantilla_id: linea.plantilla, wasender_rotar_inicio: false } as any).eq("id", c.campaignId));
    campanas.push(c);
  }
  const res = await Promise.all(campanas.map((c) => tick(c.campaignId, ahora)));
  assert.equal(salidasQr.length, 1, JSON.stringify(res));
});

test("3.1: línea apagada y reemplazo sin poder comprobar: ni la campaña ni el seguimiento envían, y quedan esperando con el aviso", async () => {
  limpiarTareas();
  const linea = await otraLinea();
  await asignar(linea, "campana");
  const p = await prospecto({}, linea);
  const c = await crearCampana("matriz línea apagada", 1);
  await ok(s().from("campaigns").update({ line_id: linea }).eq("id", c.campaignId));
  await ok(s().from("profile_lines").update({ active: false }).eq("id", linea));
  let leidas = 0;
  interceptar = (u) => (u.pathname === "/rest/v1/wasender_lineas" ? (leidas++, respuesta(500, { message: "Falla simulada", code: "PRUEBA" })) : undefined);
  const r = await tick(c.campaignId);
  assert.equal(r.action, "not_running");
  assert.match(r.detail!, /desactivada.*No se pudo comprobar/);
  await runDueFollowups({ now: HORA });
  const t = await p.tarea();
  assert.ok(leidas > 0, "se intentó leer el reemplazo");
  assert.equal(t.status, "pendiente");
  assert.match(t.status_reason, /No se pudo leer por qué línea habla el chat/);
  assert.equal((await fila(c.campaignId, c.destinatarios[0].ccId)).status, "pendiente");
  assert.equal(p.salieron() + red.enviosA(c.destinatarios[0].phone).length + salidasQr.length, 0);
});

test("3.1 recontacto: con la línea del chat apagada y el reemplazo sin poder comprobar no sale por otra; queda esperando", async (t) => {
  // La línea del chat es la conexión de siempre del área, apagada: ahí es donde se busca el reemplazo.
  const linea = await otraLinea({ active: false, credential_key: envPrefixForArea("agencia_0km") });
  const x = await paraRecontacto(t, linea);
  interceptar = (u) => (u.pathname === "/rest/v1/wasender_lineas" && u.searchParams.has("reemplaza_linea_meta_id") ? respuesta(500, { message: "Falla simulada", code: "PRUEBA" }) : x.gemini(u));
  const r = await x.correr();
  const m = await x.marca();
  assert.deepEqual([x.llamadas.modelo, m.recontacto_estado ?? null, m.recontacto_intentos ?? 0, red.enviosA(x.phone).length], [0, null, 0, 0], JSON.stringify(m));
  assert.equal(r.detalle.find((d) => d.conversacion === x.conv)?.motivo, DETALLE_SIN_LEER);
});

/** Línea nueva que responde con el bot. Al terminar la prueba se apaga, para que la siguiente arranque sin ninguna. */
async function lineaNueva(t: any, campos: Record<string, unknown> = {}) {
  const id = await otraLinea({ answers_with_agent: true, ...campos });
  t.after(() => sql(`update profile_lines set active = false where id = '${id}'`));
  return id;
}
const numeroDe = (id: string) => telefonoDeLinea(sql(`select credential_key from profile_lines where id = '${id}'`));
const lineaDelChatEn = (conv: string) => sql(`select line_id from conversations where id = '${conv}'`);
const cambiosDeLinea = (conv: string) => Number(sql(`select count(*) from ops_change_log where action = 'cambio_de_linea' and target = 'conversations:${conv}'`));
const salio = (phone: string) => red.enviosA(phone).map((e) => e.phoneNumberId);
const motivoDe = (r: Awaited<ReturnType<typeof procesarRecontactos>>, conv: string) => r.detalle.find((d) => d.conversacion === conv)?.motivo ?? "";
/** Anota por qué número entró el último mensaje de la persona. */
const entroPor = (conv: string, numero: string) =>
  sql(`update messages set metadata = jsonb_build_object('phone_number_id', '${numero}') where conversation_id = '${conv}' and direction = 'entrante'`);

test("línea apagada, recontacto: sin ninguna activa espera; con una sale por esa, con sus credenciales, y el chat queda ahí", async (t) => {
  const vieja = await otraLinea({ active: false });
  const x = await paraRecontacto(t, vieja);
  interceptar = x.gemini;
  assert.match(motivoDe(await x.correr(), x.conv), /está desactivada. Falta una línea activa/);
  assert.deepEqual([x.llamadas.modelo, (await x.marca()).recontacto_estado ?? null, salio(x.phone)], [0, null, []]);
  const nueva = await lineaNueva(t);
  await x.correr();
  assert.deepEqual([(await x.marca()).recontacto_estado, salio(x.phone)], ["hecho", [numeroDe(nueva)]]);
  assert.deepEqual([lineaDelChatEn(x.conv), cambiosDeLinea(x.conv)], [nueva, 1]);
});

test("línea apagada, recontacto: no cuentan las de otra área, otro perfil ni las que no responden con el bot; con dos espera", async (t) => {
  const vieja = await otraLinea({ active: false });
  const x = await paraRecontacto(t, vieja);
  interceptar = x.gemini;
  await lineaNueva(t, { area: "marketing" });
  await lineaNueva(t, { rubro_id: sql(`select id from rubros where id <> '${AGENCIA}' limit 1`) });
  await lineaNueva(t, { answers_with_agent: false });
  assert.match(motivoDe(await x.correr(), x.conv), /Falta una línea activa/);
  await lineaNueva(t);
  await lineaNueva(t);
  assert.match(motivoDe(await x.correr(), x.conv), /más de una línea posible/);
  assert.deepEqual([x.llamadas.modelo, salio(x.phone), lineaDelChatEn(x.conv), cambiosDeLinea(x.conv)], [0, [], vieja, 0]);
});

test("chat con la línea vieja de una persona que ya escribe por la nueva: el texto libre sale por la nueva", async (t) => {
  const vieja = await otraLinea({ active: false });
  const x = await paraRecontacto(t, vieja);
  interceptar = x.gemini;
  const nueva = await lineaNueva(t);
  entroPor(x.conv, numeroDe(nueva));
  await x.correr();
  assert.deepEqual([(await x.marca()).recontacto_estado, salio(x.phone)], ["hecho", [numeroDe(nueva)]]);
  assert.equal(red.enviosA(x.phone)[0].type, "text");
});

test("la persona escribió por el número viejo: el texto libre del recontacto no sale por la nueva", async (t) => {
  const vieja = await otraLinea({ active: false });
  const x = await paraRecontacto(t, vieja);
  interceptar = x.gemini;
  await lineaNueva(t);
  entroPor(x.conv, numeroDe(vieja));
  assert.match(motivoDe(await x.correr(), x.conv), /escribió por otro número/);
  assert.deepEqual([x.llamadas.modelo, (await x.marca()).recontacto_estado ?? null, salio(x.phone), lineaDelChatEn(x.conv)], [0, null, [], vieja]);
});

/** Corta solo la lectura de las líneas que elige por dónde salir. */
const sinLeerLineas = (u: URL) => u.pathname === "/rest/v1/profile_lines" && u.searchParams.get("select") === "*" && u.searchParams.has("order");

test("línea apagada y la lectura de las líneas falla: el recontacto espera sin gastar intento y después sale", async (t) => {
  const x = await paraRecontacto(t, await otraLinea({ active: false }));
  const nueva = await lineaNueva(t);
  interceptar = (u) => (sinLeerLineas(u) ? respuesta(500, { message: "Falla simulada", code: "PRUEBA" }) : x.gemini(u));
  assert.equal(motivoDe(await x.correr(), x.conv), DETALLE_SIN_LEER);
  assert.deepEqual([(await x.marca()).recontacto_intentos ?? 0, salio(x.phone), x.llamadas.modelo], [0, [], 0]);
  interceptar = x.gemini;
  await x.correr();
  assert.deepEqual(salio(x.phone), [numeroDe(nueva)]);
});

test("línea apagada, seguimiento: espera sin ninguna, con dos o sin plantilla; con una sale su plantilla y el chat queda ahí", async (t) => {
  limpiarTareas();
  const vieja = await otraLinea();
  // La persona escribió por el número viejo: igual sale la plantilla aprobada de la línea nueva.
  const p = await prospecto({ phone_number_id: numeroDe(vieja) }, vieja);
  await ok(s().from("profile_lines").update({ active: false }).eq("id", vieja));
  const correr = async () => {
    await runDueFollowups({ now: HORA });
    return p.tarea();
  };
  let tarea = await correr();
  assert.match(tarea.status_reason, /desactivada. Falta una línea activa/);
  const nueva = await lineaNueva(t);
  const otra = await lineaNueva(t);
  assert.match((await correr()).status_reason, /más de una línea posible/);
  sql(`update profile_lines set active = false where id = '${otra}'`);
  assert.match((await correr()).status_reason, /Falta configurar/);
  await asignar(nueva, "seguimiento");
  interceptar = (u) => (sinLeerLineas(u) ? respuesta(500, { message: "Falla simulada", code: "PRUEBA" }) : undefined);
  tarea = await correr();
  assert.match(tarea.status_reason, /No se pudo leer la línea del chat/);
  assert.deepEqual([tarea.status, tarea.attempts, p.salieron(), lineaDelChatEn(p.conv)], ["pendiente", 0, 0, vieja]);
  interceptar = null;
  tarea = await correr();
  assert.equal(tarea.status, "enviada", tarea.status_reason);
  assert.deepEqual(salio(p.phone), [numeroDe(nueva)]);
  assert.equal(red.enviosA(p.phone)[0].type, "template");
  assert.deepEqual([lineaDelChatEn(p.conv), cambiosDeLinea(p.conv)], [nueva, 1]);
});

test("lo automático nunca sale por una línea apagada, ni aunque sea la conexión de siempre del área", async (t) => {
  const pre = envPrefixForArea("agencia_0km");
  process.env[`${pre}_PHONE_NUMBER_ID`] = "100000000000099";
  process.env[`${pre}_ACCESS_TOKEN`] = "token-de-prueba";
  t.after(() => {
    delete process.env[`${pre}_PHONE_NUMBER_ID`];
    delete process.env[`${pre}_ACCESS_TOKEN`];
  });
  const deSiempre = (await ok(s().from("profile_lines").select("id").eq("credential_key", pre).limit(1)))[0]?.id ?? (await otraLinea({ active: false, credential_key: pre }));
  sql(`update profile_lines set active = false where id = '${deSiempre}'`);
  const chat = async (line: string | null) => {
    const c = await crearContacto({ area: "agencia_0km", rubroId: AGENCIA });
    const conv = (await ok(s().from("conversations").insert({ contact_id: c.id, channel_id: await canalId("agencia_0km"), area: "agencia_0km", ai_enabled: true, line_id: line }).select("id").single())).id as string;
    const mandar = () => sendOutboundMessage({ conversationId: conv, senderType: "agente_ia", body: "Hola", origin: "respuesta_entrante" });
    return { ...c, conv, mandar };
  };
  const [con, sin] = [await chat(deSiempre), await chat(null)];
  for (const x of [con, sin]) {
    await assert.rejects(x.mandar(), /Falta una línea activa/);
    assert.deepEqual(salio(x.phone), []);
  }
  const nueva = await lineaNueva(t);
  for (const x of [con, sin]) {
    await x.mandar();
    assert.deepEqual([salio(x.phone), lineaDelChatEn(x.conv)], [[numeroDe(nueva)], nueva]);
  }
  assert.deepEqual([cambiosDeLinea(con.conv), cambiosDeLinea(sin.conv)], [1, 0]);
});

test("formulario de la web con la conexión de siempre apagada: sale por la línea nueva y no por la apagada", async (t) => {
  const juridico = profileIdForArea("civil")!;
  const antes = { id: process.env.WHATSAPP_CIVIL_PHONE_NUMBER_ID, token: process.env.WHATSAPP_CIVIL_ACCESS_TOKEN };
  process.env.WHATSAPP_CIVIL_PHONE_NUMBER_ID = "100000000000098";
  process.env.WHATSAPP_CIVIL_ACCESS_TOKEN = "token-de-prueba";
  const prendidas = (await ok(s().from("profile_lines").select("id").eq("rubro_id", juridico).eq("active", true))) as { id: string }[];
  await ok(s().from("profile_lines").update({ active: false }).eq("rubro_id", juridico));
  t.after(async () => {
    process.env.WHATSAPP_CIVIL_PHONE_NUMBER_ID = antes.id ?? "";
    process.env.WHATSAPP_CIVIL_ACCESS_TOKEN = antes.token ?? "";
    for (const l of prendidas) await ok(s().from("profile_lines").update({ active: true }).eq("id", l.id));
  });
  if (!(await ok(s().from("profile_lines").select("id").eq("credential_key", "WHATSAPP_CIVIL").limit(1))).length) {
    const creada = await otraLinea({ rubro_id: juridico, area: "civil", active: false, credential_key: "WHATSAPP_CIVIL" });
    // Los archivos que siguen usan la misma base: no les puede quedar la conexión de siempre como apagada.
    t.after(() => sql(`update profile_lines set credential_key = 'PRUEBA_MATRIZ_SIEMPRE' where id = '${creada}'`));
  }
  sql(`insert into whatsapp_templates (waba_id, meta_template_id, name, language, category, status)
    select '${WABA}', 'prueba-form-jur', 'form_recibido_jur', 'es_AR', 'UTILITY', 'APPROVED'
    where not exists (select 1 from whatsapp_templates where name = 'form_recibido_jur' and status = 'APPROVED' and missing_since is null)`);
  const c = await crearContacto({ area: "penal", nombre: "Ana" });
  sql(`update contacts set source = 'landing', created_at = '${new Date(EN_HORARIO.getTime() - 3600_000).toISOString()}' where id = '${c.id}'`);

  const sinLinea = await contactarFormulariosDeLanding(EN_HORARIO);
  assert.match(sinLinea.pendientes.join(" | "), /Falta una línea activa/);
  assert.deepEqual(salio(c.phone), []);

  const nueva = await lineaNueva(t, { rubro_id: juridico, area: "civil" });
  await contactarFormulariosDeLanding(EN_HORARIO);
  assert.deepEqual(salio(c.phone), [numeroDe(nueva)]);
  assert.equal(sql(`select line_id from conversations where contact_id = '${c.id}'`), nueva);
});

test("línea apagada que se pasó a Wasender: sale por la que la reemplaza, no por otra de Meta", async (t) => {
  const vieja = await otraLinea({ active: false });
  const meta = await lineaNueva(t);
  const qrNueva = await lineaPorQr({ reemplaza_linea_meta_id: vieja });
  t.after(() => sql(`update wasender_lineas set archivada_at = now(), motivo_archivo = 'prueba' where id = '${qrNueva.id}'`));
  const c = await crearContacto({ area: "agencia_0km", rubroId: AGENCIA });
  const conv = (await ok(s().from("conversations").insert({ contact_id: c.id, channel_id: await canalId("agencia_0km"), area: "agencia_0km", ai_enabled: true, line_id: vieja }).select("id").single())).id as string;
  // El reemplazo manda aunque lo último de la persona haya entrado por la línea nueva de Meta.
  await ok(s().from("messages").insert({ conversation_id: conv, direction: "entrante", sender_type: "prospecto", body: "Hola", metadata: { phone_number_id: numeroDe(meta) } } as any));
  await sendOutboundMessage({ conversationId: conv, senderType: "agente_ia", body: "Hola", origin: "respuesta_entrante" });
  assert.deepEqual([salidasQr.length, salio(c.phone), lineaDelChatEn(conv)], [1, [], vieja]);
});

test("Instagram: las líneas de WhatsApp no frenan el recontacto ni le ponen línea al chat", async (t) => {
  const x = await paraRecontacto(t, await otraLinea({ active: false }));
  sql(`update conversations set line_id = null, channel_id = '${await canalId("agencia_0km", "instagram")}' where id = '${x.conv}'`);
  await lineaNueva(t);
  await lineaNueva(t);
  interceptar = x.gemini;
  const r = await x.correr();
  assert.doesNotMatch(motivoDe(r, x.conv), /línea/);
  assert.equal(x.llamadas.modelo, 1);
});

test("seguimiento de un chat que no es de WhatsApp: no le pone línea", async (t) => {
  limpiarTareas();
  const nueva = await lineaNueva(t);
  await asignar(nueva, "seguimiento");
  const p = await prospecto({}, nueva);
  sql(`update conversations set line_id = null, channel_id = '${await canalId("agencia_0km", "instagram")}' where id = '${p.conv}'`);
  await runDueFollowups({ now: HORA });
  const tarea = await p.tarea();
  assert.equal(tarea.status, "enviada", tarea.status_reason);
  assert.equal(lineaDelChatEn(p.conv), "");
});

/** Deja el perfil Jurídico sin ninguna línea prendida; al terminar vuelven las que había. */
async function juridicoSinLineas(t: any) {
  const juridico = profileIdForArea("civil")!;
  const prendidas = (await ok(s().from("profile_lines").select("id").eq("rubro_id", juridico).eq("active", true))) as { id: string }[];
  await ok(s().from("profile_lines").update({ active: false }).eq("rubro_id", juridico));
  t.after(async () => {
    for (const l of prendidas) await ok(s().from("profile_lines").update({ active: true }).eq("id", l.id));
  });
  return juridico;
}

test("seguimiento de Penal: la compuerta no deja salir por la línea de Civil, así que espera sin tocar el chat", async (t) => {
  limpiarTareas();
  const juridico = await juridicoSinLineas(t);
  const vieja = await otraLinea({ rubro_id: juridico, area: "civil", active: false });
  const nueva = await lineaNueva(t, { rubro_id: juridico, area: "civil" });
  const { templateId } = await lineaYPlantilla();
  await ok(s().from("template_assignments").insert({ rubro_id: juridico, line_id: nueva, purpose: "seguimiento", template_id: templateId, variable_sources: ["contacto.nombre", "perfil.presentacion", "perfil.marca"] }));
  const antes = await ok(s().from("rubros").select("brand_name, agent_presentation_name, followup_enabled_since, followup_target_hours").eq("id", juridico).single());
  await ok(s().from("rubros").update({ brand_name: antes.brand_name || "Marca", agent_presentation_name: antes.agent_presentation_name || "Agente", followup_enabled_since: "2026-10-01T03:00:00Z", followup_target_hours: 60 }).eq("id", juridico));
  // Sin el recontacto por plantilla de las 72 h: acá se mira la línea.
  const config = sql(`select value from system_settings where key = '${CLAVE_RECONTACTO_PLANTILLA}'`);
  await ok(s().from("system_settings").upsert({ key: CLAVE_RECONTACTO_PLANTILLA, value: { juridico: { activo: false, via: "meta_plantilla", max_dia: 10 } } } as any, { onConflict: "key" }));
  t.after(async () => {
    limpiarTareas();
    await ok(s().from("rubros").update(antes).eq("id", juridico));
    if (config) await ok(s().from("system_settings").update({ value: JSON.parse(config) }).eq("key", CLAVE_RECONTACTO_PLANTILLA));
    else sql(`delete from system_settings where key = '${CLAVE_RECONTACTO_PLANTILLA}'`);
  });
  const prospectoDe = async (area: string, linea: string | null) => {
    const c = await crearContacto({ area, rubroId: juridico, nombre: "Ana" });
    const conv = (await ok(s().from("conversations").insert({ contact_id: c.id, channel_id: await canalId(area), area, ai_enabled: true, line_id: linea }).select("id").single())).id as string;
    for (const [direction, horas] of [["saliente", 3], ["entrante", 2], ["saliente", 0]] as const) {
      await ok(s().from("messages").insert({ conversation_id: conv, direction, sender_type: direction === "entrante" ? "prospecto" : "agente_ia", body: "Mensaje de prueba", created_at: new Date(BASE.getTime() - horas * 3600_000).toISOString() } as any));
    }
    return { ...c, conv, tarea: async () => (await ok(s().from("followup_tasks").select("status, status_reason, attempts").eq("contact_id", c.id).single())) as any };
  };
  const civil = await prospectoDe("civil", vieja);
  const penales = [
    { ...(await prospectoDe("penal", vieja)), linea: vieja },
    { ...(await prospectoDe("penal", null)), linea: "" },
  ];
  await planFollowups({ now: masTarde(BASE, 45) });
  await runDueFollowups({ now: HORA });
  const delCivil = await civil.tarea();
  assert.deepEqual([delCivil.status, salio(civil.phone)], ["enviada", [numeroDe(nueva)]], delCivil.status_reason);
  for (const p of penales) {
    const tarea = await p.tarea();
    assert.match(tarea.status_reason, /de Penal no puede salir por la línea de Civil/);
    assert.deepEqual([tarea.status, tarea.attempts, salio(p.phone), lineaDelChatEn(p.conv), cambiosDeLinea(p.conv)], ["pendiente", 0, [], p.linea, 0]);
    // Sin la 0720 no hay tabla de reservas.
    if (sql("select to_regclass('public.envio_reservas')")) assert.equal(sql(`select count(*) from envio_reservas where telefono = public.normalize_phone_ar('${p.phone}')`), "0");
  }
});

for (const tipo of ["inicio_cita", "llamada_pregunta"]) {
  test(`cita (${tipo}) sin línea activa: espera con el motivo verdadero y no en cada latido`, async (t) => {
    const juridico = await juridicoSinLineas(t);
    const vieja = await otraLinea({ rubro_id: juridico, area: "civil", active: false });
    const c = await crearContacto({ area: "civil", rubroId: juridico, nombre: "Ana" });
    const conv = (await ok(s().from("conversations").insert({ contact_id: c.id, channel_id: await canalId("civil"), area: "civil", ai_enabled: true, line_id: vieja }).select("id").single())).id as string;
    await ok(s().from("messages").insert({ conversation_id: conv, direction: "entrante", sender_type: "prospecto", body: "Hola", created_at: new Date(EN_HORARIO.getTime() - 3600_000).toISOString() } as any));
    const cita = await crearCitaIa({ contactId: c.id, conversationId: conv, area: "civil", now: EN_HORARIO });
    if (tipo === "llamada_pregunta") {
      sql(`update appointments set kind = 'llamada', starts_at = '${masTarde(EN_HORARIO, 2880).toISOString()}', ends_at = '${masTarde(EN_HORARIO, 2910).toISOString()}' where id = '${cita.id}';
           update cita_tareas set kind = '${tipo}', origin = 'recordatorio_cita' where appointment_id = '${cita.id}'`);
    }
    sql(`update cita_tareas set scheduled_at = '${EN_HORARIO.toISOString()}' where appointment_id = '${cita.id}'`);
    t.after(() => sql(`update cita_tareas set status = 'cancelada' where appointment_id = '${cita.id}'`));
    // Al salir el inicio de la cita queda además su reagendamiento, ya programado: se mira la tarea de este tipo.
    const tarea = () => sql(`select status || '|' || coalesce(status_reason, '') from cita_tareas where appointment_id = '${cita.id}' and kind = '${tipo}'`);
    await ejecutarCitaTareasVencidas({ now: EN_HORARIO });
    assert.match(tarea(), /^programada\|.*desactivada. Falta una línea activa/);
    assert.equal(sql(`select (scheduled_at > '${EN_HORARIO.toISOString()}')::text from cita_tareas where appointment_id = '${cita.id}'`), "true");
    assert.deepEqual(salio(c.phone), []);
    const nueva = await lineaNueva(t, { rubro_id: juridico, area: "civil" });
    await ejecutarCitaTareasVencidas({ now: masTarde(EN_HORARIO, 20) });
    assert.deepEqual([tarea().split("|")[0], salio(c.phone)], ["enviada", [numeroDe(nueva)]]);
    const otras = sql(`select kind || '|' || status from cita_tareas where appointment_id = '${cita.id}' and kind <> '${tipo}'`);
    assert.equal(otras, tipo === "inicio_cita" ? "reagendamiento|programada" : "");
  });
}

test("3.2: retomar el chat mientras llega el acuse de entrega: quedan los dos cambios (diez veces)", async () => {
  for (let i = 0; i < 10; i++) {
    const c = await crearCampana(`matriz acuse ${i}`, 1);
    const [x] = c.destinatarios;
    await tick(c.campaignId);
    const conv = await ok(s().from("conversations").select("id").eq("contact_id", x.contactId).single());
    const msg = await ok(s().from("messages").select("id, external_message_id").eq("conversation_id", conv.id).single());
    const [tomado] = await Promise.all([
      db().rpc("claim_manual_send", { p_conversation: conv.id }),
      applyDeliveryStatus({ id: msg.external_message_id, status: "read", timestamp: String(Math.floor(Date.now() / 1000)) }),
    ]);
    assert.equal(tomado.error, null);
    const chat = await ok(s().from("conversations").select("ai_enabled, status, human_takeover_at").eq("id", conv.id).single());
    assert.deepEqual([chat.ai_enabled, chat.status, !!chat.human_takeover_at], [false, "requiere_atencion_humana", true]);
    assert.equal((await ok(s().from("messages").select("delivery_status").eq("id", msg.id).single())).delivery_status, "leido");
    assert.equal((await fila(c.campaignId, x.ccId)).status, "leido");
  }
});

/** Dos campañas de una línea con un solo lugar en el día. */
async function dosContraUnLugar(campos: Record<string, unknown>) {
  sql("update campaigns set status = 'pausada' where status = 'en_curso'"); // solo lo de esta prueba
  // Lanzar confirma la plantilla en Meta.
  const { data: tpl } = await db().from("whatsapp_templates").select("meta_template_id, name, language, status, category, components").eq("waba_id", WABA).limit(1).single();
  interceptar = (u) => (u.pathname === `/v21.0/${WABA}/message_templates` ? respuesta(200, { data: [{ ...(tpl as any), id: (tpl as any).meta_template_id }] }) : undefined);
  const campanas: Awaited<ReturnType<typeof crearCampana>>[] = [];
  for (const n of ["A", "B"]) {
    const c = await crearCampana(`matriz un lugar ${n} ${randomUUID().slice(0, 6)}`, 1);
    await ok(s().from("campaigns").update(campos as any).eq("id", c.campaignId));
    campanas.push(c);
  }
  const filas = () => Promise.all(campanas.map((c) => fila(c.campaignId, c.destinatarios[0].ccId)));
  return { campanas, filas };
}
/** Sale una sola; la otra queda en cola, sin intento gastado y con el motivo a la vista. */
async function unaSolaYLaOtraEnCola(x: Awaited<ReturnType<typeof dosContraUnLugar>>, salieron: number, motivos: string) {
  const filas = await x.filas();
  assert.equal(salieron, 1, motivos);
  assert.deepEqual(filas.map((f) => f.status).sort(), ["enviado", "pendiente"], motivos);
  assert.equal(filas.find((f) => f.status === "pendiente").attempts, 0);
  assert.match(motivos, /límite/i);
}

for (const modo of ["launchCampaign y el latido", "dos latidos superpuestos"] as const) {
  for (const proveedor of ["meta", "wasender"] as const) {
    test(`2.5 con ${modo}, por ${proveedor}: queda un lugar y sale una sola`, async (t) => {
      let ahora = EN_HORARIO;
      let campos: Record<string, unknown>;
      if (proveedor === "meta") {
        const linea = await otraLinea({ daily_limit: 1 });
        await asignar(linea, "campana");
        campos = { line_id: linea };
      } else {
        const linea = await lineaPorQr({ limite_diario: 1 });
        ahora = horaDeLinea(linea.id);
        campos = { proveedor: "wasender", wasender_line_id: linea.id, wasender_plantilla_id: linea.plantilla, wasender_rotar_inicio: false };
      }
      const x = await dosContraUnLugar(campos);
      t.mock.timers.enable({ apis: ["Date"], now: ahora });
      red.demoraEnvioMs = 150;
      t.after(() => void (red.demoraEnvioMs = 0));
      let res: unknown;
      if (modo === "dos latidos superpuestos") res = await Promise.all([tickAllActiveCampaigns(), tickAllActiveCampaigns()]);
      else {
        sql(`update campaigns set status = 'pausada' where id = '${x.campanas[0].campaignId}'`);
        res = await Promise.all([launchCampaign(x.campanas[0].campaignId), tickAllActiveCampaigns()]);
      }
      const salieron = salidasQr.length + x.campanas.reduce((n, c) => n + red.enviosA(c.destinatarios[0].phone).length, 0);
      const despues = await Promise.all([tickAllActiveCampaigns(), tickAllActiveCampaigns()]);
      const total = salidasQr.length + x.campanas.reduce((n, c) => n + red.enviosA(c.destinatarios[0].phone).length, 0);
      assert.equal(total, salieron, "los latidos siguientes no mandan la otra");
      await unaSolaYLaOtraEnCola(x, total, JSON.stringify([res, despues, (await x.filas()).map((f) => f.error)]));
    });
  }
}

test("choque y «sin verificar» no gastan un intento: el primer envío real conserva su reintento", async () => {
  const c = await crearCampana("matriz intentos", 1);
  const [x] = c.destinatarios;
  await ocupar(x.contactId);
  await tick(c.campaignId);
  let f = await fila(c.campaignId, x.ccId);
  assert.deepEqual([f.status, f.attempts, f.send_uncertain], ["pendiente", 0, false], f.error);
  assert.match(f.error, /^Diferido/);
  assert.equal(sql(`select diferido_hasta > now() from campaign_contacts where id = '${x.ccId}'`), "t", "no antes de");
  assert.equal(sql(`select status from campaigns where id = '${c.campaignId}'`), "en_curso");
  pasaronOnceMinutos(x.contactId);
  red.fallasRpc.set("envio_reservar", 3);
  for (let i = 0; i < 3; i++) await tick(c.campaignId);
  f = await fila(c.campaignId, x.ccId);
  assert.deepEqual([f.status, f.attempts], ["revisar", 0], f.error);
  assert.equal((await db().rpc("campaign_review_action", { p_campaign_contact: x.ccId, p_action: "reintentar" })).data, "ok");
  red.responder(x.phone, { status: 429, body: { error: { code: 130429, message: "Rate limit hit" } } });
  await tick(c.campaignId);
  f = await fila(c.campaignId, x.ccId);
  assert.deepEqual([f.status, f.attempts], ["pendiente", 1], f.error);
  await tick(c.campaignId);
  assert.deepEqual([(await fila(c.campaignId, x.ccId)).status, red.enviosA(x.phone).length], ["enviado", 2]);
});

test("una fila cortada en una campaña pausada se destraba desde el latido, también con la pausa general, sin enviar", async (t) => {
  const c = await crearCampana("matriz cortada pausada", 2);
  const [sin, con] = c.destinatarios;
  sql(`update campaign_contacts set status = 'enviando', claim_token = gen_random_uuid(), claimed_at = now() - interval '11 minutes', attempts = 1 where id in ('${sin.ccId}', '${con.ccId}');
       update campaign_contacts set send_started_at = now() - interval '11 minutes' where id = '${con.ccId}';
       update campaigns set status = 'pausada' where id = '${c.campaignId}'`);
  await fijarPausa(CON_PAUSA);
  t.after(() => fijarPausa(SIN_PAUSA));
  assert.deepEqual(await tickAllActiveCampaigns(), []);
  const [a, b] = [await fila(c.campaignId, sin.ccId), await fila(c.campaignId, con.ccId)];
  assert.deepEqual([a.status, a.attempts], ["pendiente", 0]);
  assert.deepEqual([b.status, b.send_uncertain], ["revisar", true]);
  assert.equal(red.enviosA(sin.phone).length + red.enviosA(con.phone).length, 0);
  assert.equal(sql(`select status from campaigns where id = '${c.campaignId}'`), "pausada");
});

test("2.2 en campañas: una baja entre la reserva y el envío: no sale nada y el teléfono queda libre", async () => {
  const c = await crearCampana("matriz baja campaña", 1);
  const [x] = c.destinatarios;
  let bajas = 0;
  interceptar = (u) => {
    if (u.pathname !== RESERVA || bajas++) return;
    sql(`insert into contact_detentions (rubro_id, contact_id, motive, source) values ('${AGENCIA}', '${x.contactId}', 'no_contacto', 'agente')`);
  };
  await tick(c.campaignId);
  assert.deepEqual([bajas, red.enviosA(x.phone).length, (await fila(c.campaignId, x.ccId)).status], [1, 0, "opt_out"]);
  const otra = await db().rpc("envio_reservar" as any, { p_origen: "seguimiento", p_referencia: randomUUID(), p_contacto: x.contactId });
  assert.deepEqual(otra.data, { resultado: "ok" });
});

test("lo que escribe una persona no pasa por la reserva: sale aunque otro envío tenga el teléfono", async () => {
  const c = await crearContacto({ area: "agencia_0km", rubroId: AGENCIA });
  const { lineId } = await lineaYPlantilla();
  const conv = (await ok(s().from("conversations").insert({ contact_id: c.id, channel_id: await canalId("agencia_0km"), area: "agencia_0km", ai_enabled: true, line_id: lineId }).select("id").single())).id as string;
  await ocupar(c.id);
  await sendOutboundMessage({ conversationId: conv, senderType: "admin", body: "Hola, te escribo yo." }).catch((e) => assert.fail(e.message));
  assert.equal(red.enviosA(c.phone).length, 1);
});

test("corte al leer el perfil: el turno del recontacto espera sin descartarse y después sale", async (t) => {
  const x = await paraRecontacto(t, await otraLinea());
  let cortes = 0;
  interceptar = (u) => (u.pathname === "/rest/v1/rubros" && u.searchParams.get("select")?.includes("whatsapp_phone") ? (cortes++, respuesta(500, { message: "Falla simulada", code: "PRUEBA" })) : x.gemini(u));
  for (let i = 0; i < 5; i++) await x.correr();
  const m = await x.marca();
  assert.ok(cortes >= 5);
  assert.deepEqual([m.recontacto_estado ?? null, m.recontacto_intentos ?? 0, x.llamadas.modelo, red.enviosA(x.phone).length], [null, 0, 0, 0], JSON.stringify(m));
  interceptar = x.gemini;
  await x.correr();
  assert.equal(red.enviosA(x.phone).length, 1, JSON.stringify(await x.marca()));
});

/** Alguien al que le toca el segundo intento por QR. */
async function paraSegundo(t: any) {
  limpiarTareas();
  sql("update campaign_contacts set sent_at = now() - interval '60 days' where status in ('entregado', 'leido')"); // los de otras pruebas
  const linea = await lineaPorQr();
  const ahora = horaDeLinea(linea.id);
  const { campaignId, destinatarios } = await crearCampana(`matriz segundo ${randomUUID().slice(0, 6)}`, 1);
  const [x] = destinatarios;
  await ok(s().from("campaigns").update({ proveedor: "wasender", wasender_line_id: linea.id, status: "finalizada" } as any).eq("id", campaignId));
  sql(`update campaign_contacts set status = 'entregado', sent_at = '${new Date(ahora.getTime() - 8 * 24 * 3600_000).toISOString()}' where id = '${x.ccId}'`);
  await ok(s().from("conversations").insert({ contact_id: x.contactId, channel_id: await canalId("agencia_0km"), area: "agencia_0km", ai_enabled: true }));
  await ok(s().from("rubros").update({ segundo_intento_desde: "2026-10-01T03:00:00Z" } as any).eq("id", AGENCIA));
  t.after(() => void sql(`update rubros set segundo_intento_desde = null where id = '${AGENCIA}'`));
  const registro = async () => (await ok(s().from("wasender_segundos_intentos" as any).select("status, error").eq("contact_id", x.contactId).maybeSingle())) as any;
  const avisos = () => Number(sql(`select count(*) from opportunity_events e join opportunities o on o.id = e.opportunity_id where o.contact_id = '${x.contactId}' and e.reason like 'Segundo intento:%'`));
  const correr = (min = 0) => procesarSegundosIntentos({ now: masTarde(ahora, min) });
  return { ...x, ahora, registro, avisos, correr };
}

test("segundo intento sin verificar tres veces: no bloquea el teléfono y vence por plazo con su motivo", async (t) => {
  const x = await paraSegundo(t);
  let fallar = true;
  interceptar = (u, m) =>
    fallar && m === "HEAD" && u.pathname === "/rest/v1/messages" && u.searchParams.has("origin") && u.searchParams.has("sender_type") ? new Response(null, { status: 500 }) : undefined;
  for (let i = 0; i < 3; i++) await x.correr(i * 5);
  assert.equal((await x.registro()).status, "a_revisar", JSON.stringify(await x.registro()));
  fallar = false;
  assert.equal(salidasQr.length, 0);
  const libre = await db().rpc("envio_reservar" as any, { p_origen: "campana", p_referencia: randomUUID(), p_contacto: x.contactId });
  assert.deepEqual(libre.data, { resultado: "ok" }, "nunca se llamó a nadie: no es incierto");
  await x.correr(3 * 24 * 60); // pasaron los diez días
  const r = await x.registro();
  assert.equal(r.status, "fallido", JSON.stringify(r));
  assert.match(r.error, /^Venció el plazo de 10 días: no se envió\. Antes: Sin verificar/);
  assert.deepEqual([salidasQr.length, x.avisos()], [0, 0]);
});

test("segundo intento sin respuesta del proveedor: queda a revisar y se ve en el historial de la oportunidad", async (t) => {
  const x = await paraSegundo(t);
  let llamadas = 0;
  interceptar = (u) => {
    if (u.hostname !== "www.wasenderapi.com" || u.pathname.includes("on-whatsapp")) return;
    llamadas++;
    throw new TypeError("fetch failed");
  };
  await x.correr();
  await x.correr(30);
  await x.correr(4 * 24 * 60); // lo incierto no vence: lo resuelve una persona
  assert.deepEqual([(await x.registro()).status, llamadas, x.avisos()], ["a_revisar", 1, 1]);
});

test("segundo intento cortado en «enviando»: pasa a revisar, se avisa una vez y no se reenvía", async (t) => {
  const x = await paraSegundo(t);
  await x.correr();
  assert.deepEqual([(await x.registro()).status, salidasQr.length], ["enviado", 1]);
  sql(`update wasender_segundos_intentos set status = 'enviando', sent_at = null, updated_at = now() - interval '11 minutes' where contact_id = '${x.contactId}'`);
  await x.correr(30);
  await x.correr(60);
  const r = await x.registro();
  assert.deepEqual([r.status, salidasQr.length, x.avisos()], ["a_revisar", 1, 1], JSON.stringify(r));
});

test("campaña por otra línea: sale por la elegida y las respuestas salen por la última por la que la persona escribió", async () => {
  const [a, b] = [await otraLinea(), await otraLinea()];
  await asignar(b, "campana");
  const numero = (id: string) => telefonoDeLinea(sql(`select credential_key from profile_lines where id = '${id}'`));
  const c = await crearCampana("matriz otra línea", 1);
  const [x] = c.destinatarios;
  await ok(s().from("campaigns").update({ line_id: b }).eq("id", c.campaignId));
  const conv = (await ok(s().from("conversations").insert({ contact_id: x.contactId, channel_id: await canalId("agencia_0km"), area: "agencia_0km", ai_enabled: false, line_id: a }).select("id").single())).id as string;
  await tick(c.campaignId);
  assert.deepEqual(red.enviosA(x.phone).map((e) => e.phoneNumberId), [numero(b)], "por la elegida, nunca por otra");
  const linea = () => sql(`select line_id from conversations where id = '${conv}'`);
  assert.equal(linea(), a, "mientras la persona no escriba, el chat no cambia");
  const escribe = (lineId: string) =>
    handleInboundMessage({ area: "agencia_0km", channelType: "whatsapp", externalUserId: x.phone, phone: x.phone, body: "Hola", externalMessageId: `wamid.IN.${randomUUID()}`, lineId });
  const contesta = async () => {
    await sendOutboundMessage({ conversationId: conv, senderType: "admin", body: "Te respondo" });
    return red.enviosA(x.phone).at(-1)!.phoneNumberId;
  };
  const anotados = () => Number(sql(`select count(*) from ops_change_log where action = 'cambio_de_linea' and target = 'conversations:${conv}'`));
  assert.equal((await escribe(b)).conversationId, conv);
  assert.deepEqual([linea(), await contesta(), anotados()], [b, numero(b), 1]);
  await escribe(b);
  assert.equal(anotados(), 1, "sin cambio no se anota");
  await escribe(a);
  assert.deepEqual([linea(), await contesta(), anotados()], [a, numero(a), 2]);
});

test("un mensaje viejo que se reprocesa desde retenidos no devuelve el chat a la línea anterior", async () => {
  const [a, b] = [await otraLinea(), await otraLinea()];
  const c = await crearContacto({ area: "agencia_0km", rubroId: AGENCIA });
  const conv = (await ok(s().from("conversations").insert({ contact_id: c.id, channel_id: await canalId("agencia_0km"), area: "agencia_0km", ai_enabled: false, line_id: a }).select("id").single())).id as string;
  const ahora = Math.floor(Date.now() / 1000);
  const escribe = (lineId: string, hace: number) =>
    handleInboundMessage({ area: "agencia_0km", channelType: "whatsapp", externalUserId: c.phone, phone: c.phone, body: "Hola", externalMessageId: `wamid.IN.${randomUUID()}`, lineId, metadata: { provider_timestamp: String(ahora - hace) } });
  const linea = () => sql(`select line_id from conversations where id = '${conv}'`);
  assert.equal((await escribe(a, 100)).conversationId, conv);
  await escribe(b, 3600);
  assert.equal(linea(), a, "viejo: el chat se queda donde está");
  // Es más nuevo que el último que se guardó, pero no que el último que la persona mandó.
  await escribe(b, 1800);
  assert.equal(linea(), a);
  assert.equal(Number(sql(`select count(*) from ops_change_log where action = 'cambio_de_linea' and target = 'conversations:${conv}'`)), 0);
  await escribe(b, 10);
  assert.equal(linea(), b, "nuevo: pasa a la línea por la que escribió");
});

/** Corta la lectura de la conversación que hace el envío, antes de llamar a nadie. */
const corteAntesDeLlamar = (x: Awaited<ReturnType<typeof paraRecontacto>>) => (u: URL) =>
  u.pathname === "/rest/v1/conversations" && u.searchParams.get("select")?.includes("contact_identities") ? new Response(null, { status: 500 }) : x.gemini(u);
/** Salió: el teléfono queda tomado solo lo que dura la reserva, no para siempre. */
async function seLibera(contactId: string) {
  const pedir = async () => (await db().rpc("envio_reservar" as any, { p_origen: "campana", p_referencia: randomUUID(), p_contacto: contactId })).data as any;
  const enseguida = await pedir();
  assert.deepEqual([enseguida.resultado, enseguida.incierto], ["conflicto", false], JSON.stringify(enseguida));
  sql(`update envio_reservas set reservado_at = now() - interval '30 days' where telefono = (select public.normalize_phone_ar(phone) from contacts where id = '${contactId}')`);
  assert.deepEqual(await pedir(), { resultado: "ok" });
}

test("2.1: con más de diez inciertos al frente, el resto de la cola sale igual", async () => {
  const frente = await crearCampana("matriz inciertos", 11);
  sql(`update campaign_contacts set status = 'revisar', send_uncertain = true where campaign_id = '${frente.campaignId}';
       insert into envio_reservas (telefono, origen, referencia)
       select public.normalize_phone_ar(c.phone), 'campana', cc.id from campaign_contacts cc join contacts c on c.id = cc.contact_id where cc.campaign_id = '${frente.campaignId}'`);
  const b = await crearCampana("matriz detrás", 1);
  for (const d of frente.destinatarios) await sumar(b.campaignId, d.contactId, 0);
  // Un latido por minuto durante un rato más que la espera.
  for (let i = 0; i < 25; i++) {
    await tick(b.campaignId);
    sql(`update campaign_contacts set diferido_hasta = diferido_hasta - interval '61 seconds' where campaign_id = '${b.campaignId}'`);
  }
  assert.equal(red.enviosA(b.destinatarios[0].phone).length, 1, "el que está libre sale");
  assert.deepEqual(frente.destinatarios.map((d) => red.enviosA(d.phone).length), frente.destinatarios.map(() => 0));
});

test("2.1 Marketing: a quien ya se difirió se lo mira después de los demás, en las dos formas de elegir", async () => {
  for (const nombre of ["PRUEBA matriz orden", AUTO_CAMPAIGN_NAME]) {
    const mk = await ok(s().from("campaigns").insert({ name: nombre, area: "marketing", channel_id: await canalId("marketing"), message_template_name: "x", status: "en_curso" } as any).select("id").single());
    const ids: string[] = [];
    for (const [prioridad, puntaje] of [[0, 90], [1, 10]]) {
      const c = await crearContacto({ area: "marketing" });
      await ok(s().from("marketing_leads" as any).insert({ contact_id: c.id, analysis_status: "listo", priority: "alta", lead_score: puntaje, hook: "Gancho de prueba" } as any).select("id"));
      ids.push(await sumar(mk.id, c.id, prioridad));
    }
    const elegido = async () => ((await pickNextMarketingContact(mk.id)) as any).campaignContactId;
    assert.equal(await elegido(), ids[0], nombre);
    sql(`update campaign_contacts set diferido_hasta = now() - interval '1 second' where id = '${ids[0]}'`);
    assert.equal(await elegido(), ids[1], nombre);
    sql(`update campaigns set status = 'pausada' where id = '${mk.id}'`);
  }
});

test("2.4 recontacto: una falla antes de llamar al proveedor no deja el teléfono como incierto y el turno se reintenta", async (t) => {
  const x = await paraRecontacto(t, await otraLinea());
  interceptar = corteAntesDeLlamar(x);
  await x.correr();
  const m = await x.marca();
  assert.deepEqual([m.recontacto_estado ?? null, m.recontacto_incierto ?? false, m.recontacto_intentos, red.enviosA(x.phone).length], [null, false, 1, 0], JSON.stringify(m));
  interceptar = x.gemini;
  await x.correr();
  assert.equal(red.enviosA(x.phone).length, 1, JSON.stringify(await x.marca()));
});

test("2.4 recontacto: si la falla previa se repite, el turno se cierra al límite y el teléfono queda libre", async (t) => {
  const x = await paraRecontacto(t, await otraLinea());
  interceptar = corteAntesDeLlamar(x);
  for (let i = 0; i < 3; i++) await x.correr();
  const m = await x.marca();
  assert.deepEqual([m.recontacto_estado, m.recontacto_incierto ?? false, x.llamadas.modelo, red.enviosA(x.phone).length], ["error", false, 2, 0], JSON.stringify(m));
  const libre = await db().rpc("envio_reservar" as any, { p_origen: "campana", p_referencia: randomUUID(), p_contacto: x.id });
  assert.deepEqual(libre.data, { resultado: "ok" });
});

test("2.4 recontacto que salió pero no se guardó en el chat: cuenta como salido, no como incierto", async (t) => {
  const x = await paraRecontacto(t, await otraLinea());
  interceptar = (u, m) => (m === "POST" && u.pathname === "/rest/v1/messages" ? new Response(null, { status: 500 }) : x.gemini(u));
  await x.correr();
  await x.correr();
  const m = await x.marca();
  assert.deepEqual([m.recontacto_estado, m.recontacto_incierto ?? false, red.enviosA(x.phone).length], ["hecho", false, 1], JSON.stringify(m));
  await seLibera(x.id);
});

test("segundo intento que salió pero no se guardó en el chat: cuenta como salido, no como incierto", async (t) => {
  const x = await paraSegundo(t);
  interceptar = (u, m) => (m === "POST" && u.pathname === "/rest/v1/messages" ? new Response(null, { status: 500 }) : undefined);
  await x.correr();
  assert.deepEqual([(await x.registro()).status, salidasQr.length], ["a_revisar", 1]);
  await seLibera(x.contactId);
});

test("la reserva es solo del servidor", () => {
  for (const rol of ["anon", "authenticated"]) {
    assert.equal(sql(`select has_function_privilege('${rol}', 'public.envio_reservar(text,uuid,uuid,integer,uuid,text,integer,timestamptz)', 'execute')`), "f");
    assert.equal(sql(`select has_table_privilege('${rol}', 'public.envio_reservas', 'select')`), "f");
  }
  assert.equal(sql("select relrowsecurity from pg_class where oid = 'public.envio_reservas'::regclass"), "t");
  const lectura = "public.envio_estado_reservas(text[],integer)";
  for (const rol of ["anon", "authenticated"]) assert.equal(sql(`select has_function_privilege('${rol}', '${lectura}', 'execute')`), "f");
  assert.equal(sql(`select has_function_privilege('service_role', '${lectura}', 'execute')`), "t");
  // «stable»: la base no le deja escribir.
  assert.equal(sql(`select provolatile from pg_proc where oid = '${lectura}'::regprocedure`), "s");
});
