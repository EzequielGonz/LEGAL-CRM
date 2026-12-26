"use client";

import { forwardRef, useState } from "react";
import { OrbeVivo } from "@/components/jarvis/jv-orbe-vivo";

/**
 * La entrada a Jarvis, hoy la burbuja. Va aparte para cambiarla cuando el dueño apruebe el diseño nuevo:
 * abrir, lugar y negocio no dependen de cómo se ve.
 */
export const JarvisEntrada = forwardRef<HTMLButtonElement, { avisos: number; hayParte: boolean; alAbrir: () => void; alAcercarse: () => void }>(function JarvisEntrada(
  { avisos, hayParte, alAbrir, alAcercarse },
  ref
) {
  const [encima, setEncima] = useState(false);
  const acercarse = () => {
    alAcercarse();
    setEncima(true);
  };
  const etiqueta = avisos > 0 ? `Abrir Jarvis, ${avisos} ${avisos === 1 ? "cosa espera" : "cosas esperan"} tu OK` : hayParte ? "Abrir Jarvis, hay un parte del día para leer" : "Abrir Jarvis";
  return (
    <button
      ref={ref}
      type="button"
      className="jv-orbe2"
      onClick={alAbrir}
      onPointerEnter={acercarse}
      onPointerLeave={() => setEncima(false)}
      onFocus={acercarse}
      onBlur={() => setEncima(false)}
      onTouchStart={alAcercarse}
      aria-label={etiqueta}
      aria-keyshortcuts="Control+J Meta+J"
      title="Jarvis · Ctrl J"
    >
      <OrbeVivo tamano={68} brillo={encima ? 1 : 0} className="jv-orbe2-lienzo" />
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
