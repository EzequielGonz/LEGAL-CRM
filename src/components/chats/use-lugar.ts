"use client";

/**
 * Volver a la lista sin perder el lugar (25/12, plano 04 · 3.4): la posición, por negocio y grupo, y el foco en la
 * fila que se había abierto. Al abrir un chat la lista se vuelve a montar y algunos navegadores pierden la posición
 * cuando se oculta en el celular.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import type { GrupoChats } from "@/lib/chats/tipos";
import type { SlugPerfil } from "@/lib/marca";

export const claveDePosicion = (perfil: SlugPerfil, grupo: GrupoChats) => `chats-posicion:${perfil}:${grupo}`;

/** La posición guardada, solo si es de esta misma lista (mismos filtros y página). Pura. */
export function posicionGuardada(crudo: string | null, lista: string): number {
  try {
    const g = JSON.parse(crudo ?? "null") as { lista?: unknown; y?: unknown } | null;
    return g?.lista === lista && typeof g.y === "number" && g.y > 0 ? g.y : 0;
  } catch {
    return 0;
  }
}

/** La última fila abierta, por negocio. Vive lo que vive la pestaña. */
const abiertas = new Map<SlugPerfil, string>();

export function useLugar({ caja, perfil, grupo, lista, hayFilas, hayChat }: {
  caja: RefObject<HTMLDivElement | null>;
  perfil: SlugPerfil;
  grupo: GrupoChats | null;
  /** Identifica la lista: grupo, filtros y página. */
  lista: string;
  hayFilas: boolean;
  hayChat: boolean;
}): { alDesplazar: () => void; alAbrir: (fila: string) => void } {
  const y = useRef(0);

  useLayoutEffect(() => {
    const el = caja.current;
    if (!el || !grupo || !hayFilas) return;
    const clave = claveDePosicion(perfil, grupo);
    try {
      y.current = posicionGuardada(sessionStorage.getItem(clave), lista);
    } catch {
      y.current = 0;
    }
    el.scrollTop = y.current;
    const guardar = () => {
      try {
        sessionStorage.setItem(clave, JSON.stringify({ lista, y: y.current }));
      } catch {
        /* sin almacenamiento: se vuelve arriba de todo */
      }
    };
    window.addEventListener("pagehide", guardar);
    return () => {
      window.removeEventListener("pagehide", guardar);
      guardar();
    };
  }, [caja, perfil, grupo, lista, hayFilas]);

  useEffect(() => {
    const fila = abiertas.get(perfil);
    if (!hayFilas || !fila) return;
    if (!hayChat) abiertas.delete(perfil);
    // Solo si el foco se perdió al cambiar de pantalla: nunca se lo saca a quien está escribiendo.
    if (document.activeElement && document.activeElement !== document.body) return;
    caja.current?.querySelector<HTMLAnchorElement>(`[data-fila="${CSS.escape(fila)}"] a`)?.focus({ preventScroll: true });
  }, [caja, perfil, hayFilas, hayChat]);

  return {
    alDesplazar: useCallback(() => {
      // Oculta (celular con un chat abierto) no tiene posición: se conserva la última.
      if (caja.current?.clientHeight) y.current = caja.current.scrollTop;
    }, [caja]),
    alAbrir: useCallback((fila: string) => void abiertas.set(perfil, fila), [perfil]),
  };
}
