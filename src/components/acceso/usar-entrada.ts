"use client";

import { useEffect } from "react";
import { MAXIMO_ENTRADA_MS, esTeclaSaltar } from "@/lib/entrada";

/**
 * Entrada que se ve una vez por sesión (ingreso y Perfiles): la marca como vista en sessionStorage
 * al montar y la corta al terminar (tope de 2 s), con un clic o con una tecla (atributo en <html>).
 */
export function useEntradaUnaVez(clave: string, atributo: string) {
  useEffect(() => {
    const raiz = document.documentElement;
    try {
      sessionStorage.setItem(clave, "1");
    } catch {
      /* sin sessionStorage no se anima: el script de la página ya marcó la entrada como vista */
    }
    const terminar = () => raiz.setAttribute(atributo, "");
    const alTeclear = (e: KeyboardEvent) => {
      if (esTeclaSaltar(e.key)) terminar();
    };
    const reloj = window.setTimeout(terminar, MAXIMO_ENTRADA_MS);
    window.addEventListener("pointerdown", terminar, { once: true });
    window.addEventListener("keydown", alTeclear);
    return () => {
      window.clearTimeout(reloj);
      window.removeEventListener("pointerdown", terminar);
      window.removeEventListener("keydown", alTeclear);
    };
  }, [clave, atributo]);
}
