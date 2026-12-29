// 26/12 · El hilo de una campaña es el de WhatsApp de la línea que envía. Antes se tomaba «el primer canal del área»
// (en Jurídico, Instagram): el mensaje salía por WhatsApp, quedaba en un hilo de Instagram y la respuesta caía en
// otro, sin el contexto. Datos inventados y Meta simulado: ninguna llamada sale a internet.
import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { RedSimulada, SIN_PAUSA, canalId, crearContacto, db, esperarApi, fijarPausa, pedido, prepararSesionDePrueba, sql } from "./soporte/entorno";
import { EN_HORARIO } from "./soporte/campanas";
import { CampaignNotReadyError, launchCampaign, tickCampaign } from "@/lib/campaigns";
import { handleInboundMessage } from "@/lib/inbound";
import { ejecutarOperacion } from "@/lib/asistente/operaciones";
import { crearCampanaBorrador, type PedidoCampana } from "@/lib/asistente/campanas";
import { analyzeTemplate } from "@/lib/plantillas/catalogo";
import { POST as crearPorPantalla } from "@/app/api/campaigns/route";
import { procesarSegundosIntentos } from "@/lib/seguimiento/segundo-intento-motor";
import { cargarYEnviarPresupuesto } from "@/lib/marketing/presupuestos";
import { cifrar } from "@/lib/wasender/cifrado";
import { estadoDelPlan, fechaArgentina, instanteDelDia, planDelDia } from "@/lib/wasender/ritmo-humano";
import { GENERAL_SCHEDULE } from "@/lib/plantillas/catalogo";

const JURIDICO = "11111111-1111-1111-1111-111111111111";
const AGENCIA = "22222222-2222-2222-2222-222222222222";
const MARKETING = "44444444-4444-4444-4444-444444444444";
const CLAVE = "PRUEBA_CANAL_CIVIL";
const WABA = "200000000000077";
process.env[`${CLAVE}_PHONE_NUMBER_ID`] = "100000000000077";
process.env[`${CLAVE}_ACCESS_TOKEN`] = "token-canal-de-prueba";
process.env[`${CLAVE}_WABA_ID`] = WABA;
process.env.WHATSAPP_MARKETING_PHONE_NUMBER_ID = "100000000000078";
process.env.WHATSAPP_MARKETING_ACCESS_TOKEN = "token-marketing-de-prueba";
process.env.WASENDER_HABILITADO = "true";
process.env.WASENDER_CLAVE_CIFRADO = "clave-de-cifrado-solo-de-prueba";
(process.env as Record<string, string>).NODE_ENV = "test"; // sin el desfase al azar de Wasender
const salidasQr: string[] = [];

const META = {
  id: "meta-prueba-canal",
  name: "prueba_canal_civil",
  language: "es_AR",
  status: "APPROVED",
  category: "MARKETING",
  components: [{ type: "BODY", text: "Hola {{1}}, soy {{2}} de {{3}}.", example: { body_text: [["Juan", "Ana", "Marca"]] } }],
};

let red: RedSimulada;
let original: typeof fetch;
let lineId = "";
let templateId = "";
/** Líneas por QR que se leyeron solo para saber el canal. */
const lineasLeidas: string[] = [];
/** Con esto en `true`, la lectura de canales no devuelve ninguno de WhatsApp. */
let sinCanal = false;

async function ok<T>(q: PromiseLike<{ data: T; error: any }>): Promise<NonNullable<T>> {
  const { data, error } = await q;
  assert.equal(error, null, error?.message);
  return data as NonNullable<T>;
}

