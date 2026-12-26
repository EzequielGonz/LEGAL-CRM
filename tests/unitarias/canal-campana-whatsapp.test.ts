// 26/12 · El hilo de una campaña es el de WhatsApp de su línea: nunca «el primer canal del área», otra red ni otro rubro.
import test from "node:test";
import assert from "node:assert/strict";
import { areaCanalCampana, asegurarCanalCampana, canalDeCampana, canalWhatsAppDeArea, CANAL_SIN_LEER, LINEA_DE_OTRO_PERFIL, SIN_CANAL_UNICO } from "@/lib/campanas/canal-whatsapp";
import { createAdminClient } from "@/lib/supabase/admin";
import { RUBRO_IDS } from "@/lib/rubros";
import { fetchFalso, type PedidoFalso, type ReglaFetch } from "./soporte/base-falsa";

const canal = (id: string, area: string, type = "whatsapp") => ({ id, area, type });
const de = (p: PedidoFalso, campo: string) => p.url.searchParams.get(campo)?.replace(/^eq\./, "");

/** Canales y líneas inventados; la base falsa respeta los filtros por área, tipo e id. */
const LINEAS: Record<string, { area: string; rubro_id: string }> = {
  civil: { area: "civil", rubro_id: RUBRO_IDS.juridico },
  penal: { area: "penal", rubro_id: RUBRO_IDS.juridico },
  marketing: { area: "marketing", rubro_id: RUBRO_IDS.marketing },
};
const CANALES = [canal("ig-civil", "civil", "instagram"), canal("wa-civil", "civil"), canal("wa-penal", "penal"), canal("wa-marketing", "marketing")];
const porId = (tabla: string): ReglaFetch[] => Object.entries(LINEAS).map(([id, l]) => ({ tabla, cuando: (p) => de(p, "id") === id, filas: [l] }));
const base = (): ReglaFetch[] => [
  ...porId("profile_lines"),
  ...porId("wasender_lineas"),
  ...CANALES.map((c): ReglaFetch => ({ tabla: "channels", cuando: (p) => de(p, "area") === c.area && de(p, "type") === c.type, filas: [c] })),
];
const campana = { id: "c1", area: "civil", line_id: "civil", channel_id: "ig-civil" };

test("por Meta, Penal responde en Civil; por Wasender, en el área de la línea; nunca en otro rubro", () => {
  assert.equal(areaCanalCampana("penal", "civil", "meta"), "civil");
  assert.equal(areaCanalCampana("penal", "penal", "meta"), "civil");
  assert.equal(areaCanalCampana("penal", "penal", "wasender"), "penal");
  assert.equal(areaCanalCampana("civil", "penal", "wasender"), "penal");
  assert.equal(areaCanalCampana("marketing", "marketing", "meta"), "marketing");
  assert.equal(areaCanalCampana("marketing", "civil", "meta"), null);
  assert.equal(areaCanalCampana("agencia_0km", "coberturas_medicas", "wasender"), null);
  assert.equal(areaCanalCampana("desconocido", "desconocido", "meta"), null);
});

test("sin un canal de WhatsApp comprobado no se elige otro, y el motivo se entiende", async (t) => {
  fetchFalso(t, base());
  assert.deepEqual(await canalWhatsAppDeArea(createAdminClient(), "civil"), { ok: true, id: "wa-civil", area: "civil" });
  assert.deepEqual(await canalWhatsAppDeArea(createAdminClient(), "agencia_0km"), { ok: false, motivo: SIN_CANAL_UNICO });
  assert.deepEqual(await canalWhatsAppDeArea(createAdminClient(), null), { ok: false, motivo: LINEA_DE_OTRO_PERFIL });
  fetchFalso(t, [{ tabla: "channels", filas: [canal("uno", "civil"), canal("dos", "civil")] }]);
  assert.deepEqual(await canalWhatsAppDeArea(createAdminClient(), "civil"), { ok: false, motivo: SIN_CANAL_UNICO });
  fetchFalso(t, [{ tabla: "channels", falla: {} }]);
  assert.deepEqual(await canalWhatsAppDeArea(createAdminClient(), "civil"), { ok: false, motivo: CANAL_SIN_LEER });
});

test("el canal sale de la línea: la de otro perfil, la que falta o la que no se puede leer no habilitan nada", async (t) => {
  fetchFalso(t, base());
  const s = createAdminClient();
  assert.equal((await canalDeCampana(s, { area: "penal", line_id: "civil" }) as any).id, "wa-civil");
  assert.equal((await canalDeCampana(s, { area: "civil", proveedor: "wasender", wasender_line_id: "penal" }) as any).id, "wa-penal");
  assert.deepEqual(await canalDeCampana(s, { area: "civil", line_id: "marketing" }), { ok: false, motivo: LINEA_DE_OTRO_PERFIL });
  assert.equal((await canalDeCampana(s, { area: "civil", line_id: null })).ok, false);
  assert.equal((await canalDeCampana(s, { area: "civil", proveedor: "wasender", line_id: "civil" })).ok, false);
  fetchFalso(t, [{ tabla: "profile_lines", falla: {} }]);
  assert.deepEqual(await canalDeCampana(createAdminClient(), { area: "civil", line_id: "civil" }), { ok: false, motivo: CANAL_SIN_LEER });
});

test("con la línea ya cargada no se vuelve a leer, y la de otro perfil sigue sin habilitar nada", async (t) => {
  const r = fetchFalso(t, base());
  const s = createAdminClient();
  assert.equal((await canalDeCampana(s, { area: "penal", line_id: "civil" }, LINEAS.civil) as any).id, "wa-civil");
  assert.deepEqual(await canalDeCampana(s, { area: "civil", line_id: "marketing" }, LINEAS.marketing), { ok: false, motivo: LINEA_DE_OTRO_PERFIL });
  assert.deepEqual(r.pedidos.map((p) => p.tabla), ["channels"]);
});

test("la campaña con otro canal se corrige una vez y queda anotada; la correcta no se toca", async (t) => {
  const escrituras = (pedidos: PedidoFalso[]) => pedidos.filter((p) => p.metodo !== "GET").map((p) => `${p.metodo} ${p.tabla}`);
  let r = fetchFalso(t, [...base(), { tabla: "campaigns", metodo: "PATCH", filas: [{ id: "c1" }] }]);
  assert.equal((await asegurarCanalCampana(createAdminClient(), campana) as any).id, "wa-civil");
  assert.deepEqual(escrituras(r.pedidos), ["PATCH campaigns", "POST ops_change_log"]);

  r = fetchFalso(t, base());
  assert.equal((await asegurarCanalCampana(createAdminClient(), { ...campana, channel_id: "wa-civil" })).ok, true);
  assert.deepEqual(escrituras(r.pedidos), []);

  // Otra ejecución la corrigió antes: sigue, sin anotar dos veces.
  r = fetchFalso(t, base());
  assert.equal((await asegurarCanalCampana(createAdminClient(), campana)).ok, true);
  assert.deepEqual(escrituras(r.pedidos), ["PATCH campaigns"]);

  // Si no se puede guardar, no se envía.
  fetchFalso(t, [...base(), { tabla: "campaigns", metodo: "PATCH", falla: {} }]);
  const falla = await asegurarCanalCampana(createAdminClient(), campana);
  assert.ok(!falla.ok && /no se pudo corregir/.test(falla.motivo));
});
