import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { IndiceMapa } from "@/lib/cerebro/mapa";

// Inmutable durante el despliegue. Nunca se guardan aquí preguntas ni resultados por negocio.
let indice: IndiceMapa | undefined;
export function indiceDelProyecto(): IndiceMapa | null {
  if (indice) return indice;
  try {
    const datos = JSON.parse(readFileSync(join(process.cwd(), "cerebro", "mapa-indice", "indice.json"), "utf8"));
    if (!Array.isArray(datos?.entradas)) return null;
    indice = datos as IndiceMapa;
    return indice;
  } catch {
    return null;
  }
}
