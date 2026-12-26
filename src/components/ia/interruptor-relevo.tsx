"use client";
/**
 * «Si no puede leer, probar con el más capaz»: si Gemini falla sigue con Claude, en la lectura de chats (26/12). Apagado hasta que el dueño lo prenda: gasta del
 * crédito de Claude, dentro de su tope. Se guarda en este navegador.
 */
import { useEffect, useId, useState } from "react";
import "./interruptor-claude.css";

const CLAVE = "ia-relevo:lectura";

export function leerRelevo(): boolean {
  try {
    return window.localStorage.getItem(CLAVE) === "1";
  } catch {
    return false;
  }
}

export function InterruptorRelevo() {
  const [prendido, setPrendido] = useState(false);
  const idNota = useId();
  useEffect(() => setPrendido(leerRelevo()), []);
  const cambiar = () => {
    try {
      window.localStorage.setItem(CLAVE, prendido ? "0" : "1");
    } catch {
      /* sin almacenamiento no se puede prender: queda en Gemini */
    }
    setPrendido(leerRelevo());
  };
  return (
    <div className={`icl icl-compacto ${prendido ? "icl-on" : ""}`}>
      <button type="button" role="switch" aria-checked={prendido} aria-describedby={idNota} className="icl-switch" onClick={cambiar}>
        <span className="icl-pista" aria-hidden="true">
          <span className="icl-bola" />
        </span>
        <span className="icl-rotulo">Si no puede leer, probar con el más capaz</span>
      </button>
      <span id={idNota} className="icl-nota">
        {prendido ? "Prendido: gasta más, dentro del tope del mes." : "Apagado: no gasta de más."}
      </span>
    </div>
  );
}
