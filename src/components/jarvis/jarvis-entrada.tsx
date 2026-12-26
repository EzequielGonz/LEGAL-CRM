"use client";

import { forwardRef } from "react";
import { Lente, useSinRed } from "@/components/jarvis/lente";

/**
 * La entrada a Jarvis: la lente del aparato aprobado (orden 59). Va aparte: abrir, lugar y negocio no dependen de
 * cómo se ve.
 */
export const JarvisEntrada = forwardRef<HTMLButtonElement, { avisos: number; hayParte: boolean; alAbrir: () => void; alAcercarse: () => void }>(function JarvisEntrada(
  { avisos, hayParte, alAbrir, alAcercarse },
  ref
) {
  const sinRed = useSinRed();
  const etiqueta = sinRed ? "Abrir Jarvis, sin conexión" : avisos > 0 ? `Abrir Jarvis, ${avisos} ${avisos === 1 ? "cosa espera" : "cosas esperan"} tu OK` : hayParte ? "Abrir Jarvis, hay un parte del día para leer" : "Abrir Jarvis";
  return (
    <button
      ref={ref}
      type="button"
      className="jv-orbe2"
      onClick={alAbrir}
      onPointerEnter={alAcercarse}
      onFocus={alAcercarse}
      onTouchStart={alAcercarse}
      aria-label={etiqueta}
      aria-keyshortcuts="Control+J Meta+J"
      title="Jarvis · Ctrl J"
    >
      <Lente estado={sinRed ? "sin_conexion" : avisos > 0 ? "espera_ok" : "lista"} />
      {avisos > 0 ? (
        <span className="jv-orbe2-cuenta" aria-hidden="true">
          {avisos > 9 ? "9+" : avisos}
        </span>
      ) : hayParte ? (
        <span className="jv-orbe2-punto" aria-hidden="true" />
      ) : null}
      <span className="jv-orbe2-tip" aria-hidden="true">
        Jarvis <kbd>Ctrl J</kbd>
      </span>
    </button>
  );
});
