import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/**
 * 24/12 (RS, lote L14): «Resolver acá» abría en Hoy la lista sin estilos, porque sus reglas estaban en
 * resumen.css y esa hoja solo la carga /resumen. Ahora viajan con los dos componentes que las usan.
 */
const leer = (p: string) => readFileSync(p, "utf8");
const sinComentarios = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "");
const COMPONENTES = ["src/components/resumen/lista-en-lugar.tsx", "src/components/resumen/propuesta-en-lugar.tsx"];
const hoja = () => sinComentarios(leer("src/components/resumen/en-lugar.css"));
const clases = (t: string) => new Set([...t.matchAll(/\.(rs-[a-z0-9_-]+)/g)].map((m) => m[1]));
const usadas = () => new Set(COMPONENTES.flatMap((f) => [...leer(f).matchAll(/className=(?:"([^"]+)"|\{([^}]+)\})/g)].flatMap((m) => (m[1] ?? m[2]).match(/rs-[a-z0-9_-]+/g) ?? [])));

test("resolver acá: los dos componentes traen su hoja, así se ven igual en Hoy y en el Resumen", () => {
  for (const f of COMPONENTES) assert.match(leer(f), /^import "(\.|@\/components\/resumen)\/en-lugar\.css";$/m, f);
});

test("resolver acá: toda clase rs-* que usan tiene estilo sin depender de resumen.css", () => {
  const conEstilo = new Set([...clases(hoja()), ...clases(sinComentarios(leer("src/app/panel-base.css")))]);
  const sueltas = [...usadas()].filter((c) => !conEstilo.has(c));
  assert.ok(usadas().size > 15);
  assert.deepEqual(sueltas, []);
});

test("resolver acá: resumen.css no repite las reglas mudadas (solo ajusta su escena con .rs adelante)", () => {
  const resumen = sinComentarios(leer("src/app/resumen/resumen.css"));
  const repetidas = [...clases(hoja())].filter((c) => new RegExp(`(^|[{},\\n]\\s*)\\.${c}(?![\\w-])`).test(resumen));
  assert.deepEqual(repetidas, []);
});

test("resolver acá: los colores salen de los tokens, también en modo claro", () => {
  const css = hoja();
  assert.doesNotMatch(css, /#[0-9a-fA-F]{3,8}\b/);
  // Fuera del Resumen no hay --rs-*: cada una necesita su token de la guía de respaldo.
  const sinRespaldo = [...css.matchAll(/var\(--rs-[a-z0-9-]+(?!, var\(--e-)[^a-z0-9-][^)]*\)?/g)].map((m) => m[0]);
  assert.deepEqual(sinRespaldo, []);
  // Y las que usa el Resumen están definidas en su escena.
  const escena = leer("src/app/resumen/resumen.css");
  for (const m of css.matchAll(/var\((--rs-[a-z0-9-]+)/g)) assert.ok(escena.includes(`${m[1]}:`), m[1]);
});
