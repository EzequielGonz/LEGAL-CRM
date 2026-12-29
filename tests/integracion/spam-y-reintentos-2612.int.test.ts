// 26/12 · Freno por spam (131048) y reintentos de 131049 detrás de quien nunca recibió nada, contra la base de
// pruebas (reserva y cierre reales). Datos inventados y Meta simulado: ninguna llamada sale a internet.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";

import { RedSimulada, SIN_PAUSA, canalId, crearContacto, crearConversacion, db, esperarApi, fijarPausa, pedido, prepararSesionDePrueba, sql } from "./soporte/entorno";
import { AGENCIA, EN_HORARIO, WABA, crearCampana, estadoDestinatarios, lineaYPlantilla } from "./soporte/campanas";
import { GET as preparacion } from "@/app/api/campaigns/[id]/preparacion/route";
import { tickCampaign } from "@/lib/campaigns";
import { enviarReapertura } from "@/lib/chat/reapertura-servidor";
import { applyDeliveryStatus } from "@/lib/delivery-status";
import { reintentarLimitadosSolos } from "@/lib/envios/reintento-131049-servidor";
import { contactarFormulariosDeLanding } from "@/lib/landing-seguimiento";
import { AUTO_CAMPAIGN_NAME, pickNextMarketingContact } from "@/lib/marketing/outreach";
import { frenarLineaPorSpam, frenosSpamVigentes } from "@/lib/whatsapp/freno-spam-servidor";

(process.env as Record<string, string>).NODE_ENV = "test";

let red: RedSimulada;
before(async () => {
  red = new RedSimulada();
  await esperarApi();
  await prepararSesionDePrueba();
  await fijarPausa(SIN_PAUSA);
});
after(() => red.restaurar());

const ok = async (p: PromiseLike<{ data: any; error: any }>) => {
  const r = await p;
  if (r.error) throw new Error(r.error.message);
  return r.data;
};
const estadoCampana = async (id: string) => ok(db().from("campaigns").select("status, pause_reason").eq("id", id).single());
const rechazo = (codigo: number) => ({ status: 400, body: { error: { code: codigo, message: "rechazo de prueba" } } });

test("131048 al enviar: se pausan las dos campañas de la línea, nadie gasta intento y al reanudar sale la misma persona", async () => {
  const una = await crearCampana("spam uno", 2);
  const dos = await crearCampana("spam dos", 1);
  const [primera] = una.destinatarios;
  red.responder(primera.phone, rechazo(131048));

  const r = await tickCampaign(una.campaignId, { now: EN_HORARIO });

  assert.equal(r.action, "failed_send");
  for (const id of [una.campaignId, dos.campaignId]) {
    const c = await estadoCampana(id);
    assert.equal(c.status, "pausada");
    assert.match(c.pause_reason, /131048/);
  }
  const f = (await estadoDestinatarios(una.campaignId)).get(primera.ccId)!;
  assert.equal(f.status, "pendiente");
  assert.equal(f.attempts, 0);
  assert.equal(Object.keys(await frenosSpamVigentes()).length, 1);
  assert.equal((await tickCampaign(dos.campaignId, { now: EN_HORARIO })).action, "not_running");

  // Como cuando la reanuda el dueño: sale la misma persona, primera, y esta vez queda enviada.
  await ok(db().from("campaigns").update({ status: "en_curso", pause_reason: null, last_sent_at: null, next_delay_seconds: null }).eq("id", una.campaignId).select("id"));
  assert.equal((await tickCampaign(una.campaignId, { now: EN_HORARIO })).action, "sent");
  assert.equal((await estadoDestinatarios(una.campaignId)).get(primera.ccId)!.status, "enviado");
});

test("131048 por el aviso de estado: se pausa la campaña de la línea del envío", async () => {
  const c = await crearCampana("spam tardio", 2);
  assert.equal((await tickCampaign(c.campaignId, { now: EN_HORARIO })).action, "sent");
  const enviada = (await estadoDestinatarios(c.campaignId)).get(c.destinatarios[0].ccId)!;

  await applyDeliveryStatus({ id: enviada.message_id, status: "failed", timestamp: String(Math.floor(Date.now() / 1000)), errors: [{ code: 131048 }] });

  assert.equal((await estadoCampana(c.campaignId)).status, "pausada");

  // La pantalla recibe el aviso al querer reanudar, sin que eso la deje «no lista».
  const res = await preparacion(pedido(`http://local/api/campaigns/${c.campaignId}/preparacion`), { params: Promise.resolve({ id: c.campaignId }) });
  assert.match((await res.json()).aviso_spam, /131048/);
});

test("el reintento de 131049 vuelve a la cola detrás de quien nunca recibió nada, también de quien se suma después", async () => {
  const c = await crearCampana("reintento detras", 3);
  const [limitada, nueva] = c.destinatarios;
  const hace5dias = new Date(Date.now() - 5 * 86_400_000).toISOString();
  await ok(db().from("campaign_contacts").update({ queued_at: hace5dias, status: "fallo", error: JSON.stringify([{ code: 131049 }]), attempts: 1, sent_at: hace5dias, send_started_at: hace5dias }).eq("id", limitada.ccId));

  await reintentarLimitadosSolos();
  assert.equal((await estadoDestinatarios(c.campaignId)).get(limitada.ccId)!.status, "pendiente");
  const despues = await crearContacto({ area: "agencia_0km", rubroId: AGENCIA });
  await ok(db().from("campaign_contacts").insert({ campaign_id: c.campaignId, contact_id: despues.id, status: "pendiente", priority: 1 }).select("id"));

  const orden: string[] = [];
  for (let i = 0; i < 4; i++) {
    const fila = (await ok(db().rpc("campaign_claim_next", { p_campaign: c.campaignId, p_token: crypto.randomUUID() })))[0];
    orden.push(fila.contact_id);
  }
  assert.deepEqual(orden, [nueva.contactId, c.destinatarios[2].contactId, despues.id, limitada.contactId]);
});

