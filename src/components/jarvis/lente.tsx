"use client";

import { useSyncExternalStore } from "react";
import "./jarvis-aparato.css";

export type EstadoLente = "lista" | "leyendo" | "espera_ok" | "sin_conexion";

/**
 * La cara de Jarvis: una lente con aro de bronce. El color y la luz cuentan en qué está; con «reducir movimiento»
 * queda quieta y el estado se ve igual. Es decorativa: lo que pasa se dice siempre con texto al lado.
 */
export function Lente({ estado = "lista", className = "" }: { estado?: EstadoLente; className?: string }) {
  return <span aria-hidden="true" data-estado={estado} className={`ja-lente ${className}`.trim()} />;
}

const escuchar = (avisar: () => void) => {
  window.addEventListener("online", avisar);
  window.addEventListener("offline", avisar);
  return () => {
    window.removeEventListener("online", avisar);
    window.removeEventListener("offline", avisar);
  };
};

/** El navegador se quedó sin red. */
export const useSinRed = () => useSyncExternalStore(escuchar, () => !navigator.onLine, () => false);