before(async () => {
  original = globalThis.fetch;
  red = new RedSimulada();
  const simulada = globalThis.fetch;
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    if (url.hostname === "www.wasenderapi.com") {
      if (url.pathname.includes("on-whatsapp")) return Response.json({ success: true, data: { exists: true } });
      salidasQr.push(url.pathname);
      return Response.json({ success: true, data: { msgId: Math.floor(Math.random() * 1e9), status: "in_progress" } });
    }
    if (url.pathname === "/rest/v1/wasender_lineas" && url.searchParams.get("select") === "area,rubro_id") lineasLeidas.push(url.searchParams.get("id") ?? "");
    // Lanzar confirma la plantilla en Meta: se responde como aprobada.
    if (url.pathname.endsWith(`/${WABA}/message_templates`)) return Response.json({ data: [META] });
    if (sinCanal && url.pathname === "/rest/v1/channels" && url.searchParams.get("type") === "eq.whatsapp") {
      return new Response("[]", { status: 200, headers: { "content-type": "application/json" } });
    }
    return simulada(input, init);
  }) as typeof fetch;
  await esperarApi();
  await prepararSesionDePrueba();
  await fijarPausa(SIN_PAUSA); // solo en la base de pruebas
  const s = db();
  await ok(s.from("rubros").update({ brand_name: "Marca De Prueba", agent_presentation_name: "Asesor De Prueba" }).eq("id", JURIDICO));
  const previa = await ok(s.from("profile_lines").select("id").eq("credential_key", CLAVE).limit(1));
  lineId = (previa as any[])[0]?.id ?? ((await ok(
    s.from("profile_lines").insert({ rubro_id: JURIDICO, area: "civil", label: "Civil de prueba", credential_key: CLAVE, answers_with_agent: false, use_for_campaigns: true }).select("id").single()
  )) as any).id;
  const meta = META;
  const a = analyzeTemplate(meta as any);
  const hay = await ok(s.from("whatsapp_templates").select("id").eq("waba_id", WABA).eq("name", meta.name));
  templateId = (hay as any[])[0]?.id ?? ((await ok(
    s.from("whatsapp_templates").insert({ waba_id: WABA, meta_template_id: meta.id, name: meta.name, language: meta.language, category: meta.category, status: meta.status, parameter_format: a.format, components: meta.components, body_text: a.bodyText, variables: a, campaign_compatible: a.campaignCompatible, incompatibilities: a.incompatibilities }).select("id").single()
  )) as any).id;
  const asignada = await ok(s.from("template_assignments").select("id").eq("line_id", lineId).eq("template_id", templateId));
  if (!(asignada as any[]).length) {
    await ok(s.from("template_assignments").insert({ rubro_id: JURIDICO, line_id: lineId, purpose: "campana", template_id: templateId, variable_sources: ["contacto.nombre", "perfil.presentacion", "perfil.marca"] }));
  }
});
beforeEach(() => {
  sinCanal = false;
});
after(() => {
  globalThis.fetch = original;
});

/** Campaña de Jurídico ya guardada con el canal que se le pida (por defecto, el equivocado: Instagram). */
async function campana(opts: { area?: string; canal?: string; estado?: string } = {}) {
  const area = opts.area ?? "civil";
  const canal = await canalId(area, opts.canal ?? "instagram");
  const c = (await ok(
    db().from("campaigns").insert({
      name: `PRUEBA canal ${randomUUID().slice(0, 8)}`, area, channel_id: canal, line_id: lineId, template_id: templateId,
      message_template_name: "prueba_canal_civil", status: opts.estado ?? "pausada", min_send_delay_seconds: 0, max_send_delay_seconds: 0, batch_size: 1000, batch_pause_seconds: 0,
    } as any).select("id").single()
  )) as any;
  const persona = await crearContacto({ area, rubroId: JURIDICO });
  await ok(db().from("campaign_contacts").insert({ campaign_id: c.id, contact_id: persona.id, status: "pendiente", priority: 1 }));
  return { id: c.id as string, canalViejo: canal, persona };
}

const fila = async (id: string) => (await ok(db().from("campaigns").select("channel_id, status, area").eq("id", id).single())) as any;
const hilos = async (contactId: string) =>
  (await ok(db().from("conversations").select("id, area, channel_id, channels(type)").eq("contact_id", contactId))) as any[];
