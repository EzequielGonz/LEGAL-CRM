/**
 * Última lectura buena de cada cifra del panel (25/12, plan páginas 18 y 19). Puro: el reloj y la memoria llegan de afuera.
 *
 * Si una cifra no se puede leer ahora, Jarvis lo dice y muestra la anterior con su hora. Nunca la presenta como de
 * ahora ni la reemplaza por cero. Después de una hora ya no sirve para decidir: queda «no pude leer».
 */
import type { PanelSinIA } from "@/lib/jarvis/sin-ia";

export const CIFRAS_PANEL = ["esperan", "captadosHoy", "captadosSinDerivar"] as const;
export type CifraPanel = (typeof CIFRAS_PANEL)[number];
export const VIEJA_MAXIMA_MS = 60 * 60_000;

export type UltimasLecturas = Partial<Record<CifraPanel, { valor: number; at: number }>>;

const diaAr = (ms: number) => new Date(ms - 3 * 3_600_000).toISOString().slice(0, 10);

/** Suma al panel la hora de lectura y, para lo que falló, el dato anterior. Devuelve también la memoria nueva. Pura. */
export function conUltimaLectura(p: PanelSinIA, memoria: UltimasLecturas, ahora: number): { panel: PanelSinIA; memoria: UltimasLecturas } {
  const nueva: UltimasLecturas = { ...memoria };
  const anteriores: NonNullable<PanelSinIA["anteriores"]> = {};
  for (const c of CIFRAS_PANEL) {
    const v = p[c];
    if (v !== null) nueva[c] = { valor: v, at: ahora };
    else {
      const a = memoria[c];
      // «Captados hoy» de ayer no es un dato viejo: es otro dato.
      if (a && ahora - a.at <= VIEJA_MAXIMA_MS && (c !== "captadosHoy" || diaAr(a.at) === diaAr(ahora))) anteriores[c] = a;
    }
  }
  return { panel: { ...p, leidoAt: ahora, ...(Object.keys(anteriores).length > 0 ? { anteriores } : {}) }, memoria: nueva };
}
