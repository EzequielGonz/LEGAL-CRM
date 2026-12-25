// Arreglos del 25/12, tanda 4. Base de pruebas y red simulada: nada sale afuera. Datos inventados.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { RedSimulada, SIN_PAUSA, crearContacto, crearConversacion, esperarApi, fijarPausa, prepararSesionDePrueba, sql } from "./soporte/entorno";
import { handleInboundMessage } from "@/lib/inbound";
import { ensureOpportunity } from "@/lib/opportunities";
import { registrarDetencion } from "@/lib/captacion";
import { deshacerMovimiento } from "@/lib/limpieza/servidor";
import { parseWhatsAppMessage } from "@/lib/webhooks/whatsapp-parse";
import { FILTRO_NO_SACADAS, MOTIVO_SACADA } from "@/lib/redes/pausa";
import { createAdminClient } from "@/lib/supabase/admin";

const JURIDICO = "11111111-1111-1111-1111-111111111111";
let red: RedSimulada;
let MARKETING = "";

before(async () => {
  red = new RedSimulada();
  await esperarApi();
  await prepararSesionDePrueba();
  await fijarPausa(SIN_PAUSA);
  MARKETING = sql(`select id from public.rubros where slug = 'marketing'`);
  process.env.WHATSAPP_MARKETING_PHONE_NUMBER_ID = "100000000000044";
  process.env.WHATSAPP_MARKETING_ACCESS_TOKEN = "valor-de-prueba";
});
after(() => red.restaurar());

/** Alguien de Marketing con un presupuesto listo esperando que escriba. */
async function conPresupuesto(programadoEnDias: number | null = null) {
  const c = await crearContacto({ area: "marketing", rubroId: MARKETING });
  const conv = await crearConversacion(c.id, { area: "marketing", aiEnabled: true });
  await ensureOpportunity({ contactId: c.id, conversationId: conv });
  const id = sql(
    `insert into public.marketing_budgets (contact_id, conversation_id, detalle_pedido, estado, archivo_nombre, envio_programado_at) values ('${c.id}', '${conv}', 'prueba', 'listo', 'presupuesto.pdf', ${programadoEnDias === null ? "null" : `now() + interval '${programadoEnDias} days'`}) returning id`
  ).split("\n")[0];
  sql(`update public.marketing_budgets set archivo_path = id || '/1.pdf' where id = '${id}'`);
  red.storage.set(`presupuestos/${id}/1.pdf`, { bytes: new Uint8Array([1]), contentType: "application/pdf", upsert: null } as any);
  const escribir = (body: string) => handleInboundMessage({ area: "marketing", channelType: "whatsapp", externalUserId: c.phone, phone: c.phone, body, externalMessageId: `wamid.prueba.${randomUUID()}` });
  const estado = () => sql(`select estado || '|' || coalesce(programado_error, '') from public.marketing_budgets where id = '${id}'`);
  return { ...c, conv, id, escribir, estado, documentos: () => red.enviosA(c.phone).filter((e) => e.type === "document").length };
}

for (const texto of ["dejen de molestar", "No me escriban más", "ya no me interesa, gracias", "no", "borren mis datos"]) {
  test(`presupuesto listo y contesta «${texto}»: no se le manda`, async () => {
    const p = await conPresupuesto(2);
    await p.escribir(texto);
    assert.equal(p.documentos(), 0);
    assert.match(p.estado(), /^listo\|/);
  });
}

test("quien contestó que no queda retenido con el motivo, y no sale aunque después escriba otra cosa", async () => {
  const p = await conPresupuesto();
  await p.escribir("ya no me interesa, gracias");
  assert.match(p.estado(), /contestó que no \(«No le interesa»\)/);
  await p.escribir("saludos");
  assert.equal(p.documentos(), 0);
});

test("quien contesta que sí lo recibe en el momento, una sola vez", async () => {
  const p = await conPresupuesto(2);
  await p.escribir("dale, mandámelo");
  assert.equal(p.documentos(), 1, p.estado());
  await p.escribir("gracias");
  assert.equal(p.documentos(), 1);
  assert.match(p.estado(), /^enviado\|/);
});

test("el texto que acompaña a una foto se lee: un pedido de baja queda registrado", async () => {
  const c = await crearContacto({ area: "civil", rubroId: JURIDICO });
  const conv = await crearConversacion(c.id, { area: "civil", aiEnabled: true });
  const m = parseWhatsAppMessage({ type: "image", image: { id: "medio-de-prueba", mime_type: "image/jpeg", caption: "No me escriban más, borren mis datos" } });
  const r = await handleInboundMessage({ area: "civil", channelType: "whatsapp", externalUserId: c.phone, phone: c.phone, body: m.body, externalMessageId: `wamid.prueba.${randomUUID()}`, messageType: m.messageType, metadata: m.metadata, aiReadable: m.aiReadable });
  assert.deepEqual(r.respuesta, { responder: false, motivo: "detenido" });
  assert.equal(sql(`select motive from public.contact_detentions where contact_id = '${c.id}' and status = 'vigente'`), "no_contacto");
  assert.equal(sql(`select message_type from public.messages where conversation_id = '${conv}' and direction = 'entrante'`), "image");
});

