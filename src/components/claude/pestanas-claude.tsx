"use client";
/**
 * Pestañas de /claude (12/12): los chats y las sesiones abiertos, como un navegador, con cierre y estado. En el celular
 * pasan a un selector. «Inicio» es siempre la primera. Nunca borra nada: cerrar una pestaña solo la saca de la barra.
 */
import type { KeyboardEvent } from "react";

export type EstadoPestana = "trabajando" | "espera" | "listo";
export interface Pestana {
  clave: string;
  tipo: "chat" | "agente";
  titulo: string;
  estado: EstadoPestana;
}

const TEXTO_ESTADO: Record<EstadoPestana, string> = { trabajando: "trabajando", espera: "espera tu permiso", listo: "listo" };

export function PestanasClaude({ pestanas, activa, alElegir, alCerrar }: { pestanas: Pestana[]; activa: string | null; alElegir: (clave: string | null) => void; alCerrar: (clave: string) => void }) {
  function teclas(e: KeyboardEvent<HTMLUListElement>) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const botones = Array.from(e.currentTarget.querySelectorAll<HTMLElement>("button[data-pestana]"));
    const i = botones.indexOf(document.activeElement as HTMLElement);
    if (i < 0) return;
    e.preventDefault();
    botones[(i + (e.key === "ArrowRight" ? 1 : botones.length - 1)) % botones.length]?.focus();
  }

  return (
    <nav className="cl-pest" aria-label="Conversaciones abiertas">
      <ul className="cl-pest-lista" onKeyDown={teclas}>
        <li className={`cl-pest-item${activa === null ? " cl-pest-activa" : ""}`}>
          <button type="button" data-pestana className="cl-pest-abrir" aria-current={activa === null ? "page" : undefined} onClick={() => alElegir(null)}>
            Inicio
          </button>
        </li>
        {pestanas.map((p) => (
          <li key={p.clave} className={`cl-pest-item${activa === p.clave ? " cl-pest-activa" : ""}`}>
            <button type="button" data-pestana className="cl-pest-abrir" aria-current={activa === p.clave ? "page" : undefined} onClick={() => alElegir(p.clave)}>
              <span className={`cl-pest-punto cl-pest-${p.estado}`} aria-hidden="true" />
              <span className="cl-pest-titulo">{p.titulo}</span>
              <span className="sr-only">
                {" "}
                ({p.tipo === "agente" ? "agente" : "chat"}, {TEXTO_ESTADO[p.estado]})
              </span>
            </button>
            <button type="button" className="cl-pest-cerrar" aria-label={`Cerrar la pestaña «${p.titulo}»`} onClick={() => alCerrar(p.clave)}>
              <span aria-hidden="true">×</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="cl-pest-celu">
        <label htmlFor="cl-pest-select" className="sr-only">
          Conversación abierta
        </label>
        <select id="cl-pest-select" className="cl-select" value={activa ?? ""} onChange={(e) => alElegir(e.target.value || null)}>
          <option value="">Inicio</option>
          {pestanas.map((p) => (
            <option key={p.clave} value={p.clave}>
              {p.titulo} ({TEXTO_ESTADO[p.estado]})
            </option>
          ))}
        </select>
      </div>
    </nav>
  );
}
