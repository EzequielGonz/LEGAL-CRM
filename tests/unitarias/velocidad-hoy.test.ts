import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// 05/12 · plan A7: Hoy, Salud y Perfiles por debajo de 3 s. Estas pruebas cuidan la forma de las lecturas
// (una sola tanda, Meta con tope, memoria corta); la medición real se hace con tests/velocidad/medir.mjs.
const leer = (p: string) => readFileSync(p, "utf8");

test("velocidad: Hoy lee todo en una sola tanda en paralelo", () => {
  const tablero = leer("src/components/inicio/tablero-hoy.tsx");
  // Al nivel de la función (dos espacios de sangría) hay una sola espera: lo encadenado va adentro de su promesa.
  assert.equal((tablero.match(/^  (?:const|let) [^\n]*\bawait\b/gm) ?? []).length, 1, "una sola tanda en el tablero");
  for (const enSerie of ["await consultarEstadosLineas", "await getAutomationPause", "await contarIndicador", "await getCampaignMetrics"]) assert.ok(!tablero.includes(enSerie), `${enSerie} ya no espera en serie`);
  assert.match(tablero, /conTope\(consultarEstadosLineas/, "Meta con tope");
  const pagina = leer("src/app/hoy/page.tsx");
  assert.ok(pagina.indexOf("async function CuerpoHoy") >= 0, "existe CuerpoHoy (si no, el recorte quedaba de una letra)");
  const cuerpo = pagina.slice(pagina.indexOf("async function CuerpoHoy"));
  assert.ok(!/\bawait\b/.test(cuerpo), "la página no hace lecturas antes del tablero");
});

test("velocidad: el cartel de la campaña cuenta solo sus fallas", () => {
  const tablero = leer("src/components/inicio/tablero-hoy.tsx");
  assert.match(tablero, /contarFallidos24hDeCampana\(camp\.id\)/);
  assert.ok(!tablero.includes("contarFallidos24h(areas)"), "ya no usa los fallidos de todo el perfil");
  assert.match(leer("src/lib/salud/fallas.ts"), /\.eq\("metadata->>campaign_id", campaignId\)/);
});

test("velocidad: Salud arranca Meta y lo demás junto con la primera tanda, con tope", () => {
  const salud = leer("src/lib/salud/index.ts");
  assert.ok(salud.indexOf("const accesoLineasP") < salud.indexOf("const [[latido"), "Meta arranca antes de esperar la primera tanda");
  assert.match(salud, /conTope\(consultarEstadosLineas/);
  assert.ok(salud.indexOf("const SLUG_POR_RUBRO") >= 0, "existe el mapa");
  assert.ok(salud.indexOf("const SLUG_POR_RUBRO") < salud.indexOf("const accesoLineasP"), "el mapa se declara antes de usarlo");
  assert.match(leer("src/app/salud/page.tsx"), /requirePageSession\(\)/);
});

test("velocidad: Perfiles sondea cada 60 s y guarda las cifras un minuto, sin la caché de datos para nombres", () => {
  assert.match(leer("src/components/perfiles/perfil-selector.tsx"), /const POLL_MS = 60000;/);
  assert.match(leer("src/lib/perfiles-stats.ts"), /crearMemoriaCorta<PerfilStats\[\]>\(30_000, Date\.now, \{ deCifras: true \}\)/);
  // Lo que lleva nombres no va a unstable_cache (quedaría escrito en la caché de datos).
  assert.ok(!/unstable_cache\(loadPerfiles/.test(leer("src/lib/perfiles-stats.ts")));
  assert.ok(!leer("src/lib/cifras/servidor.ts").includes("unstable_cache"));
});

test("velocidad: la cola de Hoy usa el último mensaje por chat, sin el tope de 1000 mensajes", () => {
  const colas = leer("src/lib/hoy/colas.ts");
  assert.match(colas, /rpc\("conversation_last_messages"/);
  assert.ok(!colas.includes(".slice(0, 60)"), "la lista no se recorta: la cifra es su largo");
});
