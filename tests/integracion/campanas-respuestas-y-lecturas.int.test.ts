// Etapa 1B (25/12) · Lo que rodea al motor de campañas y puede ensuciar su resultado:
//   una respuesta no convierte en «enviado» a quien esa campaña nunca le escribió, y
//   una lectura fallida del análisis (Marketing) o del tope (formularios) no cierra a nadie ni inventa un motivo.
// Datos inventados y Meta simulado: ninguna llamada sale a internet.
import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { RedSimulada, SIN_PAUSA, canalId, crearContacto, db, esperarApi, fijarPausa, sql } from "./soporte/entorno";
import { CLAVE, EN_HORARIO, WABA, crearCampana, estadoDestinatarios } from "./soporte/campanas";
import { tickCampaign } from "@/lib/campaigns";
import { desenlaceDeDestinatario } from "@/lib/envios/desenlace";
import { handleInboundMessage } from "@/lib/inbound";
import { contactarFormulariosDeLanding } from "@/lib/landing-seguimiento";
import { AUTO_CAMPAIGN_NAME, pickNextMarketingContact } from "@/lib/marketing/outreach";
import { TEXTO_TOPE } from "@/lib/contacto/tope";
import { analyzeTemplate } from "@/lib/plantillas/catalogo";

const MARKETING = "44444444-4444-4444-4444-444444444444";
let red: RedSimulada;
let original: typeof fetch;
/** Devuelve true si a esa lectura hay que hacerla fallar. */
let falla: ((url: URL, metodo: string) => boolean) | null = null;
let fallaron = 0;

