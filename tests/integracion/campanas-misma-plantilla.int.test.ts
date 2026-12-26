// 26/12: quien está en dos campañas con la misma plantilla la recibe una sola vez. Datos inventados y Meta simulado.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";

import { RedSimulada, SIN_PAUSA, db, esperarApi, fijarPausa, sql } from "./soporte/entorno";
import { EN_HORARIO, crearCampana, estadoDestinatarios } from "./soporte/campanas";
import { tickCampaign } from "@/lib/campaigns";
import { DIAS_MISMA_PLANTILLA } from "@/lib/campanas/misma-plantilla";

let red: RedSimulada;
before(async () => {
  red = new RedSimulada();
  await esperarApi();
  await fijarPausa(SIN_PAUSA);
});
after(() => red.restaurar());

const tick = (id: string) => tickCampaign(id, { now: EN_HORARIO });
/** Dos campañas con la misma persona adentro. En la segunda va primero. */
async function dosCampanas(nombre: string) {
  const una = await crearCampana(`${nombre} A`, 1);
  const otra = await crearCampana(`${nombre} B`, 1);
  const persona = una.destinatarios[0];
  const { data, error } = await db().from("campaign_contacts").insert({ campaign_id: otra.campaignId, contact_id: persona.contactId, status: "pendiente", priority: 0 }).select("id").single();
  assert.equal(error, null);
  // La reserva del teléfono (0720, si está) hace esperar unos minutos a la segunda: acá se mira qué pasa cuando le vuelve a tocar.
  const pasaElRato = () =>
    sql(`update public.campaign_contacts set sent_at = now() - interval '2 hours', send_started_at = now() - interval '2 hours', claimed_at = now() - interval '2 hours' where id = '${persona.ccId}';
         do $$ begin if to_regclass('public.envio_reservas') is not null then update public.envio_reservas set reservado_at = now() - interval '2 hours' where referencia = '${persona.ccId}'; end if; end $$`);
  return { una: una.campaignId, otra: otra.campaignId, persona, enOtra: data!.id as string, pasaElRato };
}
const fila = async (campaignId: string, id: string) => (await estadoDestinatarios(campaignId)).get(id) as any;

test("si ya le llegó por una campaña, la otra no se la manda y dice por cuál le llegó", async () => {
  const c = await dosCampanas("misma plantilla");
  assert.equal((await tick(c.una)).action, "sent");
  c.pasaElRato();
  const r = await tick(c.otra);
  assert.equal(r.action, "failed_send", JSON.stringify(r));
  const f = await fila(c.otra, c.enOtra);
  assert.equal(f.status, "fallo");
  assert.match(f.error, /^No se envió: el .* ya recibió este mismo mensaje por la campaña «PRUEBA misma plantilla A»\.$/);
  assert.equal(red.enviosA(c.persona.phone).length, 1, "un solo mensaje");
  assert.equal((await tick(c.otra)).action, "sent", "la campaña sigue con la próxima persona");
});

test("si por la otra campaña no le llegó, o fue hace mucho, o era otra plantilla, le escribe", async () => {
  const rechazada = await dosCampanas("rechazada");
  assert.equal((await tick(rechazada.una)).action, "sent");
  rechazada.pasaElRato();
  sql(`update public.campaign_contacts set status = 'fallo', error = '131049' where id = '${rechazada.persona.ccId}'`);
  assert.equal((await tick(rechazada.otra)).action, "sent");
  assert.equal(red.enviosA(rechazada.persona.phone).length, 2);

  const vieja = await dosCampanas("vieja");
  assert.equal((await tick(vieja.una)).action, "sent");
  vieja.pasaElRato();
  sql(`update public.campaign_contacts set sent_at = now() - interval '${DIAS_MISMA_PLANTILLA} days 1 hour' where id = '${vieja.persona.ccId}'`);
  assert.equal((await tick(vieja.otra)).action, "sent");

  const distinta = await dosCampanas("otra plantilla");
  assert.equal((await tick(distinta.una)).action, "sent");
  distinta.pasaElRato();
  sql(`update public.campaigns set template_id = null where id = '${distinta.una}'`);
  assert.equal((await tick(distinta.otra)).action, "sent");
});

test("si no se puede leer, no envía ni cierra a la persona", async () => {
  const c = await dosCampanas("sin lectura");
  assert.equal((await tick(c.una)).action, "sent");
  c.pasaElRato();
  const original = globalThis.fetch;
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = decodeURIComponent(String(input?.url ?? input));
    if (url.includes("/campaign_contacts") && url.includes("campaigns!inner(name,template_id)")) return new Response(JSON.stringify({ message: "corte de prueba", code: "XX000" }), { status: 500, headers: { "content-type": "application/json" } });
    return original(input, init);
  }) as typeof fetch;
  try {
    const r = await tick(c.otra);
    assert.equal(r.action, "waiting_interval", JSON.stringify(r));
  } finally {
    globalThis.fetch = original;
  }
  assert.equal((await fila(c.otra, c.enOtra)).status, "pendiente");
  assert.equal(red.enviosA(c.persona.phone).length, 1);
});
