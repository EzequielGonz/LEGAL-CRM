"use client";

import { clasesBoton } from "@/components/premium/boton";
import { useEffect, useState } from "react";

/**
 * Modo oscuro (premium, por defecto) o claro (24/10). Se guarda por
 * dispositivo y se aplica en <html data-modo>. El script de layout.tsx lo
 * pone antes de pintar, así no hay parpadeo.
 */
import { CLAVE_MODO, type Modo } from "@/lib/modo";

export function leerModo(): Modo {
  try {
    return localStorage.getItem(CLAVE_MODO) === "claro" ? "claro" : "oscuro";
  } catch {
    return "oscuro";
  }
}

/** 11/12: aviso para que cada botón «Modo oscuro» se actualice cuando el modo cambia desde otro lado (Ctrl+K). */
export const EVENTO_MODO = "panel:modo";

export function aplicarModo(m: Modo) {
  document.documentElement.dataset.modo = m;
  try {
    localStorage.setItem(CLAVE_MODO, m);
  } catch {
    /* sin almacenamiento: queda para esta visita */
  }
  window.dispatchEvent(new CustomEvent<Modo>(EVENTO_MODO, { detail: m }));
}

export function SelectorModo({ className }: { className?: string }) {
  const [modo, setModo] = useState<Modo>("oscuro");
  useEffect(() => {
    setModo(leerModo());
    // 11/12 (revisión de Dirección, WCAG 4.1.2): si el modo cambia desde Ctrl+K o desde otra pestaña, el botón
    // sigue diciendo la verdad (antes anunciaba «Modo oscuro, presionado» con el panel en claro).
    const alCambiar = (e: Event) => {
      const m = (e as CustomEvent<Modo>).detail;
      setModo(m === "claro" ? "claro" : "oscuro");
    };
    const alAlmacenar = (e: StorageEvent) => {
      if (e.key !== CLAVE_MODO) return;
      const m: Modo = e.newValue === "claro" ? "claro" : "oscuro";
      document.documentElement.dataset.modo = m;
      setModo(m);
    };
    window.addEventListener(EVENTO_MODO, alCambiar);
    window.addEventListener("storage", alAlmacenar);
    return () => {
      window.removeEventListener(EVENTO_MODO, alCambiar);
      window.removeEventListener("storage", alAlmacenar);
    };
  }, []);
  const cambiar = () => {
    const nuevo: Modo = modo === "oscuro" ? "claro" : "oscuro";
    setModo(nuevo);
    aplicarModo(nuevo);
  };
  return (
    <button
      type="button"
      onClick={cambiar}
      className={className ?? `${clasesBoton("fantasma")} w-full`}
      // 15/11: nombre fijo y estado en aria-pressed (antes el nombre cambiaba según el modo).
      aria-pressed={modo === "oscuro"}
    >
      <span className="mr-auto">Modo oscuro</span>
      <span aria-hidden="true">{modo === "oscuro" ? "☀" : "☾"}</span>
    </button>
  );
}
