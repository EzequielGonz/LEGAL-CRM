/**
 * Genera el índice liviano del Mapa del Cerebro (06/12) a partir de los dos
 * mapas de Graphify. Se corre después de regenerar los mapas:
 *
 *   npx --yes tsx@4.23.12 cerebro/mapa-indice/generar.ts
 *
 * Escribe `cerebro/mapa-indice/indice.json`, que viaja con el panel (ver
 * next.config.mjs) y lo lee la ruta /api/cerebro/mapa.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { indiceDeGrafos, type NodoGrafo } from "../../src/lib/cerebro/mapa";

const raiz = process.cwd();
const leer = (ruta: string): NodoGrafo[] => {
  const g = JSON.parse(readFileSync(join(raiz, ruta), "utf8")) as { nodes?: NodoGrafo[] };
  return Array.isArray(g.nodes) ? g.nodes : [];
};

const indice = indiceDeGrafos(leer("cerebro/mapa-codigo/graph.json"), leer("cerebro/mapa-cerebro/graph.json"), new Date().toISOString().slice(0, 10));
const destino = join(raiz, "cerebro/mapa-indice/indice.json");
writeFileSync(destino, JSON.stringify(indice) + "\n");
console.log(`Índice del mapa: ${indice.entradas.length} entradas → ${destino}`);
