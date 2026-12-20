"use client";

import { useEffect } from "react";
import { enfocarCampo } from "@/components/nivel/nivel";

/**
 * Los enlaces internos (#fallas, #salud-en-orden) pueden apuntar a algo dentro de «Ver más» (plegado) o de
 * Avanzado: al tocarlos, o al llegar con el ancla en la dirección, se abre lo que haga falta y se lleva el foco.
 * No dibuja nada.
 */
export function AbrirAncla() {
  useEffect(() => {
    const ir = (ancla: string) => {
      const id = decodeURIComponent(ancla.replace(/^#/, ""));
      if (id) enfocarCampo(id);
    };
    const alTocar = (e: MouseEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      const a = (e.target as Element | null)?.closest?.("a[href^='#']");
      const href = a?.getAttribute("href");
      if (href && href.length > 1) window.setTimeout(() => ir(href), 0);
    };
    if (window.location.hash.length > 1) ir(window.location.hash);
    document.addEventListener("click", alTocar);
    return () => document.removeEventListener("click", alTocar);
  }, []);
  return null;
}
