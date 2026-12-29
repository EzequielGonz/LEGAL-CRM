import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { importScrapedPlaces } from "@/lib/marketing/import-scrape";
import type { ScrapedPlace } from "@/lib/marketing/google-places";
import { fetchFalso, type PedidoFalso, type ReglaFetch } from "./soporte/base-falsa";

const negocio = (i: number) =>
  ({ placeId: `lugar-${i}`, name: `Negocio ${i}`, phone: `11 5555-00${String(i).padStart(2, "0")}`, address: null, website: null, rating: null, ratingCount: null, types: [], extra: {} }) as unknown as ScrapedPlace;
const NEGOCIOS = Array.from({ length: 12 }, (_, i) => negocio(i + 1));
const QUINTO = "5491155550005";

type Fila = { row_number: number; status: string; error: string | null; contact_id: string | null; raw_data: { nombre: string } };

async function importar(t: TestContext, falla: Partial<ReglaFetch>[]) {
  t.mock.method(console, "error", () => {});
  const alta = (p: PedidoFalso) => (p.cuerpo as { phone: string }).phone;
  const contacto = (tel: string) => ({ id: `c-${tel}`, phone: tel, source: "google_maps", imported_base_id: null, created_at: new Date().toISOString() });
  const { pedidos } = fetchFalso(t, [
    ...(falla as ReglaFetch[]),
    { tabla: "imported_bases", filas: [{ id: "base", total_rows: 0 }] },
    ...NEGOCIOS.map((_, i): ReglaFetch => {
      const tel = `54911555500${String(i + 1).padStart(2, "0")}`;
      return { tabla: "contacts", metodo: "POST", cuando: (p) => alta(p) === tel, filas: [contacto(tel)] };
    }),
  ]);
  const r = await importScrapedPlaces({ rubroBuscado: "kioscos", zona: "Zona de prueba", places: NEGOCIOS, baseId: "base", extraccionId: null });
  const filas = pedidos.filter((p) => p.tabla === "imported_base_rows" && p.metodo === "POST").flatMap((p) => p.cuerpo as Fila[]);
  return { r, filas, pedidos };
}

const altaDelQuinto = (p: PedidoFalso) => (p.cuerpo as { phone?: string }).phone === QUINTO;

test("extracción: si un negocio no se puede guardar, los demás sí, y queda su fila con los datos y el motivo", async (t) => {
  const { r, filas, pedidos } = await importar(t, [{ tabla: "contacts", metodo: "POST", cuando: altaDelQuinto, falla: {} }]);
  assert.deepEqual([r.total, r.creados, r.duplicados, r.invalidos], [12, 11, 0, 1]);
  assert.deepEqual(filas.map((f) => f.row_number), Array.from({ length: 12 }, (_, i) => i + 1));
  assert.equal(filas[4].status, "invalido");
  assert.equal(filas[4].raw_data.nombre, "Negocio 5");
  assert.match(filas[4].error!, /falla del sistema/);
  assert.equal(filas[4].contact_id, null);
  // No figura como ya visto: otra búsqueda lo puede traer.
  assert.ok(!pedidos.some((p) => p.tabla === "scraped_places" && p.metodo === "POST" && (p.cuerpo as { place_id: string }).place_id === "lugar-5"));
});

test("extracción: una falla pasajera se reintenta y el negocio sigue contando como nuevo", async (t) => {
  const { r, filas } = await importar(t, [
    // El primer intento crea el contacto y falla después; el segundo ya lo encuentra.
    { tabla: "contact_identities", metodo: "POST", cuando: (p) => (p.cuerpo as { external_user_id: string }).external_user_id === QUINTO, falla: {}, veces: 1 },
    { tabla: "contacts", metodo: "GET", cuando: (p) => p.url.search.includes(QUINTO), filas: [], veces: 1 },
    { tabla: "contacts", metodo: "GET", cuando: (p) => p.url.search.includes(QUINTO), filas: [{ id: "c-5", phone: QUINTO, source: "google_maps", imported_base_id: null, created_at: new Date().toISOString() }] },
  ]);
  assert.deepEqual([r.creados, r.duplicados, r.invalidos], [12, 0, 0]);
  assert.deepEqual([filas[4].status, filas[4].contact_id], ["creado", "c-5"]);
  assert.ok(r.new_contact_ids.includes("c-5"));
});

test("extracción: las filas se guardan de a tandas y una falla pasajera al guardarlas no las pierde", async (t) => {
  const { r, pedidos } = await importar(t, [{ tabla: "imported_base_rows", metodo: "POST", falla: {}, veces: 1 }]);
  assert.equal(r.creados, 12);
  const tandas = pedidos.filter((p) => p.tabla === "imported_base_rows" && p.metodo === "POST").map((p) => (p.cuerpo as Fila[]).length);
  assert.deepEqual(tandas, [10, 10, 2]);
});
