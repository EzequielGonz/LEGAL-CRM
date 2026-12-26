/**
 * 25/12 · El tope diario de Outscraper vale para los tres caminos: Extraer negocios, barrido y búsqueda simple. Base y
 * Outscraper falsos; datos inventados.
 */
import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { fetchFalso, type PedidoFalso, type ReglaFetch } from "./soporte/base-falsa";
import { crearExtraccion, ExtraccionError, usadosHoy } from "@/lib/marketing/extraer";
import { reservadosBarrido } from "@/lib/marketing/venta";

const archivo = require.resolve("../../src/lib/acceso/autorizacion");
require.cache[archivo] = { id: archivo, filename: archivo, loaded: true, exports: { requireSession: async () => ({ ok: true }) } } as never;
const cola = require("../../src/app/api/marketing/scraping/queue/route") as typeof import("../../src/app/api/marketing/scraping/queue/route");
const simple = require("../../src/app/api/marketing/scraping/route") as typeof import("../../src/app/api/marketing/scraping/route");

const JOBS = "marketing_scrape_jobs";
const entorno = { OUTSCRAPER_API_KEY: "valor-de-prueba" };
const TOPE: ReglaFetch = { tabla: "system_settings", filas: [{ value: { por_extraccion: 500, por_dia: 100 } }] };
const cuerpo = (p: PedidoFalso) => (p.cuerpo ?? {}) as any;
const enviar = (post: (r: Request) => Promise<Response>, datos: unknown) => post(new Request("https://panel.invalid/api", { method: "POST", body: JSON.stringify(datos) }));
const esPago = (p: PedidoFalso) => p.url.host === "api.app.outscraper.com";
const altas = (ps: PedidoFalso[]) => ps.filter((p) => p.metodo === "POST" && p.tabla === JOBS);
const cambios = (ps: PedidoFalso[]) => ps.filter((p) => p.metodo === "PATCH" && p.tabla === JOBS).map(cuerpo);
const callar = (t: TestContext) => void t.mock.method(console, "error", () => {});

/** Tabla de búsquedas que recuerda lo que se inserta y se cambia (sin filtrar: hay una sola reserva por prueba). */
function tablaViva(previas: any[]): { reglas: ReglaFetch[]; filas: () => any[] } {
  let filas = [...previas];
  const regla: ReglaFetch = { tabla: JOBS, cuando: (p) => {
    if (p.metodo === "POST") filas = [...filas, ...[cuerpo(p)].flat()];
    if (p.metodo === "PATCH") filas = filas.map((f) => (f.result?.reserva ? { ...f, ...cuerpo(p) } : f));
    regla.filas = filas;
    return true;
  } };
  return { reglas: [regla], filas: () => filas };
}

test("lo usado hoy suma barrido y búsqueda simple, sin contar dos veces", async (t) => {
  assert.equal(
    reservadosBarrido([
      { status: "pendiente", cantidad: 40 },
      { status: "ejecutando", cantidad: 30, result: { buscando_desde: "x" } },
      { status: "listo", cantidad: 60, result: { total: 12 } },
      { status: "cancelada", cantidad: 60, result: { buscando_desde: "x" } },
      { status: "error", cantidad: 25, result: { buscando_desde: "x" }, error: "Se cortó" },
      { status: "error", cantidad: 25, result: { buscando_desde: "x" }, error: "Error de Outscraper (402): sin saldo" },
      { status: "error", cantidad: 25, error: "Se cortó antes de buscar" },
    ]),
    40 + 30 + 12 + 25
  );
  fetchFalso(t, [
    { tabla: "marketing_extracciones", filas: [{ estado: "listo", cantidad_max: 50, encontrados: 20 }] },
    { tabla: JOBS, filas: [{ status: "pendiente", cantidad: 40 }] },
  ]);
  assert.equal(await usadosHoy(), 60);
});

test("barrido: si no entra en el tope se rechaza y no se encola nada", async (t) => {
  const { pedidos } = fetchFalso(t, [TOPE, { tabla: "marketing_extracciones", filas: [{ estado: "listo", cantidad_max: 50, encontrados: 30 }] }], { entorno });
  const res = await enviar(cola.POST, { rubro: "peluquerías", zonas: ["Zona A", "Zona B"], cantidad: 40 });
  assert.equal(res.status, 409);
  assert.match((await res.json()).error, /Hoy quedan 70 .*pide hasta 80/);
  assert.equal(altas(pedidos).length, 0);
});

test("barrido: si entra, queda en cola recién después de volver a mirar el tope", async (t) => {
  const viva = tablaViva([]);
  const { pedidos } = fetchFalso(t, [TOPE, ...viva.reglas], { entorno });
  const res = await enviar(cola.POST, { rubro: "peluquerías", zonas: ["Zona A", "Zona B"], cantidad: 40 });
  assert.equal(res.status, 200);
  assert.ok([cuerpo(altas(pedidos)[0])].flat().every((f: any) => f.status === "ejecutando" && f.result.buscando_desde), "mientras se comprueba, el latido no las corre");
  assert.deepEqual(viva.filas().map((f) => [f.status, f.result]), [["pendiente", null], ["pendiente", null]]);
});

