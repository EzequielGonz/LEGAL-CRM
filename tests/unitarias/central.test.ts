import { test } from "node:test";
import assert from "node:assert/strict";
import { bloqueDeReferencias, entornoDe, pideCodigo, referenciasMapa } from "@/lib/cerebro/nucleo/vinculos";
import { prepararBorrador, tomarBorrador } from "@/lib/cerebro/traspaso";
import type { EntradaMapa } from "@/lib/cerebro/mapa";

test("el pedido técnico activa referencias y una pregunta de gestión no las pide", () => {
  assert.equal(pideCodigo("¿Dónde está el código de la pantalla?"), true);
  assert.equal(pideCodigo("¿Qué tengo pendiente hoy?"), false);
  assert.equal(pideCodigo("¿Dónde está elegirMotor?"), true);
});

test("el mapa acota el contexto al negocio y al espacio disponible", () => {
  const lista: EntradaMapa[] = [
    { t: "pieza", n: "elegirMotor", r: "src/lib/ia/eleccion.ts", l: 72 },
    { t: "pieza", n: "elegirMotor", r: "src/marketing/ejemplo.ts", l: 5 },
    { t: "archivo", n: "elegirMotor", r: "cerebro/chats/agente.md", l: 1 },
    { t: "archivo", n: "elegirMotor", r: "src/../.env", l: 1 },
  ];
  const filas = referenciasMapa(lista, "¿Dónde está la función elegirMotor?", "juridico");
  assert.deepEqual(filas, [lista[0]]);
  assert.match(bloqueDeReferencias(filas, 160), /eleccion.ts#72/);
  assert.equal(bloqueDeReferencias(filas, 32), "");
  assert.deepEqual(referenciasMapa(lista, "la función", null), []);
});

test("la actividad separa las acciones del panel, las asistidas y los turnos autónomos", () => {
  assert.equal(entornoDe("panel"), "manual");
  assert.equal(entornoDe("oficina"), "asistido");
  assert.equal(entornoDe("empresa"), "empresa");
});

test("el borrador solo lo consume su destinatario, una sola vez y antes de vencer", t => {
  const mem = new Map<string, string>();
  Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: {
    setItem: (k: string, v: string) => mem.set(k,v), getItem: (k: string) => mem.get(k), removeItem: (k: string) => mem.delete(k),
  } });
  Object.defineProperty(globalThis, "window", { configurable: true, value: { location: { hash: "#borrador-central" } } });
  t.after(() => { Reflect.deleteProperty(globalThis, "sessionStorage"); Reflect.deleteProperty(globalThis, "window"); });
  const datos = { texto: "Revisar captaciones", perfil: "juridico" as const };
  assert.ok(prepararBorrador("Jarvis", datos));
  assert.equal(tomarBorrador("Oficina"), null);
  assert.deepEqual(tomarBorrador("Jarvis"), datos);
  assert.equal(tomarBorrador("Jarvis"), null);
  prepararBorrador("Claude", datos);
  const ahora = Date.now();
  t.mock.method(Date, "now", () => ahora + 150_000);
  assert.equal(tomarBorrador("Claude"), null);
});

import { permitePreview } from "@/lib/acceso/preview";
test("la preview permite buscar y navegar, sin envíos, gastos ni reloj de producción", () => {
  assert.ok(permitePreview("/api/cerebro/central", "POST"));
  assert.ok(permitePreview("/api/acceso/ingresar", "POST"));
  assert.ok(permitePreview("/perfiles", "GET"));
  assert.equal(permitePreview("/api/campaigns/tick/", "GET"), false);
  assert.equal(permitePreview("/api/claude/chat", "POST"), false);
  assert.equal(permitePreview("/api/oficina", "POST"), false);
  assert.equal(permitePreview("/api/contacts/123", "PATCH"), false);
});
