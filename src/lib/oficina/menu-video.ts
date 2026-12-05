import { seccionesDePerfil } from "@/lib/menu";
import type { SlugPerfil } from "@/lib/marca";
import { RUBRO_IDS } from "@/lib/rubros";

/**
 * Menú real del panel para el video de la Oficina (05/12): las secciones de
 * la barra y de «Más» con sus pestañas visibles, más Cerebro y la Oficina
 * (que se abren aparte). Sale del mismo armado que usa el menú, así el video
 * nunca muestra secciones inventadas.
 */
export interface SeccionVideo {
  label: string;
  grupo: "trabajo" | "mas" | "aparte";
  tabs: string[];
}

const APARTE: SeccionVideo[] = [
  { label: "Cerebro", grupo: "aparte", tabs: [] },
  { label: "Oficina", grupo: "aparte", tabs: ["Mesa de entrada", "En marcha", "Para repasar", "Para tu OK", "Cerradas"] },
];

export function menuParaVideo(slug: SlugPerfil = "juridico"): SeccionVideo[] {
  const propias = seccionesDePerfil(slug)
    .filter((s) => !s.oculta)
    .map((s) => ({ label: s.label, grupo: s.grupo, tabs: s.tabs.filter((t) => !t.oculto).map((t) => t.label) }));
  return [...propias, ...APARTE];
}

/** Perfil de la tarea según su rubro; sin rubro (todo el panel), Jurídico. */
export function slugDeTarea(rubroId: string | null | undefined): SlugPerfil {
  const hit = (Object.entries(RUBRO_IDS) as [SlugPerfil, string][]).find(([, id]) => id === rubroId);
  return hit ? hit[0] : "juridico";
}

/** Nombres de las secciones, para validar que la ruta del video arranque en una real. */
export function seccionesValidas(menu: SeccionVideo[] = menuParaVideo()): string[] {
  return [...menu.map((s) => s.label), "Más"];
}
