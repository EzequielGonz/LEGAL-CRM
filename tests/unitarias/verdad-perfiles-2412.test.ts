/**
 * Verdad en las tarjetas de Perfiles (24/12, VEL-2, VEL-8 y lista de rubros): una lectura que falla es null
 * (nunca 0 ni «Todo al día»), una lista de rubros que falló no se guarda, y la pantalla consulta de a una vez.
 * Datos inventados, sin personas reales.
 */
// Primero: da a Next el AsyncLocalStorage que `unstable_cache` necesita fuera del servidor.
import "next/dist/server/node-environment-baseline";
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import Module from "node:module";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { leerRubrosActivos, loadPerfiles, type PerfilStats } from "@/lib/perfiles-stats";
import { fetchFalso, type PedidoFalso, type ReglaFetch } from "./soporte/base-falsa";

// El JSX de los componentes se compila en modo clásico dentro de las pruebas y busca `React` en el ámbito global.
(globalThis as { React?: unknown }).React = React;
// Los botones arrastran hojas de estilo que Node no sabe leer: se ignoran antes de cargar la tarjeta.
(Module as unknown as { _extensions: Record<string, unknown> })._extensions[".css"] = () => {};
const { PerfilSelector, crearConsultaUnica, TOPE_CONSULTA_MS } = require("@/components/perfiles/perfil-selector") as typeof import("@/components/perfiles/perfil-selector");

const METRICAS = { captacion: { captado: 0 }, derivacion: { no_derivado: 0 }, revision_pendiente: 0, atencion: { requiere_humano: 0 } };
const esCaptados = (p: PedidoFalso) => (p.url.searchParams.get("select") ?? "").replace(/\s/g, "") === "contact_id,contacts(full_name,phone)";

let vuelta = 0;
/** Un perfil con todas las lecturas bien y en cero, salvo las reglas que se pasen primero. Id nuevo: sin memoria. */
async function tarjeta(t: TestContext, reglas: ReglaFetch[] = []): Promise<PerfilStats> {
  t.mock.method(console, "error", () => {});
  fetchFalso(t, [...reglas, { tabla: "rpc/profile_metrics", filas: METRICAS }, { tabla: "rpc/personas_que_escribieron", filas: 0 }]);
  const [p] = await loadPerfiles([{ id: `rubro-verdad-${++vuelta}`, slug: "marketing", name: "Marketing", emoji: null, description: null }]);
  return p;
}

function html(p: PerfilStats): string {
  const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} } as never;
  return renderToStaticMarkup(React.createElement(AppRouterContext.Provider, { value: router }, React.createElement(PerfilSelector, { perfiles: [p], marcas: {} })));
}

test("perfiles: un cero leído es 0 y con todo leído dice «Todo al día»", async (t) => {
  const p = await tarjeta(t);
  assert.equal(p.agendados, 0);
  assert.equal(p.cerrados, 0);
  assert.deepEqual(p.accion, { humano: 0, sin_derivar: 0, revision: 0 });
  assert.deepEqual(p.casos, []);
  assert.equal(p.alDia, true);
  assert.match(html(p), /Todo al día/);
});

test("perfiles: si fallan las métricas, captados y sin derivar son null y la tarjeta lo dice", async (t) => {
  const p = await tarjeta(t, [{ tabla: "rpc/profile_metrics", falla: { code: "57014" } }]);
  assert.equal(p.agendados, null);
  assert.equal(p.cerrados, null);
  assert.equal(p.accion.sin_derivar, null);
  assert.equal(p.accion.revision, null);
  assert.equal(p.accion.humano, 0, "lo que sí se leyó queda");
  assert.equal(p.alDia, null);
  assert.match(html(p), /No se pudo contar los captados sin derivar/);
  assert.doesNotMatch(html(p), /Todo al día/);
});

const FALLAS: { que: string; regla: ReglaFetch; campo: (p: PerfilStats) => unknown }[] = [
  { que: "los últimos captados", regla: { tabla: "opportunities", cuando: esCaptados, falla: {} }, campo: (p) => p.casos },
  { que: "la campaña", regla: { tabla: "campaigns", falla: {} }, campo: (p) => p.campana },
  { que: "las publicaciones", regla: { tabla: "content_pieces", falla: {} }, campo: (p) => p.programadas },
];
for (const f of FALLAS) {
  test(`perfiles: si no se pueden leer ${f.que}, null y nunca «Todo al día»`, async (t) => {
    const p = await tarjeta(t, [f.regla]);
    assert.equal(f.campo(p), null);
    assert.equal(p.alDia, null);
    assert.match(html(p), /Faltan datos/);
    assert.doesNotMatch(html(p), /Todo al día/);
  });
}

