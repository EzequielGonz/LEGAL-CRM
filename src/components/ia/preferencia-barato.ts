"use client";
/**
 * Preferencia del interruptor «Agente barato (Claude Haiku)» de Jarvis (20/12). Apagado por defecto.
 * Se guarda por navegador (localStorage y galleta, así el servidor la lee aunque la pantalla no la mande) y los
 * dos interruptores de Jarvis (/asistente y la hoja flotante) se sincronizan solos. Sin tabla ni migración.
 */
import { useCallback, useEffect, useState } from "react";
import { GALLETA_BARATO, preferenciaBarato, valorGalletaBarato } from "@/lib/jarvis/respaldo";

const EVENTO = "ia-barato-cambio";
const CLAVE = "ia-barato:jarvis";

/** Auditoría ola 1: mismo criterio que el servidor: este navegador y, si no hay valor (o no se puede leer), la galleta. */
export function leerBarato(): boolean {
  if (typeof window === "undefined") return false;
  let local: string | null = null;
  try {
    local = window.localStorage.getItem(CLAVE);
  } catch {
    local = null;
  }
  return preferenciaBarato(local, document.cookie);
}

export function guardarBarato(prendido: boolean) {
  try {
    window.localStorage.setItem(CLAVE, valorGalletaBarato(prendido));
  } catch {
    /* modo privado: queda solo la galleta */
  }
  document.cookie = `${GALLETA_BARATO}=${valorGalletaBarato(prendido)}; path=/; max-age=31536000; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
  window.dispatchEvent(new CustomEvent(EVENTO));
}

/**
 * Para el cuerpo del pedido: siempre explícito (true o false). El servidor respeta el cuerpo antes que la galleta,
 * así lo que dice la pantalla es lo que se usa (antes, apagado no mandaba nada y mandaba la galleta).
 */
export function baratoParaEnviar(): { barato: boolean } {
  return { barato: leerBarato() };
}

export function usePreferenciaBarato(): [boolean, (v: boolean) => void] {
  const [prendido, setPrendido] = useState(false);
  useEffect(() => {
    setPrendido(leerBarato());
    const al = () => setPrendido(leerBarato());
    window.addEventListener(EVENTO, al);
    return () => window.removeEventListener(EVENTO, al);
  }, []);
  const cambiar = useCallback((v: boolean) => {
    guardarBarato(v);
    setPrendido(v);
  }, []);
  return [prendido, cambiar];
}
