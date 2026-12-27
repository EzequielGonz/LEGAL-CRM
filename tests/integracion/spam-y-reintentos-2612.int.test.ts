// 26/12 · Freno por spam (131048) y reintentos de 131049 detrás de quien nunca recibió nada, contra la base de
// pruebas (reserva y cierre reales). Datos inventados y Meta simulado: ninguna llamada sale a internet.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";

import { RedSimulada, SIN_PAUSA, canalId, crearContacto, crearConversacion, db, esperarApi, fijarPausa, pedido, prepararSesionDePrueba, sql } from "./soporte/entorno";
import { AGENCIA, EN_HORARIO, WABA, crearCampana, estadoDestinatarios, lineaYPlantilla } from "./soporte/campanas";
import { GET as preparacion } from "@/app/api/campaigns/[id]/preparacion/route";
import { tickCampaign } from "@/lib/campaigns";
import { ejecutarOrdenDeCampana } from "@/lib/cerebro/manos/campanas-servidor";
import { enviarReapertura } from "@/lib/chat/reapertura-servidor";
import { applyDeliveryStatus } from "@/lib/delivery-status";
import { reintentarLimitadosSolos } from "@/lib/envios/reintento-131049-servidor";
import { contactarFormulariosDeLanding } from "@/lib/landing-seguimiento";
import { AUTO_CAMPAIGN_NAME, pickNextMarketingContact } from "@/lib/marketing/outreach";
import { ensureOpportunity } from "@/lib/opportunities";
import { frenarLineaPorSpam, frenosSpamVigentes, motivoFrenoAutomatico } from "@/lib/whatsapp/freno-spam-servidor";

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
/** El dueño reanuda a mano la última que pausó el freno: es lo que destraba lo automático pasadas las 24 horas. */
const retomaElDueno = () =>
  sql(`update campaigns set status = 'en_curso', pause_reason = null, started_at = now() - interval '3 days', reanudada_at = now() where id = (select id from campaigns where status = 'pausada' and pause_reason like '%(131048)%' order by created_at desc limit 1)`);
/** Le da permiso al Cerebro para lanzar en Autos y devuelve cómo dejarlo como estaba. Sirve con y sin la 0722 (permisos separados), que la base real todavía no tiene. */
function permisoDelCerebro(): () => void {
  const separados = sql("select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'empresa_arnes_rubro' and column_name = 'salidas'") === "1";
  const antes = JSON.parse(sql("select coalesce((select row_to_json(r)::text from empresa_arnes_rubro r where rubro = 'agencia_0km'), '{}')"));
  sql("insert into empresa_arnes_rubro (rubro, encendida) values ('agencia_0km', true) on conflict (rubro) do update set encendida = true");
  if (separados) sql("update empresa_arnes_rubro set salidas = true, salidas_vence_at = null where rubro = 'agencia_0km'");
  return () => void sql(`update empresa_arnes_rubro set encendida = ${antes.encendida ?? false}${separados ? `, salidas = ${antes.salidas ?? false}` : ""} where rubro = 'agencia_0km'`);
}
/** Otros archivos dejan líneas de Autos activas y sin credenciales en este proceso. */
const soloEstaLinea = async () => sql(`update profile_lines set active = false where area = 'agencia_0km' and id <> '${(await lineaYPlantilla()).lineId}'`);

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

  // Pasadas las 24 horas sigue esperando al dueño; cuando él reanuda una de la línea, vuelve como siempre.
  await crearCampana("la que espera al dueño", 1);
  await frenarLineaPorSpam((await lineaYPlantilla()).lineId);
  // Las que otras pruebas lanzaron hace segundos no son del dueño retomando esta línea.
  sql("update campaigns set reanudada_at = null where line_id is not null");
  vencerFrenos();
  await reintentarLimitadosSolos();
  assert.equal((await estadoCampana(c.campaignId)).status, "finalizada");
  retomaElDueno();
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
  retomaElDueno();
  await soloEstaLinea();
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