test("perfiles: si no se pudo contar quién escribió en 24 h, tampoco dice «Todo al día»", async (t) => {
  const p = await tarjeta(t, [{ tabla: "rpc/personas_que_escribieron", falla: { code: "57014" } }, { tabla: "messages", falla: {} }]);
  assert.equal(p.recibidos24h, null);
  assert.equal(p.alDia, null);
  assert.doesNotMatch(html(p), /Todo al día/);
});

test("perfiles: con algo pendiente y todo leído, no está al día y no avisa que faltan datos", async (t) => {
  const p = await tarjeta(t, [{ tabla: "rpc/profile_metrics", filas: { ...METRICAS, captacion: { captado: 3 }, derivacion: { no_derivado: 2 } } }]);
  assert.equal(p.agendados, 3);
  assert.equal(p.alDia, false);
  assert.match(html(p), /2 captados sin derivar/);
  assert.doesNotMatch(html(p), /Todo al día|Faltan datos|No se pudo contar/);
});

test("rubros: si la lectura falla, da error y no se guarda la lista vacía", async (t) => {
  const guardado: unknown[] = [];
  const g = globalThis as { __incrementalCache?: unknown };
  g.__incrementalCache = { generateSimpleCacheKey: async (k: string) => k, generateCacheKey: async (k: string) => k, get: async () => null, set: async (...a: unknown[]) => void guardado.push(a) };
  t.after(() => void delete g.__incrementalCache);
  fetchFalso(t, [{ tabla: "rubros", falla: { code: "57014" }, veces: 1 }, { tabla: "rubros", filas: [{ id: "r1", slug: "marketing", name: "Marketing", emoji: null, description: null }] }]);
  await assert.rejects(leerRubrosActivos());
  assert.equal(guardado.length, 0);
  assert.equal((await leerRubrosActivos()).length, 1, "el pedido siguiente vuelve a leer la base");
  assert.equal(guardado.length, 1);
});

/** Una consulta que nunca contesta sola: solo termina si la cancelan (como `fetch` con señal) o si se la resuelve. */
function consultaDePrueba() {
  const pedidos: { senal: AbortSignal; fresco: boolean; contestar: (v: string) => void }[] = [];
  const llegaron: string[] = [];
  let fallas = 0;
  const consulta = crearConsultaUnica<string>(
    (senal, fresco) =>
      new Promise((contestar, fallar) => {
        pedidos.push({ senal, fresco, contestar });
        senal.addEventListener("abort", () => fallar(new Error("cancelada")));
      }),
    (v) => llegaron.push(v),
    () => fallas++
  );
  return { consulta, pedidos, llegaron, fallas: () => fallas };
}
const asentar = () => new Promise<void>((r) => setImmediate(r));

test("consulta periódica: una sola a la vez y a los 20 s avisa y deja pedir de nuevo", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const c = consultaDePrueba();
  void c.consulta.pedir();
  void c.consulta.pedir();
  assert.equal(c.pedidos.length, 1, "la segunda no se encima");
  t.mock.timers.tick(TOPE_CONSULTA_MS - 1);
  await asentar();
  assert.equal(c.fallas(), 0);
  t.mock.timers.tick(1);
  await asentar();
  assert.equal(TOPE_CONSULTA_MS, 20_000);
  assert.equal(c.fallas(), 1, "vencida: se avisa");
  void c.consulta.pedir();
  assert.equal(c.pedidos.length, 2);
});

test("consulta periódica: la que se pide después de pausar cancela a la anterior, sin aviso y sin que la pise", async () => {
  const c = consultaDePrueba();
  void c.consulta.pedir();
  void c.consulta.pedir(true);
  assert.equal(c.pedidos.length, 2);
  assert.equal(c.pedidos[0].senal.aborted, true);
  assert.equal(c.pedidos[1].fresco, true);
  c.pedidos[0].contestar("vieja");
  c.pedidos[1].contestar("nueva");
  await asentar();
  assert.deepEqual(c.llegaron, ["nueva"]);
  assert.equal(c.fallas(), 0);
});

test("consulta periódica: al salir de la pantalla se cancela sin avisar", async () => {
  const c = consultaDePrueba();
  void c.consulta.pedir();
  c.consulta.cancelar();
  await asentar();
  assert.equal(c.pedidos[0].senal.aborted, true);
  assert.equal(c.fallas(), 0);
  assert.deepEqual(c.llegaron, []);
});
