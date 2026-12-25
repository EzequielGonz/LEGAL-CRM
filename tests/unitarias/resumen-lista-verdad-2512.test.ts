/**
 * 25/12 · «Resolver acá» dice la verdad: que no queda nadie solo si se comprobó con el total, cuántos quedan cuando se
 * resolvieron los que se veían, y que derivar solo se anota. Datos inventados.
 * Acá quedan las lecturas del servidor; lo de la pantalla y derivar se mudó a
 * `etapa4-previas-derivar-{ruta,ficha,resumen}.test.ts` (plano 05, 5-0).
 */
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { leerListaCorta } from "../../src/lib/resumen/lista";
import type { SlugPerfil } from "../../src/lib/marca";
import { RUBRO_IDS } from "../../src/lib/rubros";
import { CLAVE_LATIDO } from "../../src/lib/salud";
import { fetchFalso, type ReglaFetch } from "./soporte/base-falsa";

const ahora = new Date("2026-12-25T15:00:00Z");

test("citas de hoy: si la base falla no hay total; si hay más de ocho, el total es el de verdad", async (t) => {
  fetchFalso(t, [{ tabla: "appointments", falla: {}, veces: 1 }, { tabla: "appointments", filas: [{ id: "c1", starts_at: "2026-12-25T18:00:00Z", contact_id: null, contacts: null }], conteo: 11 }]);
  assert.deepEqual(await leerListaCorta("marketing", "citasHoy", ahora), { items: [], total: null });
  const r = await leerListaCorta("marketing", "citasHoy", ahora);
  assert.equal(r.total, 11);
  assert.equal(r.items[0].detalle, "Hoy 15:00");
});

test("citas de hoy: un cero leído sigue siendo cero", async (t) => {
  fetchFalso(t);
  assert.deepEqual(await leerListaCorta("juridico", "citasHoy", ahora), { items: [], total: 0 });
});

test("propuestas: una lista vacía por una falla no es un cero", async (t) => {
  fetchFalso(t, [{ tabla: "asistente_acciones", falla: {} }]);
  assert.deepEqual(await leerListaCorta("marketing", "propuestas", ahora), { items: [], total: null });
});

test("propuestas: si la lista falló y el conteo encuentra filas, tampoco es un cero", async (t) => {
  fetchFalso(t, [{ tabla: "asistente_acciones", metodo: "GET", falla: {} }, { tabla: "asistente_acciones", metodo: "HEAD", conteo: 3 }]);
  assert.equal((await leerListaCorta("marketing", "propuestas", ahora)).total, null);
});

test("propuestas: con más de las que se leen, el total es el de verdad", async (t) => {
  const filas = Array.from({ length: 30 }, (_, i) => ({ id: `p${i}`, tipo: "nota", titulo: `Propuesta ${i}`, resumen: "Inventada", estado: "propuesta", payload: {} }));
  fetchFalso(t, [{ tabla: "asistente_acciones", metodo: "GET", filas }, { tabla: "asistente_acciones", metodo: "HEAD", conteo: 41 }]);
  const r = await leerListaCorta("marketing", "propuestas", ahora);
  assert.equal(r.items.length, 8);
  assert.equal(r.total, 41);
});

test("propuestas: si se leyó la lista y no el conteo, no se sabe cuántas quedan", async (t) => {
  fetchFalso(t, [{ tabla: "asistente_acciones", metodo: "GET", filas: [{ id: "p1", tipo: "nota", titulo: "Una", resumen: "Inventada", estado: "propuesta", payload: {} }] }, { tabla: "asistente_acciones", metodo: "HEAD", falla: {} }]);
  const r = await leerListaCorta("marketing", "propuestas", ahora);
  assert.equal(r.items.length, 1);
  assert.equal(r.total, null);
});