test("con la línea frenada, un formulario de la web espera sin reserva y sale cuando el freno vence", async () => {
  await soloEstaLinea();
  const { lineId } = await lineaYPlantilla();
  const contacto = await crearContacto({ area: "agencia_0km", nombre: "Bea" });
  sql(`update contacts set source = 'landing', created_at = '${new Date(EN_HORARIO.getTime() - 3600_000).toISOString()}' where id = '${contacto.id}'`);
  await frenarLineaPorSpam(lineId);

  const r = await contactarFormulariosDeLanding(EN_HORARIO);
  assert.equal(red.enviosA(contacto.phone).length, 0);
  assert.ok(r.pendientes.some((p) => /131048.*nada automático/.test(p)), r.pendientes.join(" | "));

  vencerFrenos();
  retomaElDueno();
  await contactarFormulariosDeLanding(EN_HORARIO);
  assert.equal(red.enviosA(contacto.phone).length, 1);
});

test("con la línea frenada, lo que lanza el dueño a mano sale y nadie lo vuelve a frenar", async () => {
  const { lineId } = await lineaYPlantilla();
  const c = await crearCampana("la reanuda el dueño", 1);
  await frenarLineaPorSpam(lineId);
  assert.equal((await estadoCampana(c.campaignId)).status, "pausada");
  await ok(db().from("campaigns").update({ status: "en_curso", pause_reason: null }).eq("id", c.campaignId).select("id"));
  await contactarFormulariosDeLanding(EN_HORARIO);
  assert.equal((await tickCampaign(c.campaignId, { now: EN_HORARIO })).action, "sent");
  assert.equal((await estadoCampana(c.campaignId)).pause_reason, null);
  vencerFrenos();
});

test("caso real: freno 08:07 con campañas pausadas; el Cerebro no lanza a las 09:00 de ese día ni del siguiente, y vuelve cuando el dueño reanuda una", async (t) => {
  const { lineId } = await lineaYPlantilla();
  t.after(permisoDelCerebro());
  const uno = await crearCampana("pausada por spam uno", 1);
  await crearCampana("pausada por spam dos", 1);
  const enArgentina = (dia: number, hora: number, min = 0) => new Date(Date.UTC(2026, 9, dia, hora + 3, min));
  await frenarLineaPorSpam(lineId, db() as any, enArgentina(6, 8, 7));
  sql(`update campaigns set reanudada_at = null where line_id = '${lineId}'`);
  sql(`update campaigns set started_at = '2026-10-01T12:00:00Z' where id = '${uno.campaignId}'`);
  // Una campaña nueva después del freno no cuenta como reanudar, se llame como se llame (la del Cerebro de las 09:00, renombrada).
  const nueva = await crearCampana("nueva después del freno", 1);
  sql(`update campaigns set started_at = '2026-10-06T12:00:12Z', reanudada_at = '2026-10-06T12:00:12Z' where id = '${nueva.campaignId}'`);
  const creadas = () => Number(sql(`select count(*) from campaigns where line_id = '${lineId}'`));
  const total = creadas();
  const lanzar = (dia: number) =>
    ejecutarOrdenDeCampana({ clave: "k", tipo: "recontactar", rubro: "agencia_0km", lineaId: lineId, cantidad: 5, aprobadaAt: enArgentina(dia, 9).toISOString() } as any, enArgentina(dia, 9));

  for (const dia of [6, 7]) {
    const r = await lanzar(dia);
    assert.equal(r.estado, "rechazada", `día ${dia}`);
    assert.match(r.texto, /131048.*hasta que reanudes alguna de las campañas que quedaron pausadas/, `día ${dia}`);
  }
  assert.equal(creadas(), total);

  sql(`update campaigns set status = 'en_curso', pause_reason = null, reanudada_at = '2026-10-06T20:00:00Z' where id = '${uno.campaignId}'`);
  assert.match((await lanzar(6)).texto, /hasta pasadas 24 horas/, "antes de las 24 horas no, aunque él ya haya reanudado");
  assert.doesNotMatch((await lanzar(7)).texto, /131048/);
});

