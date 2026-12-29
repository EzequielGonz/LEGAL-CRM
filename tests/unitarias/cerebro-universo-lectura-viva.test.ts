/**
 * 25/12 · Universo del Cerebro: cuándo se leyó por última vez, qué pasa cuando no se puede actualizar, la vuelta a la
 * pestaña y el orden de la pantalla. Datos inventados.
 */
import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { armarUniverso } from "../../src/lib/cerebro/universo";
import { leerEstadoUniverso } from "../../src/lib/cerebro/universo-servidor";
import { UltimaLectura, UniversoCerebro, lecturaCaida, seguirUniverso } from "../../src/components/cerebro/universo-cerebro";
import { fetchFalso, type ReglaFetch } from "./soporte/base-falsa";

(globalThis as { React?: unknown }).React = React;
const T0 = Date.parse("2026-12-25T15:00:00Z");
const MIN = 60_000;
const css = readFileSync("src/app/cerebro/universo.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

const base = { ordenes: [], votos: [], arnesRubro: null, acciones: [], bitacora: [], inicioDia: "2026-12-25T03:00:00Z", ahora: new Date("2026-12-25T15:00:00Z") };
const BUENO = armarUniverso(base);
/** Lo que contesta el servidor, también con 200, cuando no pudo leer nada de la base. */
const CAIDO = armarUniverso({ ...base, ordenes: null, votos: null, acciones: null, bitacora: null });
/** La tabla de órdenes no está y el resto sí se leyó. */
const SIN_TABLA = armarUniverso({ ...base, ordenes: null, votos: null });

/** Deja correr las promesas pendientes sin mover el reloj de la prueba. */
const asentar = async () => {
  for (let i = 0; i < 8; i++) await Promise.resolve();
};

function escena(t: TestContext, ultimaHace = 0, previo = BUENO) {
  t.mock.timers.enable({ apis: ["setInterval", "setTimeout", "Date"], now: T0 });
  const pedidos: { signal: AbortSignal; responder: (r: { ok: boolean; con?: typeof BUENO }) => void }[] = [];
  t.mock.method(globalThis, "fetch", (_url: string, init: RequestInit) =>
    new Promise((resolve, reject) => {
      const signal = init.signal as AbortSignal;
      signal.addEventListener("abort", () => reject(new DOMException("cortada", "AbortError")));
      pedidos.push({ signal, responder: ({ ok, con = BUENO }) => resolve({ ok, status: ok ? 200 : 500, json: async () => con } as unknown as Response) });
    })
  );
  const ultima = { current: T0 - ultimaHace };
  const visto = { bien: 0, mal: 0 };
  const cortar = seguirUniverso(ultima, () => visto.bien++, () => visto.mal++, { current: previo });
  return { pedidos, ultima, visto, cortar };
}

test("lectura: recién leído espera el minuto; con más de un minuto encima, lee enseguida", (t) => {
  const reciente = escena(t, 20_000);
  assert.equal(reciente.pedidos.length, 0);
  t.mock.timers.tick(MIN);
  assert.equal(reciente.pedidos.length, 1);
  reciente.cortar();
});

test("lectura: al volver a la pestaña después de un rato lee en el momento", (t) => {
  const e = escena(t, 10 * MIN);
  assert.equal(e.pedidos.length, 1);
  e.cortar();
});

test("lectura: nunca hay dos a la vez, aunque el servidor no conteste", async (t) => {
  const e = escena(t, 10 * MIN);
  for (let s = 0; s < 300; s++) {
    t.mock.timers.tick(1000);
    await asentar();
    assert.ok(e.pedidos.filter((p) => !p.signal.aborted).length <= 1, `segundo ${s}`);
  }
  assert.equal(e.pedidos.length, 6);
  e.cortar();
});

test("lectura: una buena guarda la hora y la próxima llega con el minuto", async (t) => {
  const e = escena(t, 10 * MIN);
  t.mock.timers.tick(10_000);
  e.pedidos[0].responder({ ok: true });
  await asentar();
  assert.deepEqual(e.visto, { bien: 1, mal: 0 });
  assert.equal(e.ultima.current, T0 + 10_000);
  t.mock.timers.tick(50_000);
  assert.equal(e.pedidos.length, 2);
  e.cortar();
});

test("lectura: un error del servidor avisa la falla y la siguiente vuelve a intentar", async (t) => {
  const e = escena(t, 10 * MIN);
  e.pedidos[0].responder({ ok: false });
  await asentar();
  assert.deepEqual(e.visto, { bien: 0, mal: 1 });
  t.mock.timers.tick(MIN);
  e.pedidos[1].responder({ ok: true });
  await asentar();
  assert.deepEqual(e.visto, { bien: 1, mal: 1 });
  e.cortar();
});

test("lectura: un 200 sin nada de la base cuenta como falla y no reemplaza lo último bueno", async (t) => {
  const e = escena(t, 10 * MIN);
  e.pedidos[0].responder({ ok: true, con: CAIDO });
  await asentar();
  assert.deepEqual(e.visto, { bien: 0, mal: 1 });
  t.mock.timers.tick(MIN);
  e.pedidos[1].responder({ ok: true, con: SIN_TABLA });
  await asentar();
  assert.deepEqual(e.visto, { bien: 0, mal: 2 }, "las órdenes ya se habían leído: la tabla existe, así que ahora falló");
  t.mock.timers.tick(MIN);
  e.pedidos[2].responder({ ok: true });
  await asentar();
  assert.deepEqual(e.visto, { bien: 1, mal: 2 });
  e.cortar();
});

test("lectura: donde la tabla de órdenes no está, el resto se actualiza y no queda un aviso fijo", async (t) => {
  const e = escena(t, 10 * MIN, SIN_TABLA);
  e.pedidos[0].responder({ ok: true, con: SIN_TABLA });
  await asentar();
  assert.deepEqual(e.visto, { bien: 1, mal: 0 });
  e.cortar();
});

test("qué es una lectura caída, con la lectura real del servidor y la base en falla", async (t) => {
  t.mock.method(console, "error", () => {});
  t.mock.method(console, "warn", () => {});
  const leer = async (nombre: string, regla?: ReglaFetch) => {
    let u = BUENO;
    await t.test(nombre, async (s) => {
      fetchFalso(s, regla ? [regla] : []);
      if (!regla) s.mock.method(globalThis, "fetch", async () => Response.json({ code: "XX000", message: "falla de prueba" }, { status: 500 }));
      u = await leerEstadoUniverso();
    });
    return u;
  };
  const caido = await leer("toda la base en falla");
  assert.equal(caido.ordenesDisponibles, false);
  assert.equal(lecturaCaida(caido, null), true, "también en la primera lectura");
  assert.equal(lecturaCaida(caido, BUENO), true);
  const sinTabla = await leer("solo falta la tabla de órdenes", { tabla: "cerebro_ordenes", falla: { code: "PGRST205", status: 404 } });
  assert.equal(sinTabla.ordenesDisponibles, false);
  assert.equal(lecturaCaida(sinTabla, null), false);
  assert.equal(lecturaCaida(sinTabla, sinTabla), false);
  assert.equal(lecturaCaida(await leer("falla otra tabla y las órdenes se leen", { tabla: "agent_memories", falla: {} }), BUENO), false);
});

test("lectura: una que no vuelve se corta, cuenta como falla y no traba las que siguen", async (t) => {
  const e = escena(t, 10 * MIN);
  t.mock.timers.tick(MIN - 1);
  await asentar();
  assert.equal(e.pedidos[0].signal.aborted, true);
  assert.equal(e.visto.mal, 1);
  t.mock.timers.tick(1);
  assert.equal(e.pedidos.length, 2);
  e.cortar();
});

test("lectura: dejar la pestaña corta la que está en curso sin contarla como falla ni como leída", async (t) => {
  const e = escena(t, 10 * MIN);
  e.cortar();
  await asentar();
  assert.equal(e.pedidos[0].signal.aborted, true);
  assert.deepEqual(e.visto, { bien: 0, mal: 0 });
  assert.equal(e.ultima.current, T0 - 10 * MIN, "al volver tiene que leer enseguida");
  t.mock.timers.tick(5 * MIN);
  assert.equal(e.pedidos.length, 1);
});

const lectura = (leido: string | null, ahora: string, falla: boolean) => renderToStaticMarkup(React.createElement(UltimaLectura, { leido: leido === null ? null : new Date(leido), ahora: new Date(ahora), falla }));

test("la hora de la última lectura se ve siempre, en hora argentina", () => {
  const html = lectura("2026-12-25T15:00:00Z", "2026-12-25T15:00:30Z", false);
  assert.match(html, /Última lectura:? <time dateTime="2026-12-25T15:00:00\.000Z">12:00<\/time>/i);
  assert.doesNotMatch(html, /No se pudo/);
});

test("si no se pudo actualizar lo dice, y la hora sigue siendo la de la última lectura buena", () => {
  const html = lectura("2026-12-25T02:10:00Z", "2026-12-25T15:00:30Z", true);
  assert.match(html, /<span role="status">No se pudo actualizar\./);
  assert.match(html, />ayer 23:10<\/time>/);
  // La hora queda fuera de la zona que se anuncia: si no, el lector de pantalla la leería cada minuto.
  assert.doesNotMatch(html, /role="status"[^<]*<time/);
});

test("si todavía no se pudo leer nunca, lo dice y no inventa una hora", () => {
  assert.match(lectura(null, "2026-12-25T15:00:30Z", true), /<span role="status">No se pudo leer el Cerebro\.<\/span> Se vuelve a intentar cada minuto\./);
  const pantalla = (inicial: typeof BUENO) => renderToStaticMarkup(React.createElement(UniversoCerebro, { inicial, ahora: "2026-12-25T15:00:00.000Z" }));
  assert.match(pantalla(CAIDO), /No se pudo leer el Cerebro/);
  assert.doesNotMatch(pantalla(CAIDO), /Última lectura/);
  assert.match(pantalla(SIN_TABLA), /Última lectura: <time/);
  assert.doesNotMatch(pantalla(SIN_TABLA), /No se pudo leer el Cerebro/);
});

test("la pantalla: hora de lectura arriba y las últimas órdenes debajo del mapa, antes de «Quién sabe qué»", () => {
  const vacio = armarUniverso({ ordenes: [], votos: [], arnesRubro: null, acciones: null, bitacora: null, inicioDia: "2026-12-25T03:00:00Z", ahora: new Date("2026-12-25T15:00:00Z") });
  const html = renderToStaticMarkup(React.createElement(UniversoCerebro, { inicial: vacio, ahora: "2026-12-25T15:00:00.000Z" }));
  const lugar = (s: string) => {
    const i = html.indexOf(s);
    assert.ok(i >= 0, s);
    return i;
  };
  assert.ok(lugar("Última lectura") < lugar('class="uv-escenario"'));
  assert.ok(lugar('class="uv-escenario"') < lugar("Lo que decidió el Cerebro"));
  assert.ok(lugar("Lo que decidió el Cerebro") < lugar("Quién sabe qué"));
  assert.ok(lugar("Quién sabe qué") < lugar('id="arnes"'));
});

test("el panel: título y cerrar quedan fijos, y siempre hay un alto que recorrer", () => {
  const cab = css.match(/\n\.uv-panel__cab \{([^}]*)\}/)![1];
  assert.match(cab, /position: sticky/);
  assert.match(cab, /top: 0/);
  assert.match(cab, /background: var\(--uv-sup\)/, "sin fondo propio el texto se vería por detrás");
  // El mapa le da el alto al panel; en la lista y en pantalla angosta lo pone esta regla. Sin alto no hay recorrido propio
  // y el título se iría con la página.
  assert.match(css, /\.uv-escenario\[data-modo="lista"\] \.uv-panel \{[^}]*max-height: /);
  const angosta = css.slice(css.indexOf("@container (max-width: 48rem)"), css.indexOf("@media (prefers-reduced-motion: no-preference)"));
  assert.match(angosta, /\.uv-panel\[data-abierto\] \{[^}]*max-height: /);
});
