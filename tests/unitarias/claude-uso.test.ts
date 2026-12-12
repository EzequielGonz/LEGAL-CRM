/**
 * Uso de Claude (11/12, ORDENES 20): cifras del gasto, lectura de la respuesta
 * de costos de la organización y memoria de 5 minutos. Sin llamadas reales:
 * la red se reemplaza por una función falsa y los datos son de ejemplo.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { armarCifrasGasto, inicioMesUtc, motivoErrorCostos, parsearCostoOrganizacion, textoCostoOrganizacion, URL_USO_PLAN_MAX } from "@/lib/claude/uso";
import { leerUsoOrganizacion, vaciarCacheUsoOrganizacion } from "@/lib/claude/uso-servidor";

test("cifras: porcentaje, barra y niveles contra el tope", () => {
  const a = armarCifrasGasto({ mesUsd: 25.123, mensualUsd: 100, medido: true });
  assert.equal(a.porcentaje, 25.1);
  assert.equal(a.restanteUsd, 74.88);
  assert.equal(a.nivel, "libre");
  assert.equal(armarCifrasGasto({ mesUsd: 80, mensualUsd: 100, medido: true }).nivel, "aviso");
  const t = armarCifrasGasto({ mesUsd: 130, mensualUsd: 100, medido: true });
  assert.equal(t.nivel, "tope");
  assert.equal(t.anchoBarra, 100);
  assert.equal(t.restanteUsd, 0);
});

test("cifras: valores raros no rompen", () => {
  const c = armarCifrasGasto({ mesUsd: Number.NaN, mensualUsd: 0, medido: true });
  assert.equal(c.porcentaje, 0);
  assert.equal(c.nivel, "libre");
  assert.equal(armarCifrasGasto({ mesUsd: -5, mensualUsd: 100, medido: true }).mesUsd, 0);
});

test("inicio de mes en UTC", () => {
  assert.equal(inicioMesUtc(new Date("2026-12-11T15:30:00Z")), "2026-12-01T00:00:00Z");
});

const PAGINA_1 = {
  data: [
    { cost: { amount: "1234.5", currency: "USD", list_amount: "1300" }, starting_at: "2026-12-01T00:00:00Z", ending_at: "2026-12-11T00:00:00Z", group: {} },
    { cost: { amount: "765.5", currency: "USD", list_amount: "800" }, starting_at: "2026-12-01T00:00:00Z", ending_at: "2026-12-11T00:00:00Z", group: {} },
  ],
  has_more: true,
  next_page: "pag2",
  data_refreshed_at: "2026-12-11T10:00:00Z",
};
const PAGINA_2 = { data: [{ cost: { amount: "500", currency: "USD", list_amount: "500" } }], has_more: false, next_page: null, data_refreshed_at: "2026-12-11T09:00:00Z" };

test("costos: suma centavos de varias páginas y devuelve dólares", () => {
  const c = parsearCostoOrganizacion([PAGINA_1, PAGINA_2]);
  assert.ok(c);
  assert.equal(c.totalUsd, 25);
  assert.equal(c.filas, 3);
  assert.equal(c.moneda, "USD");
  assert.equal(c.actualizadoHasta, "2026-12-11T09:00:00Z");
  assert.equal(textoCostoOrganizacion(c), "Organización este mes: USD 25,00.");
});

test("costos: sin datos todavía da cero y formas raras dan null", () => {
  assert.equal(parsearCostoOrganizacion([{ data: [], has_more: false, data_refreshed_at: null }])?.totalUsd, 0);
  assert.equal(parsearCostoOrganizacion([]), null);
  assert.equal(parsearCostoOrganizacion([{ algo: 1 }]), null);
  assert.equal(parsearCostoOrganizacion([{ data: [{ cost: { amount: "no" } }] }]), null);
});

test("mensajes de error cortos y sin datos sensibles", () => {
  assert.match(motivoErrorCostos(403), /permiso/);
  assert.match(motivoErrorCostos(null), /No pude/);
  assert.match(motivoErrorCostos(500), /500/);
  assert.equal(URL_USO_PLAN_MAX, "https://claude.ai/settings/usage");
});

function respuesta(cuerpo: unknown, status = 200) {
  return new Response(JSON.stringify(cuerpo), { status, headers: { "content-type": "application/json" } });
}

test("servidor: sin clave de administración no llama a nada", async () => {
  const anterior = process.env.ANTHROPIC_ADMIN_KEY;
  delete process.env.ANTHROPIC_ADMIN_KEY;
  vaciarCacheUsoOrganizacion();
  let llamadas = 0;
  const r = await leerUsoOrganizacion(new Date("2026-12-11T12:00:00Z"), (async () => (llamadas++, respuesta({}))) as typeof fetch);
  assert.equal(r.estado, "sin_clave");
  assert.equal(llamadas, 0);
  if (anterior !== undefined) process.env.ANTHROPIC_ADMIN_KEY = anterior;
});

test("servidor: pagina, suma y guarda 5 minutos; falla sin romper", async () => {
  const anterior = process.env.ANTHROPIC_ADMIN_KEY;
  process.env.ANTHROPIC_ADMIN_KEY = "clave-de-prueba";
  vaciarCacheUsoOrganizacion();
  const urls: string[] = [];
  const cabeceras: Record<string, string>[] = [];
  const falso = (async (url: URL, init: RequestInit) => {
    urls.push(String(url));
    cabeceras.push(init.headers as Record<string, string>);
    return url.searchParams.get("page") === "pag2" ? respuesta(PAGINA_2) : respuesta(PAGINA_1);
  }) as unknown as typeof fetch;
  const t0 = new Date("2026-12-11T12:00:00Z");
  const a = await leerUsoOrganizacion(t0, falso);
  assert.equal(a.estado, "ok");
  if (a.estado === "ok") {
    assert.equal(a.costo.totalUsd, 25);
    assert.equal(a.deCache, false);
  }
  assert.equal(urls.length, 2);
  assert.match(urls[0], /starting_at=2026-12-01T00%3A00%3A00Z/);
  assert.equal(cabeceras[0]["anthropic-beta"], "analytics-usage-cost-2026-08-24");
  // Dentro de 5 minutos: de memoria, sin red.
  const b = await leerUsoOrganizacion(new Date(t0.getTime() + 4 * 60_000), falso);
  assert.equal(urls.length, 2);
  assert.ok(b.estado === "ok" && b.deCache);
  // Pasados 5 minutos: vuelve a pedir.
  await leerUsoOrganizacion(new Date(t0.getTime() + 6 * 60_000), falso);
  assert.equal(urls.length, 4);
  // Error de la API: lo dice y no lanza.
  vaciarCacheUsoOrganizacion();
  const mal = await leerUsoOrganizacion(t0, (async () => respuesta({}, 403)) as unknown as typeof fetch);
  assert.equal(mal.estado, "error");
  const caido = await leerUsoOrganizacion(t0, (async () => {
    throw new Error("sin red");
  }) as unknown as typeof fetch);
  assert.equal(caido.estado, "error");
  if (anterior === undefined) delete process.env.ANTHROPIC_ADMIN_KEY;
  else process.env.ANTHROPIC_ADMIN_KEY = anterior;
});
