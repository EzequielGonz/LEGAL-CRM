"use client";
/**
 * «Si Gemini falla, seguir con Claude» en la lectura de chats (26/12). Apagado hasta que el dueño lo prenda: gasta del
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
        <span className="icl-rotulo">Si Gemini falla, seguir con Claude</span>
      </button>
      <span id={idNota} className="icl-nota">
        {prendido ? "Prendido: gasta del crédito de Claude, dentro de su tope." : "Apagado: solo lee Gemini."}
      </span>
    </div>
  );
}