test("dos pedidos a la vez: el que ya no entra se cancela y no gasta", async (t) => {
  // El otro pedido aparece justo después de la primera lectura del tope.
  let lecturas = 0;
  const { pedidos } = fetchFalso(
    t,
    [
      TOPE,
      { tabla: JOBS, metodo: "GET", cuando: () => ++lecturas === 1, filas: [] },
      { tabla: JOBS, metodo: "GET", filas: [{ status: "ejecutando", cantidad: 60 }, { status: "ejecutando", cantidad: 60 }] },
    ],
    { entorno }
  );
  const res = await enviar(simple.POST, { rubro: "peluquerías", zona: "Zona A", cantidad: 60 });
  assert.equal(res.status, 409);
  assert.match((await res.json()).error, /Hoy quedan 40/);
  assert.equal(pedidos.filter(esPago).length, 0);
  assert.equal(cambios(pedidos).at(-1).status, "cancelada");
});

for (const [que, regla] of [
  ["el tope", { tabla: "system_settings", falla: {} }],
  ["lo usado en extracciones", { tabla: "marketing_extracciones", falla: {} }],
  ["lo usado en búsquedas", { tabla: JOBS, metodo: "GET", falla: {} }],
] as [string, ReglaFetch][]) {
  test(`si no se puede leer ${que}, no se busca ni se encola`, async (t) => {
    callar(t);
    const { pedidos } = fetchFalso(t, [regla, TOPE], { entorno });
    assert.equal((await enviar(simple.POST, { rubro: "peluquerías", zona: "Zona A", cantidad: 5 })).status, 500);
    assert.equal((await enviar(cola.POST, { rubro: "peluquerías", zonas: ["Zona A"], cantidad: 5 })).status, 500);
    assert.equal(pedidos.filter(esPago).length, 0);
    assert.equal(altas(pedidos).length, 0);
  });
}

test("búsqueda simple: reserva antes de pagar y al terminar cuenta lo que trajo", async (t) => {
  const viva = tablaViva([]);
  const { pedidos } = fetchFalso(t, [TOPE, ...viva.reglas], { entorno, externo: () => Response.json({ status: "Success", data: [[]] }) });
  assert.equal((await enviar(simple.POST, { rubro: "peluquerías", zona: "Zona A", cantidad: 60 })).status, 404);
  assert.ok(pedidos.findIndex((p) => p.metodo === "POST" && p.tabla === JOBS) < pedidos.findIndex(esPago));
  assert.deepEqual(viva.filas().map((f) => [f.status, f.result.total]), [["listo", 0]]);
});

test("búsqueda simple sin terminar: avisa con el pedido, sin decir que no hay negocios, y sigue contando", async (t) => {
  const viva = tablaViva([]);
  const { pedidos } = fetchFalso(t, [TOPE, ...viva.reglas], { entorno, externo: () => Response.json({ id: "pedido-1", status: "Pending" }) });
  const res = await enviar(simple.POST, { rubro: "peluquerías", zona: "Zona A", cantidad: 60 });
  assert.equal(res.status, 504);
  assert.match((await res.json()).error, /no terminó la búsqueda a tiempo.*pedido-1/);
  assert.equal(pedidos.filter(esPago).length, 1);
  assert.equal(reservadosBarrido(viva.filas()), 60);
});

test("Extraer negocios: dos a la vez no usan el mismo cupo; la que no entra se cancela y su base se archiva", async (t) => {
  let lecturas = 0;
  const { pedidos } = fetchFalso(
    t,
    [
      TOPE,
      { tabla: "imported_bases", metodo: "POST", filas: [{ id: "base-1" }] },
      { tabla: "marketing_extracciones", metodo: "POST", filas: [{ id: "ext-1" }] },
      { tabla: "marketing_extracciones", metodo: "GET", cuando: () => ++lecturas === 1, filas: [] },
      { tabla: "marketing_extracciones", metodo: "GET", filas: [{ estado: "ejecutando", cantidad_max: 60 }, { estado: "ejecutando", cantidad_max: 60 }] },
    ],
    { entorno }
  );
  await assert.rejects(crearExtraccion({ tipo: "peluquerías", zonas: ["Zona A"], cantidad: 60, nombre: "Base de prueba" }), (e: unknown) => e instanceof ExtraccionError && /Hoy quedan 40/.test(e.message));
  const parches = pedidos.filter((p) => p.metodo === "PATCH");
  assert.equal(cuerpo(parches.find((p) => p.tabla === "marketing_extracciones")!).estado, "cancelado");
  assert.ok(cuerpo(parches.find((p) => p.tabla === "imported_bases")!).archived_at);
});