const destinatario = async (id: string) => (await ok(db().from("campaign_contacts").select("status").eq("campaign_id", id).single())) as any;
const anotado = async (id: string) =>
  (await ok(db().from("ops_change_log").select("before, after").eq("action", "corregir_canal_campana").eq("target", `campaigns:${id}`))) as any[];

// El envío usa la hora real: si la prueba corre fuera del horario de envío, el tick se hace con una hora fija.
const enviar = async (id: string) => {
  await ok(db().from("campaigns").update({ status: "en_curso", last_sent_at: null } as any).eq("id", id));
  return tickCampaign(id, { now: EN_HORARIO });
};

test("una campaña guardada con Instagram se corrige sola al lanzarla, queda anotado y la respuesta cae en el mismo hilo", async () => {
  const c = await campana();
  const wa = await canalId("civil");
  await launchCampaign(c.id);
  assert.equal((await fila(c.id)).channel_id, wa, "quedó el canal de WhatsApp");
  assert.deepEqual(await anotado(c.id), [{ before: { channel_id: c.canalViejo }, after: { channel_id: wa } }]);
  // Por si la prueba corre fuera de horario, el envío se completa con la hora fija.
  if (red.enviosA(c.persona.phone).length === 0) await enviar(c.id);
  assert.equal(red.enviosA(c.persona.phone).length, 1);
  const antes = await hilos(c.persona.id);
  assert.deepEqual(antes.map((h) => [h.channels.type, h.area]), [["whatsapp", "civil"]], "un solo hilo, de WhatsApp");

  await ok(db().from("conversations").update({ ai_enabled: false }).eq("id", antes[0].id));
  const entrante = await handleInboundMessage({ area: "civil", channelType: "whatsapp", externalUserId: c.persona.phone, phone: c.persona.phone, body: "Hola, me interesa", externalMessageId: `wamid.PRUEBA.entra.${randomUUID()}` });
  assert.equal(entrante.conversationId, antes[0].id, "la respuesta cae en el hilo de la campaña");
});

test("una campaña en curso con el canal equivocado se corrige en el envío y registra el mensaje en WhatsApp", async () => {
  const c = await campana({ canal: "facebook", estado: "en_curso" });
  const r = await enviar(c.id);
  assert.equal(r.action, "sent", r.detail);
  assert.equal((await fila(c.id)).channel_id, await canalId("civil"));
  assert.deepEqual((await hilos(c.persona.id)).map((h) => h.channels.type), ["whatsapp"]);
  assert.equal((await anotado(c.id)).length, 1);
});

test("una campaña que ya está bien no se toca ni se anota", async () => {
  const c = await campana({ canal: "whatsapp", estado: "en_curso" });
  assert.equal((await enviar(c.id)).action, "sent");
  assert.equal((await anotado(c.id)).length, 0);
});

test("una base de Penal que sale por la línea de Civil: el hilo es el de WhatsApp de Civil", async () => {
  const c = await campana({ area: "penal", canal: "whatsapp", estado: "en_curso" });
  const r = await enviar(c.id);
  assert.equal(r.action, "sent", r.detail);
  const despues = await fila(c.id);
  assert.equal(despues.channel_id, await canalId("civil"));
  assert.equal(despues.area, "penal", "el área de la base no cambia");
  assert.deepEqual((await hilos(c.persona.id)).map((h) => [h.channel_id, h.area]), [[despues.channel_id, "civil"]]);
});

