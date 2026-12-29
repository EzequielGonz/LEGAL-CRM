/** Lo que se dice al pausar con publicaciones ya mandadas a Metricool (25/12). Puras. */
import type { ResultadoSacar } from "@/lib/redes/pausa";
import { cantidad } from "@/lib/textos/pantalla";

/** Vacío solo si se sabe que no queda ninguna. null = no se pudo contar. */
export function textoQuedanEnMetricool(n: number | null | undefined): string {
  if (n === 0) return "";
  if (typeof n !== "number") return "No se pudo ver cuántas publicaciones ya están en Metricool: esas salen igual. Revisalo allá.";
  return `${cantidad(n, "publicación", "publicaciones")} ya ${n === 1 ? "está" : "están"} en Metricool y ${n === 1 ? "va" : "van"} a salir igual en su fecha.`;
}

export function textoSacadas(r: ResultadoSacar): { ok: boolean; texto: string } {
  const partes: string[] = [];
  if (r.sacadas) partes.push(`${cantidad(r.sacadas, "publicación", "publicaciones")} fuera de Metricool: ${r.sacadas === 1 ? "queda guardada" : "quedan guardadas"} en el panel, sin salir.`);
  if (r.siguen) partes.push(`${r.siguen} no se ${r.siguen === 1 ? "pudo" : "pudieron"} borrar y ${r.siguen === 1 ? "sale" : "salen"} igual: probá de nuevo o borralas en Metricool.`);
  if (r.sinAnotar) partes.push(`${r.sinAnotar} se ${r.sinAnotar === 1 ? "borró" : "borraron"} en Metricool, pero el panel no lo pudo guardar.`);
  if (r.faltan) partes.push(`Faltan ${r.faltan}: tocá de nuevo para seguir.`);
  if (!partes.length) partes.push("No quedaba ninguna en Metricool.");
  return { ok: !r.siguen && !r.sinAnotar && !r.faltan, texto: partes.join(" ") };
}
