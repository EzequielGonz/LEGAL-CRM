"use client";

import { useEffect, useRef } from "react";
import { EntradaIngreso } from "./entrada-ingreso";
import { PinLoginForm } from "./pin-login-form";
import { usarIngresoPin } from "./usar-ingreso-pin";

export function IngresoPin({ configured, next }: { configured: boolean; next: string | null }) {
  const ingreso = usarIngresoPin(next);
  const campo = useRef<HTMLInputElement>(null);
  const { destino } = ingreso;

  useEffect(() => {
    if (destino === null) return;
    const quieto = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Navegación completa para que el servidor lea la cookie recién emitida.
    const salida = window.setTimeout(() => window.location.assign(destino), quieto ? 0 : 480);
    return () => window.clearTimeout(salida);
  }, [destino]);

  return (
    <EntradaIngreso>
      <PinLoginForm configured={configured} ingreso={ingreso} campo={campo} />
    </EntradaIngreso>
  );
}