test("sin un canal de WhatsApp para la línea: no sale nada, la persona sigue en la cola y se dice el motivo", async () => {
  const c = await campana({ estado: "en_curso" });
  sinCanal = true;
  const r = await tickCampaign(c.id, { now: EN_HORARIO });
  assert.equal(r.action, "not_running");
  assert.match(r.detail ?? "", /canal de WhatsApp/);
  assert.equal((await destinatario(c.id)).status, "pendiente");

  await ok(db().from("campaigns").update({ status: "pausada" }).eq("id", c.id));
  await assert.rejects(launchCampaign(c.id), (e: Error) => e instanceof CampaignNotReadyError && /canal de WhatsApp/.test(e.message));
  const despues = await fila(c.id);
  assert.deepEqual([despues.status, despues.channel_id], ["pausada", c.canalViejo]);
  assert.equal(red.enviosA(c.persona.phone).length, 0);
});

async function baseDe(area: string): Promise<{ baseId: string; nombre: string }> {
  const nombre = `PRUEBA base ${randomUUID().slice(0, 8)}`;
  const base = (await ok(db().from("imported_bases").insert({ area, name: nombre, source_label: "prueba", total_rows: 1 }).select("id").single())) as any;
  const persona = await crearContacto({ area, rubroId: JURIDICO });
  await ok(db().from("imported_base_rows").insert({ base_id: base.id, contact_id: persona.id, row_number: 1, raw_data: {}, status: "creado" }));
  return { baseId: base.id, nombre };
}

test("el asistente arma la propuesta con el canal de WhatsApp, no con el primero del área", async () => {
  // Como en producción: el primer canal cargado de Civil es Instagram.
  sql(`update public.channels set created_at = now() - interval '10 years' where area = 'civil' and type = 'instagram'`);
  const base = await baseDe("civil");
  const nombreLinea = ((await ok(db().from("profile_lines").select("label").eq("id", lineId).single())) as any).label;
  let pedidoGuardado: PedidoCampana | null = null;
  const r: any = await ejecutarOperacion(
    "proponer_campana",
    { nombre: "PRUEBA asistente", base: base.nombre, linea: nombreLinea, plantilla: "prueba_canal_civil" },
    { slug: "juridico", rubroId: JURIDICO, guardar: async (_t: string, _ti: string, _r: string, p: any) => ((pedidoGuardado = p.pedido), { id: "p1" }), agregarPropuesta: () => {} } as any
  );
  assert.equal(r.error, undefined, r.error);
  assert.equal(pedidoGuardado!.channel_id, await canalId("civil"));
});

test("una propuesta vieja guardada con Instagram crea la campaña en WhatsApp", async () => {
  const base = await baseDe("civil");
  const r = await crearCampanaBorrador({ nombre: "PRUEBA propuesta vieja", area: "civil", channel_id: await canalId("civil", "instagram"), base_id: base.baseId, line_id: lineId, template_id: templateId, run_days: null, daily_send_limit: null });
  assert.equal((await fila(r.campana_id)).channel_id, await canalId("civil"));
});

test("una propuesta con un canal de otro perfil se rechaza", async () => {
  const base = await baseDe("civil");
  await assert.rejects(
    crearCampanaBorrador({ nombre: "PRUEBA cruzada", area: "civil", channel_id: await canalId("marketing"), base_id: base.baseId, line_id: lineId, template_id: templateId, run_days: null, daily_send_limit: null }),
    /no es de este perfil/
  );
});

const porPantalla = async (cuerpo: Record<string, unknown>) =>
  crearPorPantalla(pedido("http://local/api/campaigns", { method: "POST", body: JSON.stringify(cuerpo) }));

test("la pantalla no crea campañas sobre Instagram, y con una base de Penal por la línea de Civil guarda el canal de Civil", async () => {
  const mala = await porPantalla({ name: "PRUEBA instagram", channel_id: await canalId("civil", "instagram") });
  assert.equal(mala.status, 400);
  assert.match((await mala.json()).error, /WhatsApp/);

  const bien = await porPantalla({ name: "PRUEBA penal", channel_id: await canalId("penal"), line_id: lineId });
  assert.equal(bien.status, 200);
  const { campaign } = await bien.json();
  assert.deepEqual([campaign.area, campaign.channel_id], ["penal", await canalId("civil")]);
});

