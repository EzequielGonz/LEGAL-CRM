"use client";

import { useEffect, useState } from "react";
import { esSlugPerfil, type SlugPerfil } from "@/lib/marca";
import type { MenuPersonal } from "@/lib/personalizacion/menu";
import { CLAVE_MODO, leerModo } from "@/lib/tutorial/reglas";

/**
 * Señales compartidas de la ayuda (B1): abrir la búsqueda, prender o apagar el modo tutorial y pedir
 * el recorrido de la pantalla. Van por eventos de la ventana para que cualquier botón (menú, «Más»,
 * encabezado) las dispare sin conocer a la paleta ni al recorrido.
 */
export const EVENTO_BUSCAR = "panel:buscar";
export const EVENTO_TUTORIAL = "panel:tutorial";
export const EVENTO_RECORRIDO = "panel:recorrido";

export function abrirBuscador() {
  window.dispatchEvent(new CustomEvent(EVENTO_BUSCAR));
}

export function verRecorrido() {
  window.dispatchEvent(new CustomEvent(EVENTO_RECORRIDO));
}

export function modoTutorialActual(): boolean {
  try {
    return leerModo(localStorage.getItem(CLAVE_MODO));
  } catch {
    return false;
  }
}

export function cambiarModoTutorial(prendido: boolean) {
  try {
    if (prendido) localStorage.setItem(CLAVE_MODO, "1");
    else localStorage.removeItem(CLAVE_MODO);
  } catch {
    /* sin almacenamiento: vale para esta visita */
  }
  window.dispatchEvent(new CustomEvent(EVENTO_TUTORIAL, { detail: prendido }));
}

/** Estado del modo tutorial, sincronizado entre los botones y entre pestañas del navegador. */
export function useModoTutorial(): [boolean, (v: boolean) => void] {
  const [modo, setModo] = useState(false);
  useEffect(() => {
    setModo(modoTutorialActual());
    const alCambiar = (e: Event) => setModo(Boolean((e as CustomEvent).detail));
    const alAlmacenar = (e: StorageEvent) => {
      if (e.key === CLAVE_MODO) setModo(leerModo(e.newValue));
    };
    window.addEventListener(EVENTO_TUTORIAL, alCambiar);
    window.addEventListener("storage", alAlmacenar);
    return () => {
      window.removeEventListener(EVENTO_TUTORIAL, alCambiar);
      window.removeEventListener("storage", alAlmacenar);
    };
  }, []);
  return [modo, cambiarModoTutorial];
}

/** Perfil de la pantalla actual: lo marca el marco del perfil (`data-tema`). Fuera de un perfil, null. */
export function perfilDeLaPantalla(): SlugPerfil | null {
  const tema = document.querySelector(".marco-panel[data-tema]")?.getAttribute("data-tema");
  return esSlugPerfil(tema) ? tema : null;
}

/** Menú a medida del perfil de la pantalla (lo deja el marco en `data-menu`). Sin dato, null: el de fábrica. */
export function menuDeLaPantalla(): MenuPersonal | null {
  try {
    return JSON.parse(document.querySelector(".marco-panel[data-menu]")?.getAttribute("data-menu") ?? "null");
  } catch {
    return null;
  }
}

/**
 * 11/12 (Dirección): el atajo de la búsqueda como se ve en el teclado de la persona: «⌘K» en Mac, «Ctrl K» en el
 * resto, y nada en pantallas táctiles sin teclado. Se averigua en el navegador, después de hidratar (en el servidor, «Ctrl K»).
 */
export function useTextoAtajoBuscar(): string {
  const [texto, setTexto] = useState("Ctrl K");
  useEffect(() => {
    // QA B13 (11/12): en un teléfono o una tableta sin teclado el atajo no sirve; no se muestra.
    if (window.matchMedia("(hover: none) and (pointer: coarse)").matches) setTexto("");
    else if (/Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent)) setTexto("⌘K");
  }, []);
  return texto;
}
