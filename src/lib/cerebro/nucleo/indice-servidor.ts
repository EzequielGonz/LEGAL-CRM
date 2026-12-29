/**
 * Índice del mapa del código (Graphify) para el núcleo del Cerebro · servidor.
 *
 * Viaja con el despliegue (ver next.config) y no cambia mientras dura: se lee una vez y queda en
 * memoria. Acá nunca se guardan pedidos ni resultados por negocio.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { IndiceMapa } from "@/lib/cerebro/mapa";

let indice: IndiceMapa | undefined;

/** El índice del mapa, o null si no está o no se puede leer. */
export function indiceDelProyecto(): IndiceMapa | null {
  if (indice) return indice;
  try {
    const datos = JSON.parse(readFileSync(join(process.cwd(), "cerebro", "mapa-indice", "indice.json"), "utf8")) as Partial<IndiceMapa> | null;
    if (!Array.isArray(datos?.entradas)) return null;
    indice = { generado: typeof datos.generado === "string" ? datos.generado : "", huella: datos.huella ?? null, commit: datos.commit ?? null, entradas: datos.entradas };
    return indice;
  } catch {
    return null;
  }
}
