/**
 * Huella de «Antes de lanzar» (25/12, CAMP-10): cambia si cambia la lista, el motivo de alguien o la configuración con
 * la que saldría. No cambia por la hora ni por lo que ya salió hoy. Al lanzar se compara con la que vio la persona: si
 * no coincide, se pide confirmar de nuevo. No lleva datos de nadie.
 */
import { createHash } from "node:crypto";
import type { PreviaDeCampana } from "@/lib/campanas/previa";

export interface ConfiguracionHuella {
  proveedor: string;
  linea: string | null;
  plantillas: string[];
  horario: { desde: number; hasta: number };
  dias: number[] | null;
  topes: (number | null)[];
}

export function huellaDePrevia(previa: Pick<PreviaDeCampana, "grupos">, c: ConfiguracionHuella): string {
  const filas = previa.grupos.flatMap((g) => g.motivos.flatMap((m) => m.filas.map((f) => `${f.id}:${f.base}`))).sort();
  const config = [c.proveedor, c.linea, [...c.plantillas].sort(), c.horario.desde, c.horario.hasta, c.dias ? [...c.dias].sort() : null, c.topes];
  return createHash("sha256").update(JSON.stringify([config, filas])).digest("hex");
}

export function esHuella(v: unknown): v is string {
  return typeof v === "string" && /^[0-9a-f]{64}$/.test(v);
}
