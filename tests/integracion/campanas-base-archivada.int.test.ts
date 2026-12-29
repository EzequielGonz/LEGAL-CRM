// 25/12: una base archivada puede estar a medio armar. Ninguna puerta de entrada la acepta, aunque le llegue su
// identificador, y el rechazo no deja nada a medias. Datos inventados; ninguna prueba envía nada.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { RedSimulada, SIN_PAUSA, canalId, crearContacto, db, esperarApi, fijarPausa, pedido, prepararSesionDePrueba } from "./soporte/entorno";
import { AGENCIA, crearCampana } from "./soporte/campanas";
import { baseContacts, SeleccionInvalida } from "@/lib/campaign-recipients";
import { ejecutarBase } from "@/lib/marketing/ejecutar-base";
import { POST as crear } from "@/app/api/campaigns/route";
import { POST as planear } from "@/app/api/campaigns/plan/route";
import { POST as agregarBase } from "@/app/api/campaigns/[id]/agregar-base/route";

let red: RedSimulada;
before(async () => {
  red = new RedSimulada();
  await esperarApi();
  await prepararSesionDePrueba();
  await fijarPausa(SIN_PAUSA);
});
after(() => red.restaurar());

async function baseCon(area: string, archivada: boolean): Promise<string> {
  const s = db();
  const { data, error } = await s
    .from("imported_bases")
    .insert({ area, name: `PRUEBA archivada ${randomUUID().slice(0, 8)}`, source_label: "prueba", total_rows: 1, archived_at: archivada ? new Date().toISOString() : null })
    .select("id")
    .single();
  assert.equal(error, null);
  const c = await crearContacto(area === "agencia_0km" ? { area, rubroId: AGENCIA } : { area });
  const fila = await s.from("imported_base_rows").insert({ base_id: data!.id, contact_id: c.id, row_number: 1, raw_data: {}, status: "creado" });
  assert.equal(fila.error, null);
  return data!.id as string;
}

const cuerpo = (x: unknown) => ({ method: "POST", body: JSON.stringify(x) });
const campanas = async () => (await db().from("campaigns").select("id", { count: "exact", head: true })).count;
const destinatarios = async (id: string) => (await db().from("campaign_contacts").select("id", { count: "exact", head: true }).eq("campaign_id", id)).count;

async function rechaza(res: Response) {
  assert.equal(res.status, 400);
  assert.match((await res.json()).error, /base está archivada/);
}

test("crear una campaña con una base archivada: 400 y no se crea", async () => {
  const antes = await campanas();
  const pedir = async (archivada: boolean) =>
    crear(pedido("http://local/api/campaigns", cuerpo({ name: "PRUEBA base archivada", channel_id: await canalId("agencia_0km"), base_id: await baseCon("agencia_0km", archivada) })));
  await rechaza(await pedir(true));
  assert.equal(await campanas(), antes);
  assert.ok((await pedir(false)).ok, "la misma base, activa, sí sirve");
});

test("ver a quién le llegaría con una base archivada: 400", async () => {
  const pedir = async (archivada: boolean) => planear(pedido("http://local/api/campaigns/plan", cuerpo({ base_id: await baseCon("agencia_0km", archivada) })));
  await rechaza(await pedir(true));
  assert.equal((await pedir(false)).status, 200);
});

test("sumar una base archivada a una campaña: 400 y no entra nadie", async () => {
  const { campaignId } = await crearCampana("sumar base archivada", 1);
  await db().from("campaigns").update({ status: "pausada" }).eq("id", campaignId);
  const pedir = async (archivada: boolean) =>
    agregarBase(pedido(`http://local/api/campaigns/${campaignId}/agregar-base`, cuerpo({ base_id: await baseCon("agencia_0km", archivada) })), { params: Promise.resolve({ id: campaignId }) });
  await rechaza(await pedir(true));
  assert.equal(await destinatarios(campaignId), 1);
  assert.equal((await pedir(false)).status, 200);
  assert.equal(await destinatarios(campaignId), 2);
});

test("«Ejecutar base» de Marketing con una base archivada: se rechaza y no deja un borrador vacío", async () => {
  const baseId = await baseCon("marketing", true);
  const antes = await campanas();
  await assert.rejects(ejecutarBase({ baseId, nombre: "PRUEBA archivada" }), SeleccionInvalida);
  assert.equal(await campanas(), antes);
  assert.equal(red.envios.length, 0);
});

test("si no se puede leer la base, no se toma como activa", async (t) => {
  const real = globalThis.fetch;
  t.mock.method(globalThis, "fetch", (url: any, init: any) =>
    String(url?.url ?? url).includes("/imported_bases") ? Promise.resolve(Response.json({ code: "57014", message: "caída" }, { status: 500 })) : real(url, init)
  );
  await assert.rejects(baseContacts(randomUUID()), (e: Error) => !(e instanceof SeleccionInvalida));
});