// ------------------------------------------------------------------ deshacer la limpieza

async function movido(opciones: { yaDetenido?: boolean } = {}) {
  const c = await crearContacto({ area: "civil", rubroId: JURIDICO });
  const conv = await crearConversacion(c.id, { area: "civil", aiEnabled: true });
  const opp = (await ensureOpportunity({ contactId: c.id, conversationId: conv })).id;
  if (opciones.yaDetenido) await registrarDetencion({ contactId: c.id, motivo: "no_contacto", actor: "ia", nota: "Pidió la baja" });
  const antes = { opportunities: { capture_state: "en_conversacion", capture_reason: null } };
  const despues = { opportunities: { capture_state: "perdido", capture_reason: "Pidió que no le escriban (relectura del chat)" } };
  const mov = sql(`insert into public.limpieza_movimientos (lote, rubro_id, opportunity_id, regla, motivo, antes, despues, created_at) values ('prueba-${randomUUID()}', '${JURIDICO}', '${opp}', 'relectura_baja', 'prueba', '${JSON.stringify(antes)}', '${JSON.stringify(despues)}', now() - interval '1 minute') returning id`).split("\n")[0];
  sql(`update public.opportunities set capture_state = 'perdido' where id = '${opp}'`);
  const det = await registrarDetencion({ contactId: c.id, motivo: "no_contacto", actor: "sistema", nota: "Limpieza del 13/11: prueba" });
  sql(`update public.limpieza_movimientos set despues = despues || jsonb_build_object('detencion_id', '${det}') where id = '${mov}'`);
  const escribio = (body: string) => sql(`insert into public.messages (conversation_id, sender_type, direction, body) values ('${conv}', 'prospecto', 'entrante', '${body}')`);
  return { opp, mov, escribio, captura: () => sql(`select capture_state from public.opportunities where id = '${opp}'`), detencion: () => sql(`select status from public.contact_detentions where id = '${det}'`), abierto: () => sql(`select deshecho_at is null from public.limpieza_movimientos where id = '${mov}'`) };
}

test("deshacer: si nada cambió, vuelve a como estaba y se levanta la detención que puso la limpieza; una sola vez", async () => {
  const m = await movido();
  assert.deepEqual(await deshacerMovimiento(m.mov), { ok: true });
  assert.deepEqual([m.captura(), m.detencion()], ["en_conversacion", "levantada"]);
  assert.equal((await deshacerMovimiento(m.mov)).ok, false);
});

test("deshacer: a quien volvió y se captó no se lo saca de Captados", async () => {
  const m = await movido();
  sql(`update public.opportunities set capture_state = 'captado', captured_at = now() where id = '${m.opp}'`);
  const r = await deshacerMovimiento(m.mov);
  assert.match(r.error ?? "", /cambió después de la limpieza/);
  assert.deepEqual([m.captura(), m.detencion(), m.abierto()], ["captado", "vigente", "t"]);
});

test("deshacer: la baja que pidió la persona no se levanta, ni la de antes ni la de después", async () => {
  const antes = await movido({ yaDetenido: true });
  assert.equal((await deshacerMovimiento(antes.mov)).ok, true);
  assert.equal(antes.detencion(), "vigente");
  const despues = await movido();
  despues.escribio("no me escriban más");
  assert.match((await deshacerMovimiento(despues.mov)).error ?? "", /volvió a pedir/);
  assert.deepEqual([despues.detencion(), despues.captura()], ["vigente", "perdido"]);
});

test("deshacer: si falla una escritura, el movimiento queda libre para reintentar", async (t) => {
  t.mock.method(console, "error", () => {});
  const m = await movido();
  sql(`revoke update on public.contact_detentions from service_role`);
  try {
    assert.match((await deshacerMovimiento(m.mov)).error ?? "", /Volvé a intentar/);
  } finally {
    sql(`grant update on public.contact_detentions to service_role`);
  }
  assert.equal(m.abierto(), "t");
  assert.deepEqual(await deshacerMovimiento(m.mov), { ok: true });
  assert.equal(m.detencion(), "levantada");
});

test("las publicaciones que una persona sacó de Metricool no entran en las que se programan solas", async () => {
  const nueva = (motivo: string | null) =>
    sql(`insert into public.content_pieces (rubro_id, canal, formato, texto, estado, motivo, dedupe_key) values ('${MARKETING}', 'instagram', 'post', 'prueba', 'lista', ${motivo ? `'${motivo}'` : "null"}, '${randomUUID()}') returning id`).split("\n")[0];
  const [sacada, sinMotivo, otra] = [nueva(MOTIVO_SACADA), nueva(null), nueva("Falta conectar Metricool.")];
  const { data, error } = await createAdminClient().from("content_pieces").select("id").in("id", [sacada, sinMotivo, otra]).or(FILTRO_NO_SACADAS);
  assert.equal(error, null);
  assert.deepEqual((data ?? []).map((x) => x.id).sort(), [sinMotivo, otra].sort());
});
