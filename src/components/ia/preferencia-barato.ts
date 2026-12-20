"use client";
/**
 * Preferencia del interruptor «Agente barato (Claude Haiku)» de Jarvis (20/12). Apagado por defecto.
 * Se guarda por navegador (localStorage y galleta, así el servidor la lee aunque la pantalla no la mande) y los
 * dos interruptores de Jarvis (/asistente y la hoja flotante) se sincronizan solos. Sin tabla ni migración.
 */
import { useCallback, useEffect, useState } from "react";
import { GALLETA_BARATO, valorGalletaBarato } from "@/lib/jarvis/respaldo";

const EVENTO = "ia-barato-cambio";
const CLAVE = "ia-barato:jarvis";

export function leerBarato(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(CLAVE) === "1";
  } catch {
    return false;
  }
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

/** Para el cuerpo del pedido: `barato: true` solo si está prendido. */
export function baratoParaEnviar(): { barato: true } | Record<string, never> {
  return leerBarato() ? { barato: true } : {};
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
