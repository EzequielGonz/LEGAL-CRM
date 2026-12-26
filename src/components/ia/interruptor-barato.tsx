"use client";
/**
 * Interruptor «Agente barato (Claude Haiku) para tareas sencillas» (20/12, pedido del dueño). Apagado por defecto.
 * Prendido, las preguntas cortas y sin pedido de cambio de Jarvis las contesta Claude Haiku (con el tope mensual
 * de Claude); lo demás sigue como siempre. Usa los estilos del interruptor «Usar Claude» (44 px, foco visible).
 */
import { useId } from "react";
import { usePreferenciaBarato } from "./preferencia-barato";
import "./interruptor-claude.css";

export function InterruptorBarato({ compacto = false, sencillo = false, className = "" }: { compacto?: boolean; /** Con palabras de persona, sin nombres de modelos. */ sencillo?: boolean; className?: string }) {
  const [prendido, setPrendido] = usePreferenciaBarato();
  const idNota = useId();
  return (
    <div className={`icl ${compacto ? "icl-compacto" : ""} ${prendido ? "icl-on" : ""} ${className}`.trim()}>
      <button
        type="button"
        role="switch"
        aria-checked={prendido}
        aria-describedby={idNota}
        className="icl-switch"
        onClick={() => setPrendido(!prendido)}
        title={sencillo ? undefined : prendido ? "Apagar: las preguntas sencillas vuelven a Gemini" : "Prender: las preguntas sencillas las contesta Claude Haiku"}
      >
        <span className="icl-pista" aria-hidden="true">
          <span className="icl-bola" />
        </span>
        <span className="icl-rotulo">{sencillo ? "Más económico" : "Agente barato (Claude Haiku) para tareas sencillas"}</span>
      </button>
      <span id={idNota} className="icl-nota">
        {sencillo ? "Para las preguntas cortas, que no cambian nada." : prendido ? "Las preguntas cortas y sin pedido de cambio las contesta Haiku, dentro del tope de Claude." : "Apagado: contesta Gemini."}
      </span>
    </div>
  );
}
