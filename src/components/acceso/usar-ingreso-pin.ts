"use client";

import { useCallback, useRef, useState } from "react";
import { CLAVE_INICIO_VISTO, DESTINO_INICIO } from "@/lib/inicio/politica";

export function limpiarPin(valor: string): string {
  return valor.replace(/\D/g, "").slice(0, 8);
}

export function pinValido(valor: string): boolean {
  return /^(\d{6}|\d{8})$/.test(valor);
}

/** `yaIngreso`: hay una sesión abierta (por ejemplo, al recargar los destinos) y no se vuelve a pedir el PIN. */
export function useIngresoPin(next: string | null, yaIngreso = false) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fallos, setFallos] = useState(0);
  const [cargando, setCargando] = useState(false);
  const [destino, setDestino] = useState<string | null>(yaIngreso ? next ?? DESTINO_INICIO : null);
  const ocupado = useRef(false);

  const actualizarPin = useCallback((valor: string) => {
    if (!ocupado.current) setPin(limpiarPin(valor));
  }, []);

  function avisarError(mensaje: string) {
    setError(mensaje);
    setFallos((cantidad) => cantidad + 1);
    setPin("");
    setCargando(false);
    ocupado.current = false;
  }

  async function enviar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (ocupado.current) return;

    if (!pinValido(pin)) {
      avisarError("El PIN tiene 8 números (o 6, si todavía no lo cambiaste).");
      return;
    }
    ocupado.current = true;
    setCargando(true);
    setError(null);
    try {
      const respuesta = await fetch("/api/acceso/ingresar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin, next }),
      });
      const datos = await respuesta.json().catch(() => ({}));
      if (!respuesta.ok) {
        avisarError(datos.error ?? "No se pudo ingresar.");
        return;
      }
      try { window.sessionStorage.removeItem(CLAVE_INICIO_VISTO); } catch { /* Almacenamiento restringido. */ }
      setPin("");
      setDestino(typeof datos.next === "string" ? datos.next : DESTINO_INICIO);
    } catch {
      avisarError("No hay conexión con el servidor. Probá de nuevo.");
    }
  }

  return { pin, actualizarPin, error, fallos, cargando, destino, enviar };
}

export type IngresoPin = ReturnType<typeof useIngresoPin>;