test("el segundo intento por QR queda en el hilo de WhatsApp aunque el de Instagram sea el más reciente", async (t) => {
  const s = db();
  const linea = (await ok(
    s.from("wasender_lineas" as any).insert({ rubro_id: AGENCIA, area: "agencia_0km", nombre: `PRUEBA canal ${randomUUID().slice(0, 6)}`, telefono: `+${(await crearContacto()).phone}`, estado: "connected", habilitada: true, api_key_cifrada: cifrar("llave-de-prueba"), calentamiento_desde: "2026-08-01T00:00:00Z" } as any).select("id").single()
  )) as any;
  const plantillas = await ok(s.from("wasender_plantillas" as any).select("id").eq("rubro_id", AGENCIA).eq("nombre", "canal_segundo_intento"));
  if (!(plantillas as any[]).length) {
    await ok(s.from("wasender_plantillas" as any).insert({ rubro_id: AGENCIA, nombre: "canal_segundo_intento", uso: "campana", cuerpo: "Hola {nombre}, ¿seguís buscando auto?", variantes: ["Buenas {nombre}, ¿seguís buscando auto?", "{nombre}, ¿te sigo pasando opciones?", "Hola {nombre}, ¿retomamos la búsqueda?"] } as any));
  }
  await ok(s.from("rubros").update({ brand_name: "Marca De Prueba", agent_presentation_name: "Asesor De Prueba" }).eq("id", AGENCIA));
  const plan = planDelDia(linea.id, fechaArgentina(EN_HORARIO), { inicio: GENERAL_SCHEDULE.startHour, fin: GENERAL_SCHEDULE.endHour });
  let minuto = plan.arranque;
  while (!estadoDelPlan(plan, minuto).puede) minuto++;
  const ahora = instanteDelDia(EN_HORARIO, minuto);

  const persona = await crearContacto({ area: "agencia_0km", rubroId: AGENCIA });
  // La red social puede no estar cargada en la base de pruebas.
  sql(`insert into public.channels (area, type, label) values ('agencia_0km', 'instagram', 'Instagram de prueba') on conflict (area, type) do nothing`);
  const hilo = async (type: string, at: string) =>
    ((await ok(s.from("conversations").insert({ contact_id: persona.id, channel_id: await canalId("agencia_0km", type), area: "agencia_0km", last_message_at: at }).select("id").single())) as any).id as string;
  const wa = await hilo("whatsapp", "2026-10-01T12:00:00Z");
  const ig = await hilo("instagram", "2026-10-05T12:00:00Z");
  const camp = (await ok(s.from("campaigns").insert({ name: `PRUEBA segundo ${randomUUID().slice(0, 8)}`, area: "agencia_0km", channel_id: await canalId("agencia_0km"), message_template_name: "x", status: "finalizada", proveedor: "wasender", wasender_line_id: linea.id } as any).select("id").single())) as any;
  await ok(s.from("campaign_contacts").insert({ campaign_id: camp.id, contact_id: persona.id, status: "entregado", sent_at: new Date(ahora.getTime() - 8 * 24 * 3600_000).toISOString() }));
  // Otra persona de la misma campaña, antes en la cola y que ya contestó: se mira y no le sale nada.
  const contesto = await crearContacto({ area: "agencia_0km", rubroId: AGENCIA });
  const suHilo = (await ok(s.from("conversations").insert({ contact_id: contesto.id, channel_id: await canalId("agencia_0km"), area: "agencia_0km" }).select("id").single())) as any;
  await ok(s.from("messages").insert({ conversation_id: suHilo.id, sender_type: "prospecto", direction: "entrante", body: "Hola" }));
  await ok(s.from("campaign_contacts").insert({ campaign_id: camp.id, contact_id: contesto.id, status: "entregado", sent_at: new Date(ahora.getTime() - 9 * 24 * 3600_000).toISOString() }));
  await ok(s.from("rubros").update({ segundo_intento_desde: "2026-10-01T03:00:00Z" } as any).eq("id", AGENCIA));
  t.after(() => void sql(`update rubros set segundo_intento_desde = null where id = '${AGENCIA}'`));

  await procesarSegundosIntentos({ now: ahora });
  assert.equal(salidasQr.length, 1);
  assert.equal(lineasLeidas.filter((id) => id === `eq.${linea.id}`).length, 1, "la línea se lee una vez por campaña");
  const cuantos = async (id: string) => ((await ok(s.from("messages").select("id").eq("conversation_id", id))) as any[]).length;
  assert.deepEqual([await cuantos(wa), await cuantos(ig)], [1, 0]);
});