/** Marketing con todo en verde: lo único que puede avisar es lo que agregue cada prueba. */
function marketingSano(t: TestContext, reglasPrueba: ReglaFetch[]) {
  t.mock.method(console, "error", () => {});
  const ya = new Date().toISOString();
  const marketing = RUBRO_IDS.marketing;
  const clave = (c: string) => (p: { url: URL }) => p.url.searchParams.get("key") === `eq.${c}`;
  return fetchFalso(
    t,
    [
      ...reglasPrueba,
      { tabla: "system_settings", cuando: clave("automation_pause"), filas: [{ value: { ai_replies_paused: false, outbound_automations_paused: false } }] },
      { tabla: "system_settings", cuando: clave(CLAVE_LATIDO), filas: [{ value: { at: ya } }] },
      { tabla: "messages", filas: [{ created_at: ya }] },
      { tabla: "ai_agents", filas: [{ area: "marketing", active: true }] },
      { tabla: "rubros", filas: [{ id: marketing, brand_name: "Marca inventada", agent_presentation_name: "Agente inventado" }] },
      { tabla: "profile_lines", filas: [{ label: "Línea inventada", rubro_id: marketing, credential_key: null, active: true }] },
    ],
    { entorno: { META_APP_SECRET: "valor-de-prueba", WHATSAPP_MARKETING_ACCESS_TOKEN: "valor-de-prueba", WHATSAPP_MARKETING_PHONE_NUMBER_ID: "0" } }
  );
}
const lineaCaida = { id: "w1", rubro_id: RUBRO_IDS.marketing, nombre: "Línea QR inventada", estado: "disconnected", estado_at: null, habilitada: true, limite_diario: null, calentamiento_desde: null };

test("alertas: todo leído y en verde da cero", async (t) => {
  marketingSano(t, []);
  assert.deepEqual(await leerListaCorta("marketing", "alertas"), { items: [], total: 0 });
});

test("alertas: si no se pudieron leer las líneas por QR, no es un cero", async (t) => {
  marketingSano(t, [{ tabla: "wasender_lineas", falla: {} }]);
  assert.deepEqual(await leerListaCorta("marketing", "alertas"), { items: [], total: null });
});

test("alertas: si la segunda lectura encuentra la línea caída, la muestra; la de otro perfil no", async (t) => {
  // Las dos primeras lecturas de esa tabla son de la salud completa (la línea activa de cada perfil y la salud de Wasender).
  marketingSano(t, [{ tabla: "wasender_lineas", falla: {}, veces: 2 }, { tabla: "wasender_lineas", filas: [lineaCaida, { ...lineaCaida, id: "w2", rubro_id: RUBRO_IDS.juridico }] }]);
  const r = await leerListaCorta("marketing", "alertas");
  assert.deepEqual(r.items.map((i) => i.id), ["wasender_w1"]);
  assert.equal(r.total, 1);
});

test("propuestas: vacía de verdad da cero", async (t) => {
  const { pedidos } = fetchFalso(t);
  assert.equal((await leerListaCorta("marketing", "propuestas", ahora)).total, 0);
  const conteo = pedidos.find((p) => p.metodo === "HEAD")!;
  assert.equal(conteo.url.searchParams.get("estado"), "eq.propuesta");
  assert.match(conteo.url.searchParams.get("rubro_id") ?? "", /^eq\.[0-9a-f-]{36}$/, "cuenta un solo rubro");
});

test("un perfil que no se reconoce no da un cero", async () => {
  assert.equal((await leerListaCorta("otro" as SlugPerfil, "esperan", ahora)).total, null);
});

test("«Captado hace…» solo con fecha de captación: la última modificación no la reemplaza", async (t) => {
  const fila = { contact_id: null, conversation_id: null, contacts: { full_name: "Persona Inventada" }, updated_at: "2026-12-25T13:00:00Z" };
  fetchFalso(t, [
    { tabla: "opportunities", filas: [{ ...fila, id: "o1", captured_at: null }, { ...fila, id: "o2", captured_at: "2026-12-25T12:00:00Z" }], conteo: 2 },
    { tabla: "capture_events", filas: [{ opportunity_id: "o1", actor: "ia" }, { opportunity_id: "o2", actor: "ia" }] },
  ]);
  const { items } = await leerListaCorta("marketing", "sinDerivar", ahora);
  assert.deepEqual(items.map((i) => i.detalle), ["Captado · Cerró: Agente IA", "Captado hace 3 h · Cerró: Agente IA"]);
});
