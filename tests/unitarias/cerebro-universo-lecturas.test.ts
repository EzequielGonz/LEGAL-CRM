/**
 * Lecturas del universo del Cerebro (24/12, CER-1): lo que no se pudo leer queda en null («sin dato») y deja en el
 * registro qué lectura falló y por qué; un cero leído sigue siendo cero. Sin datos personales: todo es inventado.
 */
import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { leerEstadoUniverso, leerUniversoCerebro } from "../../src/lib/cerebro/universo-servidor";
import { fetchFalso, type ReglaFetch } from "./soporte/base-falsa";

const ahora = new Date("2026-12-24T15:00:00Z");

function registro(t: TestContext): string[] {
  const anotado: string[] = [];
  t.mock.method(console, "error", (...args: unknown[]) => {
    anotado.push(args.map(String).join(" "));
  });
  return anotado;
}

const leerTodo = () => leerEstadoUniverso(ahora, Promise.resolve(null), Promise.resolve({ disponible: true, entradas: [] }));
const cifra = (u: Awaited<ReturnType<typeof leerTodo>>, id: string) => u.cuerpos.find((c) => c.id === id)!.cifra;
const accion = (i: number, permitida = true) => ({ accion: "recontactar", rubro: "juridico", permitida, motivo: null, created_at: new Date(ahora.getTime() - i * 1000).toISOString() });

test("con la base sana y vacía, los conteos dan cero y no se registra nada (control)", async (t) => {
  const anotado = registro(t);
  fetchFalso(t);
  const u = await leerTodo();
  for (const id of ["memoria", "bitacora", "jarvis", "claude", "campanas", "plantillas", "redes", "bot"]) assert.equal(cifra(u, id), 0, id);
  assert.deepEqual(anotado, []);
});

test("si falla una lectura, queda sin dato y se registra la tabla, el código y el estado, sin datos personales", async (t) => {
  const anotado = registro(t);
  fetchFalso(t, [
    { tabla: "empresa_arnes_rubro", falla: { code: "42703", message: "column mal para demo@example.com", status: 400 } },
    { tabla: "bot_knowledge_assignment", falla: { code: "PGRST205", message: "Could not find the table", status: 404 } },
  ]);
  const u = await leerTodo();
  assert.equal(cifra(u, "arnes"), null);
  assert.equal(cifra(u, "bot"), null);
  assert.equal(cifra(u, "campanas"), 0);
  assert.equal(anotado.length, 2);
  const arnes = anotado.find((l) => l.includes("empresa_arnes_rubro"))!;
  assert.match(arnes, /^\[cerebro\/universo\]/);
  assert.match(arnes, /HTTP 400/);
  assert.match(arnes, /42703/);
  assert.doesNotMatch(arnes, /demo@example\.com/);
  assert.match(anotado.find((l) => l.includes("bot_knowledge_assignment"))!, /PGRST205/);
});

test("un conteo que vuelve sin número y sin error (404 vacío de un HEAD) también es una falla", async (t) => {
  const anotado = registro(t);
  fetchFalso(t);
  const base = globalThis.fetch;
  t.mock.method(globalThis, "fetch", (async (entrada: RequestInfo | URL, init?: RequestInit) =>
    String(entrada).includes("/campaigns") ? new Response(null, { status: 404 }) : base(entrada, init)) as typeof fetch);
  assert.equal(cifra(await leerTodo(), "campanas"), null);
  assert.equal(anotado.length, 1);
  assert.match(anotado[0], /campaigns: HTTP 404/);
  assert.doesNotMatch(anotado[0], /204/);
});

test("si falla la bitácora, cada lectura deja el motivo en el registro, sin datos personales", async (t) => {
  const anotado = registro(t);
  t.mock.method(console, "warn", () => {});
  fetchFalso(t, [{ tabla: "cerebro_bitacora", falla: { code: "42703", message: "column mal para demo@example.com", status: 400 } }]);
  for (const vuelta of [1, 2]) {
    assert.equal(cifra(await leerEstadoUniverso(ahora, Promise.resolve(null)), "bitacora"), null);
    assert.equal(anotado.length, vuelta);
    assert.match(anotado[vuelta - 1], /^\[cerebro\/universo\] No se pudo leer cerebro_bitacora: .*column mal/);
    assert.doesNotMatch(anotado[vuelta - 1], /demo@example\.com/);
  }
});

test("si una lectura tarda más que el tope, se registra como demora", async (t) => {
  const anotado = registro(t);
  fetchFalso(t);
  const base = globalThis.fetch;
  t.mock.method(globalThis, "fetch", ((entrada: RequestInfo | URL, init?: RequestInit) =>
    String(entrada).includes("/whatsapp_templates") ? new Promise<Response>(() => {}) : base(entrada, init)) as typeof fetch);
  assert.equal(cifra(await leerTodo(), "plantillas"), null);
  assert.equal(anotado.length, 1);
  assert.match(anotado[0], /whatsapp_templates.*tardó más de 2500 ms/);
});

test("con mucho trabajo en la semana se cuentan todas las acciones, también si ocupan más de una página", async (t) => {
  const paginas = (total: number): ReglaFetch[] => {
    const filas = Array.from({ length: total }, (_, i) => accion(i, i % 2 === 0));
    const deLaSemana = (desde: number): ReglaFetch => ({
      tabla: "empresa_arnes_acciones",
      cuando: (p) => p.url.searchParams.has("created_at") && Number(p.url.searchParams.get("offset") ?? 0) === desde,
      filas: filas.slice(desde, desde + 1000),
    });
    return [deLaSemana(0), deLaSemana(1000)];
  };
  for (const total of [301, 1400]) {
    await t.test(`${total} acciones`, async (s) => {
      const anotado = registro(s);
      fetchFalso(s, paginas(total));
      assert.equal((await leerUniversoCerebro(ahora)).acciones?.length, total);
      assert.deepEqual(anotado, []);
    });
  }
});
