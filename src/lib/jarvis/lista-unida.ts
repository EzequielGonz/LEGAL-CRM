/**
 * Una sola lista con las charlas de Jarvis, las de Claude y los trabajos de código (plano 02 §3.8). Pura.
 */
import type { SlugPerfil } from "@/lib/marca";

export const ORIGENES = ["jarvis", "claude", "codigo"] as const;
export type OrigenCharla = (typeof ORIGENES)[number];
export const esOrigen = (v: unknown): v is OrigenCharla => (ORIGENES as readonly unknown[]).includes(v);

export interface ItemLista {
  id: string;
  origen: OrigenCharla;
  /** null = «Los cuatro», y todo lo de Claude y de código. */
  perfil: SlugPerfil | null;
  titulo: string;
  actualizada: string;
  fijada: boolean;
  conPedidos: boolean;
  /** La base ya encontró lo buscado en algún mensaje. */
  enElTexto?: boolean;
}

export interface FiltroLista {
  /** El negocio abierto, o null en la pantalla completa sin negocio. */
  perfil: SlugPerfil | null;
  busqueda?: string | null;
  conPedidos?: boolean;
  origen?: OrigenCharla | null;
}

const sinTildes = (t: string) => t.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

/** Fijadas primero y después por fecha. Dentro de un negocio, solo las de Jarvis de ese negocio. */
export function unirLista(listas: readonly (readonly ItemLista[])[], f: FiltroLista): ItemLista[] {
  const busca = sinTildes(f.busqueda?.trim() ?? "");
  return listas
    .flat()
    .filter(
      (i) =>
        (!f.perfil || (i.origen === "jarvis" && i.perfil === f.perfil)) &&
        (!f.origen || i.origen === f.origen) &&
        (!f.conPedidos || i.conPedidos) &&
        (!busca || i.enElTexto || sinTildes(i.titulo).includes(busca))
    )
    .sort((a, b) => Number(b.fijada) - Number(a.fijada) || Date.parse(b.actualizada) - Date.parse(a.actualizada));
}
