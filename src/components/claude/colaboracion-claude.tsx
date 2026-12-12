"use client";

/**
 * Claude y Gemini juntos en el chat (12/12): el selector de modo y, en cada respuesta, quién hizo
 * qué, la propuesta de Gemini («Pensar juntos») y las anotaciones que el dueño confirma.
 * Solo lo necesario: usa las mismas piezas visuales del chat (chips, desplegable, botones).
 */
import { DESCRIPCION_MODO, MODOS_COLABORACION, NOMBRE_MODO, type AccionPropuesta, type Colaboracion, type ModoColaboracion, type PasoColaboracion } from "@/lib/claude/colaboracion";
import { Markdown } from "./markdown";

export function SelectorModo(p: { modo: ModoColaboracion; onCambio: (m: ModoColaboracion) => void; disabled?: boolean }) {
  return (
    <>
      <label htmlFor="cl-modo" className="sr-only">
        Cómo trabajan Claude y Gemini
      </label>
      <select id="cl-modo" className="cl-select" value={p.modo} disabled={p.disabled} title={DESCRIPCION_MODO[p.modo]} aria-describedby="cl-modo-desc" onChange={(e) => p.onCambio(e.target.value as ModoColaboracion)}>
        {MODOS_COLABORACION.map((m) => (
          <option key={m} value={m}>
            {NOMBRE_MODO[m]}
          </option>
        ))}
      </select>
      <span id="cl-modo-desc" className="sr-only">
        {DESCRIPCION_MODO[p.modo]}
      </span>
    </>
  );
}

const NOMBRE_QUIEN: Record<PasoColaboracion["quien"], string> = { claude: "Claude", gemini: "Gemini" };

export function EquipoDelMensaje(p: {
  colaboracion: Colaboracion | null | undefined;
  /** Pasos y propuesta mientras se escribe (antes de que llegue la colaboración guardada). */
  pasosEnVivo?: PasoColaboracion[];
  propuestaEnVivo?: string | null;
  motivo?: string | null;
  trabajando?: boolean;
  onAccion?: (a: AccionPropuesta, decision: "confirmar" | "descartar") => void;
  accionOcupada?: string | null;
}) {
  const c = p.colaboracion;
  const pasos = c?.pasos?.length ? c.pasos : p.pasosEnVivo ?? [];
  const propuesta = c?.propuesta ?? p.propuestaEnVivo ?? null;
  const acciones = c?.acciones ?? [];
  if (!pasos.length && !propuesta && !acciones.length && !p.motivo) return null;
  return (
    <>
      {pasos.length ? (
        <ul className={`cl-consulto cl-equipo ${p.trabajando ? "cl-consultando" : ""}`} aria-label="Quién hizo qué en esta respuesta">
          <li className="cl-consulto-rotulo">Equipo</li>
          {pasos.map((x, i) => (
            <li key={`${x.quien}-${i}`} className="cl-consulto-chip">
              <span className={`cl-quien cl-quien-${x.quien}`}>{NOMBRE_QUIEN[x.quien]}</span> {x.que.charAt(0).toLowerCase() + x.que.slice(1)}
            </li>
          ))}
          {c && c.geminiUsd > 0 ? <li className="cl-consulto-chip">Gemini USD {c.geminiUsd < 0.01 ? "<0,01" : c.geminiUsd.toFixed(2).replace(".", ",")}</li> : null}
        </ul>
      ) : null}
      {!pasos.length && p.motivo ? <p className="cl-nota cl-equipo-motivo">{p.motivo}</p> : null}
      {propuesta ? (
        <details className="cl-pensar cl-propuesta">
          <summary>Propuesta de Gemini (la revisó Claude)</summary>
          <div className="cl-propuesta-texto">
            <Markdown texto={propuesta} />
          </div>
        </details>
      ) : null}
      {acciones.map((a) => (
        <div key={a.id} className="cl-accion-propuesta" role="group" aria-label="Anotación propuesta para el Cerebro">
          <p className="cl-accion-titulo">
            <span className="cl-quien cl-quien-claude">Propone anotar en el Cerebro</span> {a.resumen}
          </p>
          {a.queAprendio ? <p className="cl-nota">Aprendizaje: {a.queAprendio}</p> : null}
          {a.pendiente ? <p className="cl-nota">Pendiente: {a.pendiente}</p> : null}
          {a.estado === "propuesta" && p.onAccion ? (
            <div className="cl-accion-botones">
              <button type="button" className="cl-boton cl-boton-fuerte" disabled={p.accionOcupada === a.id} onClick={() => p.onAccion?.(a, "confirmar")}>
                {p.accionOcupada === a.id ? "Anotando…" : "Anotar"}
              </button>
              <button type="button" className="cl-boton" disabled={p.accionOcupada === a.id} onClick={() => p.onAccion?.(a, "descartar")}>
                Descartar
              </button>
            </div>
          ) : (
            <p className="cl-nota" role="status">
              {a.estado === "hecha" ? "Anotado en el Cerebro." : a.estado === "descartada" ? "Descartado." : "Esperando que termine la respuesta."}
            </p>
          )}
        </div>
      ))}
    </>
  );
}
