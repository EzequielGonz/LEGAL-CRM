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
  /** Dirección real de la sección (primera pestaña). */
  href?: string;
  /** Dirección real de cada pestaña visible, por nombre. */
  hrefs?: Record<string, string>;
}

const APARTE: SeccionVideo[] = [
  { label: "Cerebro", grupo: "aparte", tabs: [], href: "/cerebro" },
  { label: "Oficina", grupo: "aparte", tabs: ["Mesa de entrada", "En marcha", "Para repasar", "Para tu OK", "Cerradas"], href: "/oficina" },
];

export function menuParaVideo(slug: SlugPerfil = "juridico"): SeccionVideo[] {
  const propias = seccionesDePerfil(slug)
    .filter((s) => !s.oculta)
    .map((s) => {
      const tabs = s.tabs.filter((t) => !t.oculto);
      return { label: s.label, grupo: s.grupo, tabs: tabs.map((t) => t.label), href: s.href, hrefs: Object.fromEntries(tabs.map((t) => [t.label, t.href])) };
    });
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

/**
 * Dirección real del panel para una ruta del video («Conversaciones › Activos»):
 * la pestaña si coincide, si no la sección. Solo direcciones internas del panel.
 */
export function hrefDeRuta(ruta: string[] | undefined, slug: SlugPerfil = "juridico"): string | null {
  if (!ruta?.length) return null;
  const menu = menuParaVideo(slug);
  const sec = menu.find((s) => s.label.toLowerCase() === ruta[0].toLowerCase());
  if (!sec) return null;
  const tab = ruta.slice(1).map((r) => r.toLowerCase());
  const hit = Object.entries(sec.hrefs ?? {}).find(([k]) => tab.includes(k.toLowerCase()));
  const href = hit?.[1] ?? sec.href ?? null;
  return href && href.startsWith("/") && !href.startsWith("//") ? href : null;
}
