/**
 * Genera el índice liviano del Mapa del Cerebro (06/12) a partir de los dos
 * mapas de Graphify. Se corre después de regenerar los mapas:
 *
 *   npm run mapa:indice   (= npx --yes tsx@4.23.12 cerebro/mapa-indice/generar.ts)
 *
 * La prueba tests/unitarias/cerebro-mapa-indice-al-dia.test.ts falla si el
 * índice ya no coincide con los graph.json (revisión de Ingeniería del 06/12).
 *
 * Escribe `cerebro/mapa-indice/indice.json`, que viaja con el panel (ver
 * next.config.mjs) y lo lee la ruta /api/cerebro/mapa.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { indiceDeGrafos, type NodoGrafo } from "../../src/lib/cerebro/mapa";
import { leerSello } from "../../src/lib/conocimiento/huella-codigo.mjs";

const raiz = process.cwd();
const leer = (ruta: string): NodoGrafo[] => {
  const g = JSON.parse(readFileSync(join(raiz, ruta), "utf8")) as { nodes?: NodoGrafo[] };
  return Array.isArray(g.nodes) ? g.nodes : [];
};

const indice = indiceDeGrafos(leer("cerebro/mapa-codigo/graph.json"), leer("cerebro/mapa-cerebro/graph.json"), new Date().toISOString().slice(0, 10));
const destino = join(raiz, "cerebro/mapa-indice/indice.json");
// Con qué código se hizo el mapa. Sin un sello válido queda sin huella y el panel lo dice.
const sello = leerSello(raiz);
writeFileSync(destino, JSON.stringify({ generado: indice.generado, huella: sello?.huella ?? null, commit: sello?.commit ?? null, entradas: indice.entradas }) + "\n");
console.log(`Índice del mapa: ${indice.entradas.length} entradas → ${destino}`);
