import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { indiceDeGrafos, type NodoGrafo } from "../../src/lib/cerebro/mapa";

/**
 * El índice liviano del Mapa del Cerebro (`cerebro/mapa-indice/indice.json`)
 * se arma con los dos mapas de Graphify. Revisión de Ingeniería del 06/12:
 * nada lo regeneraba, así que quedaba viejo cada vez que se rehacían los
 * mapas. Esta prueba falla si el índice ya no coincide con los graph.json del
 * repo. Para arreglarla: `npm run mapa:indice` y commitear el indice.json.
 *
 * No va en `prebuild` porque el generador necesita tsx (no está en las
 * dependencias y bajarlo en cada build de Vercel agrega una descarga que
 * puede fallar); la prueba corre antes de integrar, que es cuando importa.
 */
const raiz = join(__dirname, "../..");
const RUTA_INDICE = "cerebro/mapa-indice/indice.json";
const GRAFOS = ["cerebro/mapa-codigo/graph.json", "cerebro/mapa-cerebro/graph.json"] as const;
const nodos = (ruta: string): NodoGrafo[] => {
  const g = JSON.parse(readFileSync(join(raiz, ruta), "utf8")) as { nodes?: NodoGrafo[] };
  return Array.isArray(g.nodes) ? g.nodes : [];
};

test("el índice del Mapa coincide con los dos mapas de Graphify (si falla: npm run mapa:indice)", () => {
  const guardado = JSON.parse(readFileSync(join(raiz, RUTA_INDICE), "utf8")) as { generado: string; entradas: unknown[] };
  const actual = indiceDeGrafos(nodos(GRAFOS[0]), nodos(GRAFOS[1]), guardado.generado);
  assert.equal(guardado.entradas.length, actual.entradas.length, "El índice del Mapa quedó viejo: corré `npm run mapa:indice` y commiteá cerebro/mapa-indice/indice.json.");
  assert.deepEqual(guardado.entradas, actual.entradas, "El índice del Mapa quedó viejo: corré `npm run mapa:indice` y commiteá cerebro/mapa-indice/indice.json.");
});

test("el índice del Mapa trae su fecha y no está vacío", () => {
  const guardado = JSON.parse(readFileSync(join(raiz, RUTA_INDICE), "utf8")) as { generado: string; entradas: unknown[] };
  assert.match(guardado.generado, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(guardado.entradas.length > 100);
  for (const g of GRAFOS) assert.ok(statSync(join(raiz, g)).size > 0, `${g} existe`);
});
