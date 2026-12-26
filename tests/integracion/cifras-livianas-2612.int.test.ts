// 26/12: las cifras de la lista de campañas cuestan mucho menos y dicen exactamente lo mismo. Datos inventados.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { RedSimulada, SIN_PAUSA, db, esperarApi, fijarPausa, sql } from "./soporte/entorno";
import { crearCampana } from "./soporte/campanas";
import { getCampaignFunnelCounts } from "@/lib/campaigns";
import { agendadosPorCampana } from "@/lib/campanas/agendados";

let red: RedSimulada;
before(async () => {
  red = new RedSimulada();
  await esperarApi();
  await fijarPausa(SIN_PAUSA);
});
after(() => red.restaurar());

test("los agendados de toda la lista, en una consulta, dan lo mismo que el embudo de cada campaña", async () => {
  const [una, otra, vacia] = [await crearCampana("agendados A", 4), await crearCampana("agendados B", 3), await crearCampana("agendados C", 1)];
  const estado = (d: { contactId: string }, s: string) => sql(`update public.contacts set status = '${s}' where id = '${d.contactId}'`);
  estado(una.destinatarios[0], "agendado");
  estado(una.destinatarios[1], "cerrado_ganado");
  estado(una.destinatarios[2], "cerrado_perdido");
  estado(otra.destinatarios[0], "agendado");
  // La misma persona en las dos: cuenta en cada una.
  sql(`insert into public.campaign_contacts (campaign_id, contact_id, status) values ('${otra.campaignId}', '${una.destinatarios[0].contactId}', 'enviado')`);

  const ids = [una.campaignId, otra.campaignId, vacia.campaignId];
  const juntos = await agendadosPorCampana(db() as any, ids);
  assert.deepEqual(ids.map((id) => juntos.get(id)), [2, 2, 0]);
  for (const id of ids) assert.equal(juntos.get(id), (await getCampaignFunnelCounts(db(), id)).agendados);
  assert.equal((await agendadosPorCampana(db() as any, [])).size, 0);
});

test("si la base falla, no se convierte en cero", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = (async () => new Response(JSON.stringify({ message: "canceling statement", code: "57014" }), { status: 500, headers: { "content-type": "application/json" } })) as typeof fetch;
  try {
    await assert.rejects(agendadosPorCampana(db() as any, ["00000000-0000-0000-0000-000000000001"]));
  } finally {
    globalThis.fetch = original;
  }
});

test("las cifras livianas (0724) dan lo mismo que las de antes en todas las campañas y todos los negocios", () => {
  // La vuelta atrás trae las funciones de antes: se crean aparte y se comparan lado a lado.
  const antes = readFileSync("docs/ejecucion-plan-2512/migraciones/vuelta-atras/0724_cifras_livianas.sql", "utf8")
    .replace(/public\.(campaign|profile)_metrics/g, "cifras_antes.$1_metrics")
    .replace(/^\s*drop index[^;]*;/gim, "");
  sql(`create schema if not exists cifras_antes; ${antes}`);
  // Detenciones por persona, solo por teléfono y de una menor: es donde cambió el cálculo.
  sql(`insert into public.contact_detentions (rubro_id, contact_id, phone_normalized, motive, source, status, minor_reported)
       select c.rubro_id, case when o.n % 2 = 0 then c.id end, public.normalize_phone_ar(c.phone), case when o.n % 3 = 0 then 'motivo_no_confirmado' else 'no_contacto' end, 'importacion', 'vigente', o.n % 5 = 0
         from (select contact_id, row_number() over (order by contact_id) n from (select distinct contact_id from public.campaign_contacts) x limit 40) o join public.contacts c on c.id = o.contact_id
        where c.phone is not null on conflict do nothing`);
  const [campanas, distintas] = sql(`with x as (select cifras_antes.campaign_metrics(id) - 'calculado_en' a, public.campaign_metrics(id) - 'calculado_en' b from public.campaigns) select count(*) || '/' || count(*) filter (where a is distinct from b) from x`).split("/");
  assert.ok(Number(campanas) >= 3);
  assert.equal(distintas, "0");
  assert.equal(sql(`select count(*) from public.rubros where cifras_antes.profile_metrics(id) - 'calculado_en' is distinct from public.profile_metrics(id) - 'calculado_en'`), "0");
});
