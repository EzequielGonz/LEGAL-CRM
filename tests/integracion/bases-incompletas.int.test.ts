// 25/12 (B1 y B2): una base importada a medias, o que todavía se está importando, se rechaza igual que una archivada en
// todas las puertas que arman destinatarios; y si la base de datos no responde, se dice eso y no «no encontrada».
// Datos inventados; ninguna prueba envía nada.
import test, { after, before, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { RedSimulada, SIN_PAUSA, canalId, crearContacto, db, esperarApi, fijarPausa, pedido, prepararSesionDePrueba } from "./soporte/entorno";
import { AGENCIA, crearCampana, lineaYPlantilla } from "./soporte/campanas";
import { baseContacts, SeleccionInvalida } from "@/lib/campaign-recipients";
import { basesUtilizables, COLUMNAS_PARA_CAMPANA } from "@/lib/bases/utilizable";
import { rowsFingerprint } from "@/lib/bases/import";
import { ejecutarBase } from "@/lib/marketing/ejecutar-base";
import { validarPedidoCampana } from "@/lib/asistente/campanas";
import { ejecutarOperacion } from "@/lib/asistente/operaciones";
import { POST as crear } from "@/app/api/campaigns/route";
import { POST as planear } from "@/app/api/campaigns/plan/route";
import { POST as agregarBase } from "@/app/api/campaigns/[id]/agregar-base/route";
import { POST as importar } from "@/app/api/campaigns/import/route";

let red: RedSimulada;
before(async () => {
  red = new RedSimulada();
  await esperarApi();
  await prepararSesionDePrueba();
  await fijarPausa(SIN_PAUSA);
});
after(() => red.restaurar());

/** `lista`: bien terminada. `cortada`: marcada a medias. `importando`: sin marca y con filas que faltan. */
type Estado = "lista" | "cortada" | "importando";
const MOTIVO: Record<Exclude<Estado, "lista">, RegExp> = { cortada: /quedó a medias/, importando: /todavía no terminó de importarse/ };
const MALAS = ["cortada", "importando"] as const;

async function baseCon(estado: Estado, x: { area?: string; extra?: Record<string, unknown> } = {}) {
  const area = x.area ?? "agencia_0km";
  const s = db();
  const nombre = `PRUEBA ${estado} ${randomUUID().slice(0, 8)}`;
  const { data, error } = await s
    .from("imported_bases")
    .insert({
      area,
      name: nombre,
      source_label: "prueba",
      total_rows: estado === "lista" ? 1 : 3,
      created_rows: estado === "lista" ? 1 : 0,
      ...(estado === "cortada" ? { import_summary: { incompleta: true, error: "corte", filas_guardadas: 1, total: 3 } } : {}),
      ...x.extra,
    } as any)
    .select("id")
    .single();
  assert.equal(error, null, error?.message);
  const c = await crearContacto(area === "agencia_0km" ? { area, rubroId: AGENCIA } : { area });
  const fila = await s.from("imported_base_rows").insert({ base_id: data!.id, contact_id: c.id, row_number: 1, raw_data: {}, status: "creado" });
  assert.equal(fila.error, null);
  return { id: data!.id as string, contactId: c.id as string, nombre };
}

const cuerpo = (x: unknown) => ({ method: "POST", body: JSON.stringify(x) });
const campanas = async () => (await db().from("campaigns").select("id", { count: "exact", head: true })).count;
const destinatarios = async (id: string) => (await db().from("campaign_contacts").select("id", { count: "exact", head: true }).eq("campaign_id", id)).count;
const crearCon = async (x: Record<string, unknown>) =>
  crear(pedido("http://local/api/campaigns", cuerpo({ name: "PRUEBA base a medias", channel_id: await canalId("agencia_0km"), ...x })));
const planearCon = async (x: Record<string, unknown>) =>
  planear(pedido("http://local/api/campaigns/plan", cuerpo({ channel_id: await canalId("agencia_0km"), ...x })));
const sumarA = (campaignId: string, baseId: string) =>
  agregarBase(pedido(`http://local/api/campaigns/${campaignId}/agregar-base`, cuerpo({ base_id: baseId })), { params: Promise.resolve({ id: campaignId }) });
async function rechaza(res: Response, motivo: RegExp, status = 400) {
  const dicho = (await res.json()).error;
  assert.equal(res.status, status, dicho);
  assert.match(dicho, motivo);
}

test("crear una campaña o ver a quién llegaría: ni con la base entera ni con contactos elegidos de ella", async () => {
  for (const estado of MALAS) {
    const b = await baseCon(estado);
    await assert.rejects(baseContacts(b.id), (e: Error) => e instanceof SeleccionInvalida && MOTIVO[estado].test(e.message), estado);
    const antes = await campanas();
    for (const pedir of [{ base_id: b.id }, { contact_ids: [b.contactId], origen_base_id: b.id }]) {
      await rechaza(await crearCon(pedir), MOTIVO[estado]);
      await rechaza(await planearCon(pedir), MOTIVO[estado]);
    }
    assert.equal(await campanas(), antes, "no queda ningún borrador");
  }
  const archivada = await baseCon("lista", { extra: { archived_at: new Date().toISOString() } });
  await rechaza(await crearCon({ contact_ids: [archivada.contactId], origen_base_id: archivada.id }), /está archivada/);

  const lista = await baseCon("lista");
  // Una selección sin decir de qué base salió no se puede controlar: no entra.
  await rechaza(await crearCon({ contact_ids: [lista.contactId] }), /de qué base/);
  await rechaza(await planearCon({ contact_ids: [lista.contactId] }), /de qué base/);
  assert.equal((await planearCon({ contact_ids: [lista.contactId], origen_base_id: lista.id })).status, 200);
  assert.ok((await crearCon({ contact_ids: [lista.contactId], origen_base_id: lista.id })).ok);
  assert.ok((await crearCon({ base_id: lista.id })).ok, "una base bien terminada sigue sirviendo");
});

test("una base con todas sus filas guardadas sirve aunque no tenga las cuentas anotadas", async () => {
  const b = await baseCon("importando", { extra: { total_rows: 1 } });
  assert.deepEqual((await baseContacts(b.id)).ids, [b.contactId]);
});

test("sumar a una campaña o cargar el mismo archivo desde ella: no entra nadie", async () => {
  const { campaignId } = await crearCampana("sumar base a medias", 1);
  await db().from("campaigns").update({ status: "pausada" }).eq("id", campaignId);
  for (const estado of MALAS) await rechaza(await sumarA(campaignId, (await baseCon(estado)).id), MOTIVO[estado]);

  // El mismo archivo que otro pedido todavía está importando: avisa y no usa esa base a medias.
  const rows = [{ nombre: `Fila ${randomUUID()}`, telefono: "1150000001" }, { nombre: "Otra fila", telefono: "1150000002" }];
  await baseCon("importando", { extra: { file_fingerprint: rowsFingerprint(rows) } });
  await rechaza(
    await importar(pedido("http://local/api/campaigns/import", cuerpo({ campaign_id: campaignId, rows }))),
    /se está cargando ahora en la base «PRUEBA importando/,
    409
  );
  assert.equal(await destinatarios(campaignId), 1);
});

test("«Ejecutar base» de Marketing y el asistente rechazan con el motivo; los selectores no la ofrecen", async () => {
  const { lineId, templateId } = await lineaYPlantilla();
  const channel = await canalId("agencia_0km");
  const antes = await campanas();
  const pedirle = (base_id: string) =>
    validarPedidoCampana({ nombre: "PRUEBA", area: "agencia_0km", channel_id: channel, base_id, line_id: lineId, template_id: templateId, run_days: null, daily_send_limit: null });
  const malas: { id: string; nombre: string }[] = [];
  for (const estado of MALAS) {
    const marketing = await baseCon(estado, { area: "marketing" });
    await assert.rejects(ejecutarBase({ baseId: marketing.id, nombre: "PRUEBA a medias" }), MOTIVO[estado]);
    const b = await baseCon(estado);
    malas.push(b);
    await assert.rejects(pedirle(b.id), MOTIVO[estado]);
  }
  assert.equal(await campanas(), antes);
  const lista = await baseCon("lista");

  const { data } = await db().from("imported_bases").select(COLUMNAS_PARA_CAMPANA).in("id", [...malas.map((b) => b.id), lista.id]);
  assert.deepEqual((await basesUtilizables(db(), (data ?? []) as any[])).map((b: any) => b.id), [lista.id]);

  const opciones = (await ejecutarOperacion("opciones_campana", {}, { slug: "agencia_0km", rubroId: AGENCIA, guardar: async () => ({ id: "x" }), agregarPropuesta: () => {} })) as any;
  const nombres: string[] = opciones.bases.map((b: any) => b.nombre);
  assert.ok(nombres.includes(lista.nombre));
  assert.deepEqual(malas.filter((b) => nombres.includes(b.nombre)), []);
  assert.equal(red.envios.length, 0);
});

const caida = (t: TestContext) => {
  const real = globalThis.fetch;
  t.mock.method(globalThis, "fetch", (url: any, init: any) =>
    String(url?.url ?? url).includes("/imported_bases") ? Promise.resolve(Response.json({ code: "57014", message: "caída" }, { status: 500 })) : real(url, init)
  );
};

test("si la base de datos falla, se dice que no se pudo leer y que se reintente", async (t) => {
  const { campaignId } = await crearCampana("base caída", 0);
  await db().from("campaigns").update({ status: "pausada" }).eq("id", campaignId);
  const b = await baseCon("lista");
  const { lineId, templateId } = await lineaYPlantilla();
  const channel = await canalId("agencia_0km");
  const NO_SE_LEYO = /No se pudo leer la base.*Probá de nuevo/;
  caida(t);
  await rechaza(await sumarA(campaignId, b.id), NO_SE_LEYO, 503);
  await rechaza(await planearCon({ base_id: b.id }), NO_SE_LEYO, 503);
  await rechaza(await planearCon({ contact_ids: [b.contactId], origen_base_id: b.id }), NO_SE_LEYO, 503);
  await assert.rejects(
    validarPedidoCampana({ nombre: "PRUEBA", area: "agencia_0km", channel_id: channel, base_id: b.id, line_id: lineId, template_id: templateId, run_days: null, daily_send_limit: null }),
    NO_SE_LEYO
  );
  // El asistente tampoco puede contestar «no encontré esa base» ni ofrecer una lista vacía.
  const ctx = { slug: "agencia_0km", rubroId: AGENCIA, guardar: async () => ({ id: "x" }), agregarPropuesta: () => {} } as any;
  for (const op of ["proponer_campana", "opciones_campana"]) {
    assert.match(await ejecutarOperacion(op, { nombre: "PRUEBA", base: b.nombre }, ctx).then((r) => JSON.stringify(r), (e) => e.message), NO_SE_LEYO, op);
  }
});

test("una extracción de Google Maps en curso no sirve como base; cuando termina, sí", async () => {
  const s = db();
  const b = await baseCon("lista", { area: "marketing" });
  const e = await (s.from("marketing_extracciones" as any) as any).insert({ nombre_base: b.nombre, tipo_negocio: "gimnasios", zonas: ["a", "b"], cantidad_max: 100, base_id: b.id, estado: "ejecutando" }).select("id").single();
  assert.equal(e.error, null, e.error?.message);
  await assert.rejects(baseContacts(b.id), /todavía está en curso/);
  const fila = (await s.from("imported_bases").select(COLUMNAS_PARA_CAMPANA).eq("id", b.id).single()).data as any;
  assert.deepEqual(await basesUtilizables(s, [fila]), [], "tampoco se ofrece en los selectores");
  await (s.from("marketing_extracciones" as any) as any).update({ estado: "listo" }).eq("id", e.data.id);
  assert.equal((await baseContacts(b.id)).ids.length, 1);
});
