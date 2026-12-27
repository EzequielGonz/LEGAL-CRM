import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

// 26/12: tocar un filtro y que la pantalla no cambie. El arreglo se aplica al compilar sobre el React que trae Next.
const requerir = createRequire(import.meta.url);
const { corregirAvisoPerdido, ARCHIVO } = requerir("../../scripts/react-aviso-perdido.cjs");
const RUTA = requerir.resolve("next/dist/compiled/react-dom/cjs/react-dom-client.production.js");

test("el React de la versión instalada de Next tiene un solo lugar para corregir, y queda corregido", () => {
  assert.match(RUTA, ARCHIVO, "la regla de next.config.mjs apunta a este archivo");
  const antes = readFileSync(RUTA, "utf8");
  const despues = corregirAvisoPerdido(antes);
  // Lo mismo que facebook/react#36134: si el aviso llega mientras dibuja, queda anotado.
  assert.match(despues, /\? \(0 === \(executionContext & 2\) \? prepareFreshStack\(root, 0\) : \(workInProgressRootPingedLanes \|= pingedLanes\)\)\s+: \(workInProgressRootPingedLanes \|= pingedLanes\),/);
  assert.equal(despues.split("\n").length, antes.split("\n").length, "no cambia nada más");
});

test("si Next cambia ese archivo, la compilación se corta y dice qué mirar", () => {
  assert.throws(() => corregirAvisoPerdido("otro código"), /react-aviso-perdido.*36134/s);
  assert.throws(() => corregirAvisoPerdido(corregirAvisoPerdido(readFileSync(RUTA, "utf8"))), /hay 0/);
});

test("next.config.mjs aplica la corrección al compilar", async () => {
  const { default: config } = await import("../../next.config.mjs" as string);
  const armada = config.webpack({ module: { rules: [] } });
  assert.equal(armada.module.rules.length, 1);
  assert.match(armada.module.rules[0].use[0].loader, /scripts[\\/]react-aviso-perdido\.cjs$/);
  assert.ok(armada.module.rules[0].test.test(RUTA));
});
