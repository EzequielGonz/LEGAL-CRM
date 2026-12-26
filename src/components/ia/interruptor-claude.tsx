"use client";
/**
 * Interruptor «Usar Claude» (11/12, ORDENES 19). Uno solo para todo el panel:
 * Jarvis (/asistente y la hoja flotante), la Oficina y el Cerebro. Prendido,
 * esa función usa Claude con el modelo y el esfuerzo elegidos (o los del último
 * uso); apagado, todo igual que hoy (Gemini). Guardado por navegador y ámbito.
 *
 * Uso: <InterruptorClaude ambito="jarvis" /> y, al pedir, `motor: motorParaEnviar("jarvis")`
 * en el cuerpo (o nada: el servidor lee la galleta del ámbito).
 */
import { useId } from "react";
import type { AmbitoIA } from "@/lib/ia/eleccion";
import { ESFUERZOS, NOMBRE_ESFUERZO, type Esfuerzo } from "@/lib/claude/modelos";
import { useEstadoClaude, usePreferenciaClaude } from "./preferencia-claude";
import "./interruptor-claude.css";

export function InterruptorClaude({ ambito, compacto = false, sencillo = false, ayuda, className = "" }: { ambito: AmbitoIA; compacto?: boolean; /** Con palabras de persona, sin nombres de modelos. */ sencillo?: boolean; ayuda?: string; className?: string }) {
  const [pref, setPref] = usePreferenciaClaude(ambito);
  const prendido = pref.usar === "claude";
  const [estado] = useEstadoClaude(prendido);
  const id = useId();
  const modelos = estado?.modelos ?? [];
  const modeloId = pref.modelo && modelos.some((m) => m.id === pref.modelo) ? pref.modelo : estado?.predeterminado ?? "";
  const modelo = modelos.find((m) => m.id === modeloId) ?? null;
  const esfuerzos = modelo?.esfuerzos ?? [];
  const esfuerzo = pref.esfuerzo && esfuerzos.includes(pref.esfuerzo) ? pref.esfuerzo : "";
  const aviso = prendido ? (estado && !estado.hayClave ? estado.aviso ?? "Falta cargar la clave de Claude en Vercel." : estado?.presupuesto?.bloquea ? `Claude en pausa: ${estado.presupuesto.motivo}` : estado?.aviso ?? null) : null;

  return (
    <div className={`icl ${compacto ? "icl-compacto" : ""} ${prendido ? "icl-on" : ""} ${className}`.trim()}>
      <button
        type="button"
        role="switch"
        aria-checked={prendido}
        className="icl-switch"
        onClick={() => setPref({ ...pref, usar: prendido ? "gemini" : "claude" })}
        title={sencillo ? undefined : prendido ? "Apagar: vuelve a responder Gemini" : "Prender: responde Claude"}
      >
        <span className="icl-pista" aria-hidden="true">
          <span className="icl-bola" />
        </span>
        <span className="icl-rotulo">{sencillo ? "Más capaz, gasta más" : "Usar Claude"}</span>
      </button>
      {!sencillo && prendido && estado?.hayClave && modelos.length > 0 ? (
        <span className="icl-opciones">
          <label className="sr-only" htmlFor={`${id}-m`}>
            Modelo de Claude
          </label>
          <select id={`${id}-m`} className="icl-select" value={modeloId} onChange={(e) => setPref({ ...pref, modelo: e.target.value || null })}>
            {modelos.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nombre}
              </option>
            ))}
          </select>
          {esfuerzos.length > 0 ? (
            <>
              <label className="sr-only" htmlFor={`${id}-e`}>
                Esfuerzo
              </label>
              <select id={`${id}-e`} className="icl-select" value={esfuerzo} onChange={(e) => setPref({ ...pref, esfuerzo: (e.target.value || null) as Esfuerzo | null })}>
                <option value="">Esfuerzo automático</option>
                {ESFUERZOS.filter((x) => esfuerzos.includes(x)).map((x) => (
                  <option key={x} value={x}>
                    Esfuerzo {NOMBRE_ESFUERZO[x].toLowerCase()}
                  </option>
                ))}
              </select>
            </>
          ) : null}
        </span>
      ) : null}
      {prendido && !estado ? <span className="icl-nota" role="status">{sencillo ? "Fijándome si está disponible…" : "Consultando Claude…"}</span> : null}
      {aviso ? (
        <span className="icl-nota icl-aviso" role="status">
          {sencillo ? "Ahora no está disponible: contesta el de siempre." : `${aviso} Mientras tanto responde Gemini.`}
        </span>
      ) : prendido && ayuda ? (
        <span className="icl-nota">{ayuda}</span>
      ) : null}
    </div>
  );
}
