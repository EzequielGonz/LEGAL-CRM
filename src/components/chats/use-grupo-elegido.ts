"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { GrupoChats } from "@/lib/chats/tipos";
import { ESPERA_TRAS_TOQUE_MS, puedeEscribirGrupo } from "./estado";

/**
 * Sin grupo en la dirección, el que eligió el servidor (25/12, plano 04 · 3.2). Se usa apenas llega y se escribe en
 * la dirección sin navegar. Escribirla cancela una pantalla en camino (así funciona Next), por eso no se escribe si
 * la persona tocó algo después: su toque gana siempre.
 */
export function useGrupoElegido(consulta: string): { elegido: GrupoChats | null; alElegirGrupo: (grupo: GrupoChats) => void } {
  const [eleccion, setEleccion] = useState<{ consulta: string; grupo: GrupoChats } | null>(null);
  const elegido = eleccion?.consulta === consulta ? eleccion.grupo : null;
  const abierta = useRef(0);
  const toque = useRef<number | null>(null);

  useEffect(() => {
    abierta.current = Date.now();
    // Otra dirección es otra elección: volver a entrar por «Chats» le pregunta de nuevo al servidor.
    setEleccion((e) => (e?.consulta === consulta ? e : null));
  }, [consulta]);

  useEffect(() => {
    const anotar = () => (toque.current = Date.now());
    const eventos = ["click", "keydown", "popstate"] as const;
    for (const e of eventos) window.addEventListener(e, anotar, true);
    return () => eventos.forEach((e) => window.removeEventListener(e, anotar, true));
  }, []);

  useEffect(() => {
    if (!elegido) return;
    let reloj: ReturnType<typeof setTimeout> | undefined;
    const escribir = () => {
      const ahoraMs = Date.now();
      if (!puedeEscribirGrupo({ abiertaMs: abierta.current, toqueMs: toque.current, ahoraMs })) {
        reloj = setTimeout(escribir, ESPERA_TRAS_TOQUE_MS);
        return;
      }
      // Se parte de la dirección de este momento: el chat abierto pudo haberle sacado algo (`panel`).
      const p = new URLSearchParams(window.location.search);
      if (p.get("grupo")) return;
      p.set("grupo", elegido);
      window.history.replaceState(null, "", `${window.location.pathname}?${p}`);
    };
    escribir();
    return () => clearTimeout(reloj);
  }, [elegido]);

  return { elegido, alElegirGrupo: useCallback((grupo: GrupoChats) => setEleccion({ consulta, grupo }), [consulta]) };
}