test("el presupuesto sale y queda en el hilo de WhatsApp aunque el pedido haya entrado por Instagram", async () => {
  const s = db();
  sql(`insert into public.channels (area, type, label) values ('marketing', 'instagram', 'Instagram de prueba') on conflict (area, type) do nothing`);
  const persona = await crearContacto({ area: "marketing", rubroId: MARKETING });
  const hilo = async (type: string) =>
    ((await ok(s.from("conversations").insert({ contact_id: persona.id, channel_id: await canalId("marketing", type), area: "marketing" }).select("id").single())) as any).id as string;
  const wa = await hilo("whatsapp");
  const ig = await hilo("instagram");
  // Escribió hace un rato por WhatsApp: la ventana de 24 h está abierta.
  await ok(s.from("messages").insert({ conversation_id: wa, sender_type: "prospecto", direction: "entrante", body: "Hola" }));
  const presupuesto = (await ok(s.from("marketing_budgets" as any).insert({ contact_id: persona.id, conversation_id: ig, detalle_pedido: "Una web" } as any).select("id").single())) as any;
  const archivo = `${presupuesto.id}/1.pdf`;
  red.storage.set(`presupuestos/${archivo}`, { bytes: new Uint8Array([37, 80, 68, 70]), contentType: "application/pdf", upsert: null });

  const r = await cargarYEnviarPresupuesto({ budgetId: presupuesto.id, archivoPath: archivo, archivoNombre: "presupuesto.pdf" });
  assert.equal(r.estado, "enviado", r.detalle);
  const salientes = async (id: string) => ((await ok(s.from("messages").select("id").eq("conversation_id", id).eq("direction", "saliente"))) as any[]).length;
  assert.deepEqual([await salientes(wa), await salientes(ig)], [1, 0]);
});

test("el presupuesto de quien solo escribió por Instagram abre su hilo de WhatsApp antes de salir", async () => {
  const s = db();
  sql(`insert into public.channels (area, type, label) values ('marketing', 'instagram', 'Instagram de prueba') on conflict (area, type) do nothing`);
  const persona = await crearContacto({ area: "marketing", rubroId: MARKETING });
  const ig = ((await ok(s.from("conversations").insert({ contact_id: persona.id, channel_id: await canalId("marketing", "instagram"), area: "marketing" }).select("id").single())) as any).id as string;
  const presupuesto = (await ok(s.from("marketing_budgets" as any).insert({ contact_id: persona.id, conversation_id: ig, detalle_pedido: "Una web" } as any).select("id").single())) as any;
  const archivo = `${presupuesto.id}/1.pdf`;
  red.storage.set(`presupuestos/${archivo}`, { bytes: new Uint8Array([37, 80, 68, 70]), contentType: "application/pdf", upsert: null });

  await cargarYEnviarPresupuesto({ budgetId: presupuesto.id, archivoPath: archivo, archivoNombre: "presupuesto.pdf" });
  const todos = await hilos(persona.id);
  assert.deepEqual(todos.map((h) => h.channels.type).sort(), ["instagram", "whatsapp"]);
  // Sin mensajes por WhatsApp no hay ventana abierta: nada queda escrito en el hilo de la red.
  assert.deepEqual(await ok(s.from("messages").select("id").eq("conversation_id", ig)), []);
});
