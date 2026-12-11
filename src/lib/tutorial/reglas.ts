/**
 * Reglas puras del modo tutorial (B1). Sin navegador: reciben lo que leen los componentes y devuelven qué
 * mostrar. Las prueba tests/unitarias/menus-paleta-tutorial.test.ts.
 */
import { NOMBRE_PANTALLA, PASOS, type PantallaTutorial, type PasoTutorial } from "@/lib/tutorial/pasos";

/** Claves del navegador (localStorage). Se recuerda por navegador, no por usuario. */
export const CLAVE_MODO = "panel-tutorial";
export const CLAVE_VISTOS = "panel-tutorial-vistos";

/** Qué pantalla del recorrido corresponde a una dirección. null: esa pantalla no tiene recorrido. */
export function pantallaTutorialDeRuta(pathname: string, hash = ""): PantallaTutorial | null {
  const p = (pathname.split("?")[0] || "/").replace(/\/+$/, "") || "/";
  const sinPerfil = p.replace(/^\/panel\/[a-z0-9_-]+/, "") || "/";
  if (p === "/cerebro") return hash.replace(/^#/, "") === "mapa" ? "mapa" : "cerebro";
  if (p.startsWith("/oficina")) return "oficina";
  if (p === "/asistente") return "jarvis";
  if (p.startsWith("/bandeja")) return "bandeja";
  if (sinPerfil === "/hoy" || sinPerfil === "/inicio") return "hoy";
  if (sinPerfil.startsWith("/contactos/captados")) return "captados";
  if (/^\/(prospectos|ficha)\/[^/]+$/.test(sinPerfil)) return "ficha";
  if (sinPerfil === "/conversaciones" || sinPerfil.startsWith("/inbox") || sinPerfil.startsWith("/chats")) return "chats";
  if (sinPerfil.startsWith("/campanas")) return "campanas";
  if (sinPerfil.startsWith("/agentes")) return "bot";
  return null;
}

export function pasosDe(pantalla: PantallaTutorial | null): PasoTutorial[] {
  return pantalla ? PASOS[pantalla] : [];
}

/** Índice del paso siguiente o anterior, sin salirse. */
export function moverPaso(actual: number, total: number, direccion: 1 | -1): number {
  if (total <= 0) return 0;
  return Math.min(Math.max(actual + direccion, 0), total - 1);
}

export function textoProgreso(indice: number, total: number): string {
  return `Paso ${indice + 1} de ${total}`;
}

export function tituloRecorrido(pantalla: PantallaTutorial): string {
  return `Recorrido: ${NOMBRE_PANTALLA[pantalla]}`;
}

/** Lo guardado en el navegador puede venir roto o de otra versión: siempre devuelve algo válido. */
export function leerModo(valor: string | null | undefined): boolean {
  return valor === "1";
}

export function leerVistos(valor: string | null | undefined): PantallaTutorial[] {
  try {
    const lista = JSON.parse(valor ?? "[]");
    if (!Array.isArray(lista)) return [];
    return lista.filter((x): x is PantallaTutorial => typeof x === "string" && x in PASOS);
  } catch {
    return [];
  }
}

export function marcarVisto(vistos: PantallaTutorial[], pantalla: PantallaTutorial): PantallaTutorial[] {
  return vistos.includes(pantalla) ? vistos : [...vistos, pantalla];
}

/** ¿Arranca solo el recorrido al entrar? Solo con el modo prendido, en una pantalla con pasos y que no se vio. */
export function debeArrancar(modo: boolean, vistos: PantallaTutorial[], pantalla: PantallaTutorial | null): boolean {
  return modo && pantalla !== null && pasosDe(pantalla).length > 0 && !vistos.includes(pantalla);
}

/** Primer selector de la lista que encuentra algo (la búsqueda real la hace el componente). */
export function primerSelector(donde: string[], existe: (selector: string) => boolean): string | null {
  for (const s of donde) {
    try {
      if (existe(s)) return s;
    } catch {
      /* selector inválido: se salta */
    }
  }
  return null;
}
