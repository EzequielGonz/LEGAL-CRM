/** 25/12 · Traspasos: identificador propio, entero o nada, y se retira recién con el acuse (matriz 2.3). */
import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { MARCA_BORRADOR, MAX_BORRADOR, acusarBorrador, prepararBorrador, tomarBorrador } from "@/lib/cerebro/traspaso";

function pestana(t: TestContext) {
  const mem = new Map<string, string>();
  Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: { setItem: (k: string, v: string) => mem.set(k, v), getItem: (k: string) => mem.get(k) ?? null, removeItem: (k: string) => mem.delete(k) } });
  Object.defineProperty(globalThis, "window", { configurable: true, value: { location: { hash: MARCA_BORRADOR } } });
  t.after(() => {
    Reflect.deleteProperty(globalThis, "sessionStorage");
    Reflect.deleteProperty(globalThis, "window");
  });
  return mem;
}
const guardados = (mem: Map<string, string>) => [...mem.values()].flatMap((v) => JSON.parse(v) as { id: string; texto: string; entregado?: string }[]);

test("dos pedidos seguidos al mismo destino y negocio no se pisan y tienen su propio identificador", (t) => {
  const mem = pestana(t);
  assert.ok(prepararBorrador("Jarvis", { texto: "Primero. No publicar", perfil: "juridico" }));
  assert.ok(prepararBorrador("Jarvis", { texto: "Segundo", perfil: "juridico" }));
  assert.equal(new Set(guardados(mem).map((x) => x.id)).size, 2);
  const a = tomarBorrador("Jarvis", "juridico")!;
  const b = tomarBorrador("Jarvis", "juridico")!;
  assert.deepEqual([a.texto, b.texto].sort(), ["Primero. No publicar", "Segundo"]);
  assert.equal(tomarBorrador("Jarvis", "juridico"), null);
});

test("se retira solo con el acuse, y el acuse de uno no toca al otro", (t) => {
  const mem = pestana(t);
  prepararBorrador("Oficina", { texto: "A", perfil: "marketing" });
  prepararBorrador("Oficina", { texto: "B", perfil: "marketing" });
  const uno = tomarBorrador("Oficina")!;
  assert.equal(guardados(mem).length, 2, "tomado pero sin acuse: sigue guardado");
  acusarBorrador(uno);
  acusarBorrador(uno);
  assert.equal(guardados(mem).length, 1);
  assert.notEqual(guardados(mem)[0].texto, uno.texto);
  acusarBorrador({ texto: "B", perfil: "marketing" });
  assert.equal(guardados(mem).length, 1, "un objeto que no salió de acá no acusa nada");
});

test("si la página se recarga antes del acuse, el pedido se vuelve a ofrecer", (t) => {
  const mem = pestana(t);
  prepararBorrador("Claude", { texto: "No se pierde", perfil: "juridico" });
  assert.ok(tomarBorrador("Claude"));
  // Otra carga de la página: la marca de entrega es de la anterior.
  for (const [k, v] of mem) mem.set(k, JSON.stringify((JSON.parse(v) as object[]).map((x) => ({ ...x, entregado: "carga-anterior" }))));
  assert.equal(tomarBorrador("Claude")?.texto, "No se pierde");
});

test("con la fila llena avisa y no tira ninguno; lo que no entra entero no se guarda", (t) => {
  const mem = pestana(t);
  for (let i = 0; i < 10; i++) assert.ok(prepararBorrador("Jarvis", { texto: `Pedido ${i}`, perfil: "agencia_0km" }));
  assert.equal(prepararBorrador("Jarvis", { texto: "uno más", perfil: "agencia_0km" }), false);
  assert.equal(guardados(mem).length, 10);
  assert.equal(prepararBorrador("Claude", { texto: "x".repeat(MAX_BORRADOR + 1), perfil: "agencia_0km" }), false);
});

test("lo guardado con la forma vieja o roto no rompe", (t) => {
  const mem = pestana(t);
  mem.set("central:borrador:Claude:juridico", JSON.stringify({ texto: "viejo", vence: Date.now() + 9_999 }));
  assert.equal(tomarBorrador("Claude"), null);
  assert.ok(prepararBorrador("Claude", { texto: "nuevo", perfil: "juridico" }));
  assert.equal(tomarBorrador("Claude")?.texto, "nuevo");
});

test("Jarvis acusa recién cuando el pedido ya está en la caja", () => {
  const hoja = readFileSync("src/components/jarvis/jarvis-hoja.tsx", "utf8");
  assert.match(hoja, /if \(pedido\?\.texto && texto === pedido\.texto\) alRecibirPedido\(texto\);/);
  const jarvis = readFileSync("src/components/jarvis/jarvis.tsx", "utf8");
  assert.match(jarvis, /acusarBorrador\(traspaso\.current\)/);
});