before(async () => {
  original = globalThis.fetch;
  red = new RedSimulada();
  const simulada = globalThis.fetch;
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    if (!falla?.(url, String(init?.method ?? "GET").toUpperCase())) return simulada(input, init);
    fallaron++;
    return new Response(JSON.stringify({ message: "Falla simulada", code: "PRUEBA" }), { status: 500, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  await esperarApi();
  await fijarPausa(SIN_PAUSA); // solo en la base de pruebas
});
beforeEach(() => {
  falla = null;
  fallaron = 0;
});
after(() => {
  globalThis.fetch = original;
});

const ok = async (p: PromiseLike<{ data: any; error: any }>) => {
  const r = await p;
  if (r.error) throw new Error(r.error.message);
  return r.data;
};
const leeLeads = (u: URL, m: string) => m === "GET" && u.pathname === "/rest/v1/marketing_leads";
const metricas = (id: string) => ok(db().rpc("campaign_metrics", { p_campaign: id }));
const destinatario = (id: string) => ok(db().from("campaign_contacts").select("status, error, review_reason, sent_at, send_started_at, send_uncertain, attempts").eq("id", id).single());
const responde = (phone: string) =>
  handleInboundMessage({ area: "agencia_0km", channelType: "whatsapp", externalUserId: phone, phone, body: "Hola, me interesa", externalMessageId: `wamid.PRUEBA.${randomUUID()}` });

test("quien está en conflicto y contesta el mensaje de la otra campaña no cuenta como enviado en la que nunca le escribió", async () => {
  const a = await crearCampana("responde A", 1);
  const [x] = a.destinatarios;
  const b = await crearCampana("responde B", 0);
  const ccB = (await ok(db().from("campaign_contacts").insert({ campaign_id: b.campaignId, contact_id: x.contactId, status: "pendiente", priority: 1 }).select("id").single())).id;
  await tickCampaign(a.campaignId, { now: EN_HORARIO });
  await tickCampaign(b.campaignId, { now: EN_HORARIO });
  assert.equal((await destinatario(ccB)).status, "revisar");

  assert.equal((await responde(x.phone)).status, "guardado");
  assert.equal((await destinatario(x.ccId)).status, "respondio", "a la que sí le escribió, le cuenta");
  const enB = await destinatario(ccB);
  assert.equal(enB.status, "revisar", "el conflicto sigue a la vista");
  assert.match(enB.review_reason, /^Conflicto entre campañas/);
  assert.equal(desenlaceDeDestinatario(enB), "no_enviado");
  const m = await metricas(b.campaignId);
  assert.deepEqual([m.enviados, m.personas_responden], [0, 0], JSON.stringify(m));
});

test("un envío que no se sabía si salió sí se confirma cuando la persona contesta", async () => {
  const { campaignId, destinatarios } = await crearCampana("incierto que contesta", 1);
  const [x] = destinatarios;
  red.responder(x.phone, { red: "sin_respuesta" });
  await tickCampaign(campaignId, { now: EN_HORARIO });
  assert.deepEqual([(await destinatario(x.ccId)).status, (await destinatario(x.ccId)).send_uncertain], ["revisar", true]);
  await responde(x.phone);
  assert.equal((await destinatario(x.ccId)).status, "respondio");
});

test("CAMP-11 en la prospección de Marketing: sin poder leer los análisis no se descarta a nadie", async () => {
  const camp = await ok(
    db().from("campaigns").insert({ name: AUTO_CAMPAIGN_NAME, area: "marketing", channel_id: await canalId("marketing"), message_template_name: "x", status: "en_curso" } as any).select("id").single()
  );
  const ids: string[] = [];
  for (let i = 0; i < 2; i++) {
    const c = await crearContacto({ area: "marketing", rubroId: MARKETING, nombre: `Negocio ${i}` }); // no viene de Google Maps
    ids.push((await ok(db().from("campaign_contacts").insert({ campaign_id: camp.id, contact_id: c.id, status: "pendiente", priority: 1 }).select("id").single())).id);
    await ok(db().from("marketing_leads" as any).insert({ contact_id: c.id, source_kind: "directa", analysis_status: "listo", priority: "alta", lead_score: 80 - i, hook: "Gancho de prueba" } as any));
  }
  falla = leeLeads;
  await assert.rejects(pickNextMarketingContact(camp.id));
  assert.ok(fallaron > 0, "se intentó leer los análisis");
  for (const id of ids) assert.deepEqual([(await destinatario(id)).status, (await destinatario(id)).error], ["pendiente", null]);

  // Tampoco si no se puede leer de qué campaña se trata: antes seguía con la apertura genérica.
  falla = (u, m) => m === "GET" && u.pathname === "/rest/v1/campaigns";
  await assert.rejects(pickNextMarketingContact(camp.id));

  falla = null;
  const pick = await pickNextMarketingContact(camp.id);
  assert.ok(pick.kind === "ready" && pick.campaignContactId === ids[0], JSON.stringify(pick));
});

test("CAMP-11 en Marketing con propuesta en PDF: sin poder leer el análisis, el negocio vuelve a la cola", async () => {
  const s = db();
  const clave = `${CLAVE}_MKT`;
  const waba = "200000000000044";
  process.env[`${clave}_PHONE_NUMBER_ID`] = "100000000000044";
  process.env[`${clave}_ACCESS_TOKEN`] = "token-de-prueba";
  process.env[`${clave}_WABA_ID`] = waba;
  await ok(s.from("rubros").update({ brand_name: "Marca De Prueba", agent_presentation_name: "Asesor De Prueba" }).eq("id", MARKETING));
  let linea = (await ok(s.from("profile_lines").select("id").eq("credential_key", clave).limit(1)))[0];
  linea ??= await ok(s.from("profile_lines").insert({ rubro_id: MARKETING, area: "marketing", label: "Línea de prueba", credential_key: clave, answers_with_agent: false, use_for_campaigns: true }).select("id").single());
  const meta = {
    id: "meta-prueba-propuesta",
    name: "prueba_propuesta_pdf",
    language: "es_AR",
    status: "APPROVED",
    category: "MARKETING",
    components: [{ type: "HEADER", format: "DOCUMENT" }, { type: "BODY", text: "Hola {{1}}, soy {{2}} de {{3}}.", example: { body_text: [["Juan", "Ana", "Marca"]] } }],
  };
  const a = analyzeTemplate(meta as any);
  let tpl = (await ok(s.from("whatsapp_templates").select("id").eq("waba_id", waba).eq("name", meta.name).limit(1)))[0];
  if (!tpl) {
    tpl = await ok(
      s.from("whatsapp_templates").insert({ waba_id: waba, meta_template_id: meta.id, name: meta.name, language: meta.language, category: meta.category, status: meta.status, parameter_format: a.format, components: meta.components, body_text: a.bodyText, variables: a, campaign_compatible: a.campaignCompatible, incompatibilities: a.incompatibilities } as any).select("id").single()
    );
    await ok(s.from("template_assignments").insert({ rubro_id: MARKETING, line_id: linea.id, purpose: "campana", template_id: tpl.id, variable_sources: ["contacto.nombre", "perfil.presentacion", "perfil.marca"] }));
  }
  const camp = await ok(
    s
      .from("campaigns")
      .insert({ name: "PRUEBA propuesta en PDF", area: "marketing", channel_id: await canalId("marketing"), line_id: linea.id, template_id: tpl.id, message_template_name: meta.name, status: "en_curso", started_at: new Date().toISOString(), min_send_delay_seconds: 0, max_send_delay_seconds: 0, batch_size: 1000, batch_pause_seconds: 0 } as any)
      .select("id")
      .single()
  );
  const c = await crearContacto({ area: "marketing", rubroId: MARKETING, nombre: "Negocio" });
  const cc = (await ok(s.from("campaign_contacts").insert({ campaign_id: camp.id, contact_id: c.id, status: "pendiente", priority: 1 }).select("id").single())).id;
  await ok(s.from("marketing_leads" as any).insert({ contact_id: c.id, source_kind: "directa", analysis_status: "listo", priority: "alta", hook: "Gancho de prueba" } as any));

  // Solo la lectura del análisis completo, que es la de la propuesta.
  falla = (u, m) => leeLeads(u, m) && u.searchParams.get("select") === "*" && u.searchParams.has("id");
  const r = await tickCampaign(camp.id, { now: EN_HORARIO });
  assert.ok(fallaron > 0, `se intentó leer el análisis: ${JSON.stringify(r)}`);
  const e = (await estadoDestinatarios(camp.id)).get(cc) as any;
  assert.equal(e.status, "pendiente", e.error);
  assert.match(e.error, /^Sin verificar \(1 de 3\): no se pudo leer el análisis/);
  assert.equal(red.enviosA(c.phone).length, 0);
});

test("formularios de la web: si no se puede leer el tope, el aviso no dice que ya recibió 3 mensajes", async () => {
  // Sin la plantilla aprobada no se llega a leer nada de la persona: la prueba deja la suya.
  sql(`insert into whatsapp_templates (waba_id, meta_template_id, name, language, category, status)
    select '${WABA}', 'prueba-form-autos', 'form_recibido_autos', 'es_AR', 'UTILITY', 'APPROVED'
    where not exists (select 1 from whatsapp_templates where name = 'form_recibido_autos' and status = 'APPROVED' and missing_since is null)`);
  const c = await crearContacto({ area: "agencia_0km", nombre: "Ana" });
  sql(`update contacts set source = 'landing', created_at = '${new Date(EN_HORARIO.getTime() - 3600_000).toISOString()}' where id = '${c.id}'`);
  falla = (u, m) => m === "GET" && u.pathname === "/rest/v1/contacts" && u.searchParams.get("select") === "phone" && u.searchParams.get("id") === `eq.${c.id}`;
  const r = await contactarFormulariosDeLanding(EN_HORARIO);
  assert.ok(fallaron > 0, `se intentó leer el tope: ${JSON.stringify(r)}`);
  assert.ok(!r.pendientes.some((p) => p.includes(TEXTO_TOPE)), r.pendientes.join(" | "));
  assert.ok(r.pendientes.some((p) => /No se pudo comprobar el tope de un formulario de agencia_0km/.test(p)), r.pendientes.join(" | "));
  assert.equal(red.enviosA(c.phone).length, 0);
});
