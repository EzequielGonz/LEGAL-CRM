import { GRUPOS_PERSONAS, type GrupoPersonas } from "@/lib/estadisticas-personas-reglas";

/**
 * Grupos de personas que «Hoy» sabe mostrar solos con `?grupo=` (21/12, ola 3). El panel aceptaba el parámetro
 * pero ninguna pantalla armaba ese enlace: ahora cada grupo tiene su «Ver solo este grupo».
 * «Por cerrar» y «No interesados» no van: el primero ya está en «Para decidir» y el segundo es solo una cifra.
 * Pura: se prueba sola. El enlace lleva el perfil, así que nada de un rubro se abre desde otro.
 */
export const GRUPOS_FILTRABLES_HOY = ["pide_persona", "bot_trabado", "se_enfrio"] as const satisfies readonly GrupoPersonas[];

export type GrupoFiltrableHoy = (typeof GRUPOS_FILTRABLES_HOY)[number];

/** ¿El valor de `?grupo=` es uno que «Hoy» sabe mostrar? Cualquier otra cosa se ignora (no rompe la pantalla). */
export function esGrupoFiltrableHoy(grupo: unknown): grupo is GrupoFiltrableHoy {
  return typeof grupo === "string" && (GRUPOS_FILTRABLES_HOY as readonly string[]).includes(grupo);
}

/** Enlace a «Hoy» con solo ese grupo abierto, ya bajando hasta la lista. */
export function enlaceGrupoHoy(slug: string, grupo: GrupoFiltrableHoy): string {
  return `/hoy?perfil=${encodeURIComponent(slug)}&grupo=${grupo}#hoy-lista`;
}

export interface AccesoGrupoHoy {
  clave: GrupoFiltrableHoy;
  titulo: string;
  detalle: string;
  href: string;
  /** Es el grupo que la pantalla tiene abierto ahora. */
  actual: boolean;
}

/** Los accesos «Ver solo este grupo», en el orden de siempre, con el abierto marcado. */
export function accesosGruposHoy(slug: string, abierto?: string | null): AccesoGrupoHoy[] {
  return GRUPOS_FILTRABLES_HOY.map((clave) => {
    const g = GRUPOS_PERSONAS.find((x) => x.clave === clave)!;
    return { clave, titulo: g.titulo, detalle: g.detalle, href: enlaceGrupoHoy(slug, clave), actual: abierto === clave };
  });
}
