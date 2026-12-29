import { test } from "node:test";
import assert from "node:assert/strict";
import { bloqueDeReferencias, pideCodigo, referenciasMapa, sumarReferencias, terminosMapa } from "@/lib/cerebro/nucleo/vinculos";
import type { EntradaMapa } from "@/lib/cerebro/mapa";

const LISTA: EntradaMapa[] = [
  { t: "pieza", n: "elegirMotor", r: "src/lib/ia/eleccion.ts", l: 72 },
  { t: "pieza", n: "elegirMotor", r: "src/marketing/ejemplo.ts", l: 5 },
  { t: "archivo", n: "elegirMotor", r: "cerebro/chats/agente.md", l: 1 },
  { t: "archivo", n: "elegirMotor", r: "cerebro/conversaciones/2026-12-19.md", l: 1 },
  { t: "archivo", n: "elegirMotor", r: "src/../.env", l: 1 },
];

test("el pedido técnico activa referencias y una pregunta de gestión no las pide", () => {
  assert.equal(pideCodigo("¿Dónde está el código de la pantalla?"), true);
  assert.equal(pideCodigo("¿Qué tengo pendiente hoy?"), false);
  assert.equal(pideCodigo("¿Dónde está elegirMotor?"), true);
  assert.equal(pideCodigo("Cambiá el diseño del botón"), true);
});

test("las muletillas no cuentan como palabras para buscar en el mapa", () => {
  assert.deepEqual(terminosMapa("¿Dónde está la función elegirMotor?"), ["elegirmotor"]);
  assert.deepEqual(terminosMapa("la función"), []);
});

test("el mapa acota las referencias al negocio y nunca trae charlas guardadas ni rutas raras", () => {
  const filas = referenciasMapa(LISTA, "¿Dónde está la función elegirMotor?", "juridico");
  assert.deepEqual(filas, [LISTA[0]]);
  // Sin negocio entran las piezas de código de todos, pero nunca las charlas ni las rutas con «..».
  assert.deepEqual(referenciasMapa(LISTA, "elegirMotor", null), [LISTA[0], LISTA[1]]);
  assert.deepEqual(referenciasMapa(LISTA, "la función", null), []);
});

test("el bloque de referencias respeta el espacio disponible", () => {
  const filas = referenciasMapa(LISTA, "elegirMotor", "juridico");
  assert.match(bloqueDeReferencias(filas, 160), /eleccion\.ts#72/);
  assert.equal(bloqueDeReferencias(filas, 32), "");
  assert.equal(bloqueDeReferencias([], 500), "");
});

test("las referencias reemplazan el puntero genérico al mapa sin pasarse del tope", () => {
  const filas = [LISTA[0]];
  const conMapa = { texto: "## Núcleo\n\n### Órdenes\n- orden\n\n### Mapa del código\n- Índice: …", bloques: [{ id: "ordenes" }, { id: "mapa" }] };
  const reemplazado = sumarReferencias(conMapa, 2000, filas);
  assert.ok(reemplazado.startsWith("## Núcleo\n\n### Órdenes\n- orden\n\n### Mapa del código · referencias"));
  assert.ok(!reemplazado.includes("- Índice: …"));
  assert.match(reemplazado, /src\/lib\/ia\/eleccion\.ts#72/);
  // Sin el bloque del mapa, se suman al final si hay lugar.
  const sinMapa = { texto: "## Núcleo\n\n### Órdenes\n- orden", bloques: [{ id: "ordenes" }] };
  assert.match(sumarReferencias(sinMapa, 2000, filas), /^## Núcleo\n\n### Órdenes\n- orden\n\n### Mapa del código · referencias/);
  // Sin lugar o sin referencias, el núcleo queda igual.
  assert.equal(sumarReferencias(sinMapa, sinMapa.texto.length + 50, filas), sinMapa.texto);
  assert.equal(sumarReferencias(conMapa, 2000, []), conMapa.texto);
  // Nunca pasa el tope de la pieza.
  const largo = { texto: "x".repeat(1800), bloques: [{ id: "ordenes" }] };
  assert.ok(sumarReferencias(largo, 2000, filas).length <= 2000);
});
