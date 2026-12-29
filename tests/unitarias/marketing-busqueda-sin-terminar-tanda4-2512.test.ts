/**
 * 25/12 · Una búsqueda que Outscraper no entrega a tiempo no es «no hay negocios»: se dice, se retoma sin pagar otra y
 * cuenta para el tope. Nada sale a la red: las respuestas y los datos son inventados.
 */
import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { avanzarExtraccion, usadosHoy } from "@/lib/marketing/extraer";
import { searchGooglePlaces } from "@/lib/marketing/google-places";
import { cerrarZonaSinConfirmar, reservadosHoy } from "@/lib/marketing/venta";
import { fetchFalso, type PedidoFalso, type ReglaFetch } from "./soporte/base-falsa";

const RESULTADO = "https://api.app.outscraper.com/requests/pedido-1";
const entorno = { OUTSCRAPER_API_KEY: "valor-de-prueba" };
const pendiente = () => Response.json({ id: "pedido-1", status: "Pending", results_location: RESULTADO });
const terminada = () => Response.json({ id: "pedido-1", status: "Success", data: [[]] });
const esPago = (p: PedidoFalso) => p.url.pathname.startsWith("/maps/");
const esRetomar = (p: PedidoFalso) => p.url.href === RESULTADO;
const T = "marketing_extracciones";
const cuerpo = (p: PedidoFalso) => (p.cuerpo ?? {}) as any;
const parches = (pedidos: PedidoFalso[]) => pedidos.filter((p) => p.metodo === "PATCH" && p.tabla === T).map(cuerpo);

/** Adelanta el reloj falso hasta que la promesa termine. */
async function hastaTerminar<R>(t: TestContext, hacer: () => Promise<R>): Promise<R> {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: Date.parse("2026-12-25T15:00:00Z") });
  let fin = false;
  const p = hacer().finally(() => (fin = true));
  p.catch(() => {});
  for (let i = 0; i < 400 && !fin; i++) {
    for (let k = 0; k < 8; k++) await new Promise((r) => setImmediate(r));
    t.mock.timers.tick(1000);
  }
  return p;
}

const fila = (extra: object = {}) => ({ id: "ext-1", nombre_base: "Base de prueba", tipo_negocio: "peluquerías", cantidad_max: 40, encontrados: 0, creados: 0, duplicados: 0, invalidos: 0, estado: "pendiente", base_id: "base-1", progreso: { hechas: [], pendientes: ["Zona A", "Zona B"], consultas: 0 }, ...extra });
const reglas = (f: object): ReglaFetch[] => [
  { tabla: T, metodo: "GET", cuando: (p) => p.url.search.includes("eq.ejecutando"), filas: [] },
  { tabla: T, metodo: "GET", filas: [f] },
  { tabla: T, metodo: "PATCH", filas: [{ id: "ext-1" }] },
];

test("la búsqueda que no termina avisa con su número de pedido, y se pagó una sola vez", async (t) => {
  const { pedidos } = fetchFalso(t, [], { externo: pendiente, entorno });
  await assert.rejects(
    hastaTerminar(t, () => searchGooglePlaces({ query: "peluquerías en Zona A", maxResults: 5, siNoTermina: "error" })),
    (e: Error) => e.name === "BusquedaSinTerminar" && /no terminó/.test(e.message) && /pedido-1/.test(e.message)
  );
  assert.equal(pedidos.filter(esPago).length, 1);
});

test("un corte al mirar el resultado no tira la búsqueda: se vuelve a mirar el mismo pedido", async (t) => {
  let miradas = 0;
  const { pedidos } = fetchFalso(t, [], {
    externo: (p) => {
      if (esPago(p)) return pendiente();
      if (++miradas === 1) throw new TypeError("corte de prueba");
      return terminada();
    },
    entorno,
  });
  assert.deepEqual(await hastaTerminar(t, () => searchGooglePlaces({ query: "x", maxResults: 5 })), []);
  assert.equal(pedidos.filter(esPago).length, 1);
});

test("Extraer negocios: la zona sin terminar no queda hecha; se guarda el pedido para retomarlo", async (t) => {
  const { pedidos } = fetchFalso(t, reglas(fila()), { externo: pendiente, entorno });
  const r = await hastaTerminar(t, () => avanzarExtraccion("ext-1"));
  assert.match(r, /todavía no terminó/);
  const ultimo = parches(pedidos).at(-1);
  assert.equal(ultimo.estado, "pendiente");
  assert.deepEqual(ultimo.progreso.hechas, []);
  assert.deepEqual(ultimo.progreso.pendientes, ["Zona A", "Zona B"]);
  assert.equal(ultimo.progreso.sin_terminar.resultado, RESULTADO);
  assert.equal(ultimo.progreso.sin_terminar.cantidad, 20);
});

const enEspera = (desde: string) => fila({ progreso: { hechas: [], pendientes: ["Zona A", "Zona B"], consultas: 0, sin_terminar: { zona: "Zona A", pedido: "pedido-1", resultado: RESULTADO, cantidad: 20, desde } } });

test("la vuelta siguiente retoma el pedido sin pagar otro y sigue con la otra zona", async (t) => {
  const { pedidos } = fetchFalso(t, reglas(enEspera(new Date().toISOString())), { externo: terminada, entorno });
  await avanzarExtraccion("ext-1");
  assert.equal(pedidos.filter(esPago).length, 0);
  assert.equal(pedidos.filter(esRetomar).length, 1);
  const ultimo = parches(pedidos).at(-1);
  assert.deepEqual(ultimo.progreso.hechas, ["Zona A"]);
  assert.deepEqual(ultimo.progreso.pendientes, ["Zona B"]);
  assert.equal(ultimo.progreso.sin_terminar, undefined);
});

test("si pasa el plazo sin resultado, la zona se cierra «sin confirmar», no se repite y cuenta para el tope", async (t) => {
  const { pedidos } = fetchFalso(t, reglas(enEspera(new Date(Date.now() - 40 * 60_000).toISOString())), { externo: pendiente, entorno });
  await avanzarExtraccion("ext-1");
  assert.equal(pedidos.filter(esPago).length, 0);
  const ultimo = parches(pedidos).at(-1);
  assert.deepEqual(ultimo.progreso.hechas, ["Zona A (sin confirmar)"]);
  assert.deepEqual(ultimo.progreso.pendientes, ["Zona B"]);
  assert.equal(ultimo.progreso.sin_confirmar, 20);
});

test("un corte mientras se retoma no pierde el pedido: nunca se vuelve a pagar la zona", () => {
  const p = enEspera("2026-12-25T15:00:00Z").progreso;
  assert.deepEqual(cerrarZonaSinConfirmar(p as any), p);
});

test("tope del día: lo que se pudo cobrar sin contarse suma, también en las canceladas", async (t) => {
  assert.equal(reservadosHoy([{ estado: "listo", cantidad_max: 100, encontrados: 30, progreso: { sin_confirmar: 20 } }]), 50);
  assert.equal(reservadosHoy([{ estado: "cancelado", cantidad_max: 100, encontrados: 5, progreso: enEspera("x").progreso as any }]), 25);
  assert.equal(reservadosHoy([{ estado: "pendiente", cantidad_max: 100, encontrados: 30, progreso: { sin_confirmar: 20 } }]), 100);
  const { pedidos } = fetchFalso(t, [{ tabla: T, filas: [] }]);
  await usadosHoy();
  assert.match(pedidos.find((p) => p.tabla === T)!.url.searchParams.get("select") ?? "", /progreso/);
});
