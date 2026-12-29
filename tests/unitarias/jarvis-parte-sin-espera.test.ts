import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// 4/12 · auditoría (K051, W146, W196): cada pantalla de un perfil esperaba 9 s a Gemini para redactar el parte de Jarvis.

const servidor = readFileSync(join(process.cwd(), "src/lib/jarvis/servidor.ts"), "utf8");
const ruta = readFileSync(join(process.cwd(), "src/app/api/jarvis/parte/route.ts"), "utf8");
const pantalla = readFileSync(join(process.cwd(), "src/components/jarvis/jarvis.tsx"), "utf8");

test("parte de Jarvis: sin pedirlo, no se llama a la IA", () => {
  const funcion = servidor.slice(servidor.indexOf("export async function redactarParte"));
  const salidaPorReglas = funcion.indexOf("if (!opts.conIa || !process.env.GEMINI_API_KEY) return base;");
  assert.ok(salidaPorReglas > 0 && salidaPorReglas < funcion.indexOf("generateContent"), "la salida por reglas va antes de cualquier llamada al modelo");
  assert.match(ruta, /conIa: url\.searchParams\.get\("ia"\) === "1"/);
  assert.doesNotMatch(pantalla, /jarvis\/parte\?[^`"']*ia=1/, "la carga de la pantalla no pide la redacción con IA");
  // La de arriba se corta en la comilla invertida del `&desde=` de la dirección: un `&ia=1` al final no lo veía.
  assert.match(pantalla, /\/api\/jarvis\/parte\?/, "la pantalla pide el parte");
  assert.doesNotMatch(pantalla, /[?&]ia=1|\bia:\s*["']1["']|["']ia["'],\s*["']1["']/, "la pantalla no pide IA de ninguna forma");
});

test("parte de Jarvis: la redacción con IA tiene plazo corto, corte real y recuerda las fallas", () => {
  assert.match(servidor, /TIEMPO_REDACCION_MS = 4000/);
  assert.match(servidor, /abortSignal: corte\.signal/);
  assert.match(servidor, /_fallaParte\.set\(slug/);
});