test("un freno que no pausó nada vence a las 24 horas aunque queden pausadas de otro ya resuelto; si nadie reanudó, sigue esperando", async () => {
  const { lineId } = await lineaYPlantilla();
  const hace = (horas: number) => new Date(Date.now() - horas * 3_600_000);
  const motivoEn = (horas: number) => motivoFrenoAutomatico(lineId, db() as any, hace(-horas));
  sql(`update campaigns set status = 'finalizada', pause_reason = null, reanudada_at = null where line_id = '${lineId}'; delete from system_settings where key = 'freno_spam:${lineId}'`);
  const una = await crearCampana("freno viejo uno", 1);
  await crearCampana("freno viejo dos", 1);
  sql(`update campaigns set started_at = '${hace(100).toISOString()}' where id = '${una.campaignId}'`);
  assert.equal((await frenarLineaPorSpam(lineId, db() as any, hace(48))).length, 2);

  // Nadie reanudó y entra otro rechazo sin nada en curso: siguen esperando las del primero.
  assert.equal((await frenarLineaPorSpam(lineId, db() as any, hace(20))).length, 0);
  assert.match((await motivoEn(30))!, /hasta que reanudes alguna/);

  // El dueño reanuda una, termina, y después llega otro rechazo: la otra pausada vieja no traba la línea para siempre.
  sql(`update campaigns set status = 'finalizada', pause_reason = null, reanudada_at = '${hace(10).toISOString()}' where id = '${una.campaignId}'`);
  assert.equal((await frenarLineaPorSpam(lineId, db() as any, hace(1))).length, 0);
  assert.match((await motivoFrenoAutomatico(lineId))!, /hasta pasadas 24 horas/);
  assert.equal(await motivoEn(30), null);
  vencerFrenos();
});

test("si la marca del freno no se guarda la primera vez, se insiste: de ella depende que lo automático no salga", async () => {
  const { lineId } = await lineaYPlantilla();
  sql(`delete from system_settings where key = 'freno_spam:${lineId}'`);
  let fallas = 1;
  const conFalla = new Proxy(db() as any, {
    get: (o, k) =>
      k !== "from"
        ? o[k]
        : (tabla: string) => {
            const q = o.from(tabla);
            if (tabla === "system_settings" && fallas) {
              const guardar = q.upsert.bind(q);
              q.upsert = (...a: any[]) => (fallas-- > 0 ? Promise.resolve({ data: null, error: { message: "falla de prueba", code: "57014" } }) : guardar(...a));
            }
            return q;
          },
  });
  await frenarLineaPorSpam(lineId, conFalla);
  assert.match((await motivoFrenoAutomatico(lineId))!, /131048/);
  vencerFrenos();
});

test("si Meta frena la línea mientras el Cerebro está armando su campaña, esa también queda en pausa", async (t) => {
  await soloEstaLinea();
  const { lineId } = await lineaYPlantilla();
  sql(`delete from system_settings where key = 'freno_spam:${lineId}'; update campaigns set status = 'finalizada', pause_reason = null where line_id = '${lineId}'`);
  const devolverPermiso = permisoDelCerebro();
  const enCurso = (await crearCampana("la que estaba enviando", 1)).campaignId;
  const persona = await crearContacto({ area: "agencia_0km", rubroId: AGENCIA, nombre: "Caro" });
  await ensureOpportunity({ contactId: persona.id });
  // Al confirmar la plantilla en Meta (ya creó el borrador y todavía no la lanzó) llega el rechazo por spam.
  const simulada = globalThis.fetch;
  let frenada = false;
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(input instanceof URL ? input.href : (input?.url ?? input));
    if (!url.includes("/message_templates")) return simulada(input, init);
    if (!frenada) {
      frenada = true;
      await frenarLineaPorSpam(lineId, db() as any, EN_HORARIO);
    }
    const plantilla = { id: "meta-prueba-primer-contacto", name: "prueba_primer_contacto", language: "es_AR", status: "APPROVED", category: "MARKETING", components: [{ type: "BODY", text: "Hola {{1}}, soy {{2}} de {{3}}.", example: { body_text: [["Juan", "Ana", "Marca"]] } }] };
    return new Response(JSON.stringify({ data: [plantilla] }), { status: 200, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  t.after(() => {
    globalThis.fetch = simulada;
    devolverPermiso();
    vencerFrenos();
  });

  const r = await ejecutarOrdenDeCampana({ clave: "k", tipo: "lanzar_campana", rubro: "agencia_0km", lineaId: lineId, cantidad: 1, aprobadaAt: EN_HORARIO.toISOString() } as any, EN_HORARIO);

  assert.ok(frenada, r.texto);
  assert.equal((await estadoCampana(enCurso)).status, "pausada");
  const nueva = await ok(db().from("campaigns").select("status, pause_reason, reanudada_at").eq("id", (r as any).campanaId).single());
  assert.equal(nueva.status, "pausada", r.texto);
  assert.match(nueva.pause_reason, /131048/);
  assert.ok(nueva.reanudada_at, "la hora de salida se guarda al lanzar");
  assert.match(r.texto, /Quedó en pausa/);
});