test("Marketing elige al mejor lead: el reintento igual va detrás de quien nunca recibió nada", async () => {
  const campaignId = (
    await ok(db().from("campaigns").insert({ name: AUTO_CAMPAIGN_NAME, area: "marketing", channel_id: await canalId("marketing"), status: "en_curso" }).select("id").single())
  ).id as string;
  const sumar = async (puntaje: number, cola: string) => {
    const contacto = await crearContacto({ area: "marketing" });
    await ok(db().from("marketing_leads").insert({ contact_id: contacto.id, source_kind: "scraper", analysis_status: "listo", priority: "alta", lead_score: puntaje, hook: "gancho de prueba" }).select("id"));
    await ok(db().from("campaign_contacts").insert({ campaign_id: campaignId, contact_id: contacto.id, status: "pendiente", priority: 0, queued_at: cola }).select("id"));
    return contacto.id;
  };
  await sumar(99, new Date(Date.now() + 365 * 86_400_000).toISOString()); // turno de reintento
  const nuevo = await sumar(10, new Date().toISOString());

  const pick = await pickNextMarketingContact(campaignId);

  assert.equal(pick.kind, "ready");
  assert.equal(pick.kind === "ready" && pick.contactId, nuevo);
});

/** Deja vencidas las marcas de freno, como si hubieran pasado 25 horas (sin borrar nada). */
const vencerFrenos = () =>
  sql(`update system_settings set value = jsonb_set(value::jsonb, '{at}', to_jsonb('${new Date(Date.now() - 25 * 3_600_000).toISOString()}'::text)) where key like 'freno_spam:%'`);

test("con la línea frenada por spam, el reintento de 131049 no reabre una campaña terminada", async () => {
  const c = await crearCampana("terminada en linea frenada", 1);
  const [limitada] = c.destinatarios;
  const hace5dias = new Date(Date.now() - 5 * 86_400_000).toISOString();
  await ok(db().from("campaign_contacts").update({ status: "fallo", error: JSON.stringify([{ code: 131049 }]), attempts: 1, sent_at: hace5dias, send_started_at: hace5dias }).eq("id", limitada.ccId));
  await ok(db().from("campaigns").update({ status: "finalizada", finished_at: hace5dias }).eq("id", c.campaignId).select("id"));
  await frenarLineaPorSpam((await lineaYPlantilla()).lineId);

  await reintentarLimitadosSolos();
  assert.equal((await estadoCampana(c.campaignId)).status, "finalizada");
  assert.equal((await estadoDestinatarios(c.campaignId)).get(limitada.ccId)!.status, "fallo");

  // Pasadas las 24 horas, en otra tanda, vuelve como siempre.
  vencerFrenos();
  await reintentarLimitadosSolos();
  assert.equal((await estadoCampana(c.campaignId)).status, "en_curso");
  assert.equal((await estadoDestinatarios(c.campaignId)).get(limitada.ccId)!.status, "pendiente");
});

test("131048 al reabrir un chat a mano: se pausan las campañas de la línea", async (t) => {
  vencerFrenos();
  const c = await crearCampana("mientras se reabre", 1);
  const { lineId, templateId } = await lineaYPlantilla();
  const contacto = await crearContacto({ area: "agencia_0km", rubroId: AGENCIA, nombre: "Persona" });
  const chat = await crearConversacion(contacto.id, { area: "agencia_0km" });
  await ok(db().from("conversations").update({ line_id: lineId }).eq("id", chat).select("id"));
  red.responder(contacto.phone, rechazo(131048));
  // Antes de enviar, la reapertura le pregunta a Meta cómo está la plantilla.
  const viva = await ok(db().from("whatsapp_templates").select("meta_template_id, name, language, status, category, components").eq("id", templateId).single());
  const simulada = globalThis.fetch;
  t.mock.method(globalThis, "fetch", async (url: any, init?: any) =>
    String(url?.url ?? url).includes("/message_templates") ? Response.json({ data: [{ ...viva, id: viva.meta_template_id }] }) : simulada(url, init)
  );

  await assert.rejects(enviarReapertura(chat, { templateId, valores: {} } as any, EN_HORARIO), /131048/);

  assert.equal((await estadoCampana(c.campaignId)).status, "pausada");
  assert.ok(lineId in (await frenosSpamVigentes()));
});

test("131048 al escribirle a un formulario de la web: se pausan las campañas de la línea", async () => {
  vencerFrenos();
  const c = await crearCampana("mientras entra un formulario", 1);
  sql(`insert into whatsapp_templates (waba_id, meta_template_id, name, language, category, status)
    select '${WABA}', 'prueba-form-spam', 'form_recibido_autos', 'es_AR', 'UTILITY', 'APPROVED'
    where not exists (select 1 from whatsapp_templates where name = 'form_recibido_autos' and status = 'APPROVED' and missing_since is null)`);
  const contacto = await crearContacto({ area: "agencia_0km", nombre: "Ana" });
  sql(`update contacts set source = 'landing', created_at = '${new Date(EN_HORARIO.getTime() - 3600_000).toISOString()}' where id = '${contacto.id}'`);
  red.responder(contacto.phone, rechazo(131048));

  await contactarFormulariosDeLanding(EN_HORARIO);

  assert.equal(red.enviosA(contacto.phone).length, 1, "se intentó el envío");
  assert.equal((await estadoCampana(c.campaignId)).status, "pausada");
});
