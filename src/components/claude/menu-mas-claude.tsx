"use client";
/**
 * Menú «⋯» de la barra de Claude (11/12, traspaso p7/interfaz). Pedido del dueño: un solo botón
 * «Claude» en el panel. Los accesos que antes eran botones sueltos («Claude Code» y «Claude Code
 * web») viven acá adentro, sin perder ninguno:
 * - «Claude Code del panel» (/claude-code): cambia el código en una rama y publica con respaldo.
 * - «Abrir en claude.ai/code»: la versión web, en una pestaña nueva.
 * Es un desplegable simple (botón + lista de enlaces): se cierra con Escape, al tocar afuera o al
 * salir con el teclado, y devuelve el foco al botón.
 */
import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";

const CLAUDE_CODE_WEB = "https://claude.ai/code";

export function MenuMasClaude({ pantalla }: { pantalla: "claude" | "claude-code" }) {
  const [abierto, setAbierto] = useState(false);
  const caja = useRef<HTMLDivElement | null>(null);
  const boton = useRef<HTMLButtonElement | null>(null);
  const idLista = useId();

  useEffect(() => {
    if (!abierto) return;
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setAbierto(false);
      boton.current?.focus();
    };
    const alTocar = (e: PointerEvent) => {
      if (!caja.current?.contains(e.target as Node)) setAbierto(false);
    };
    window.addEventListener("keydown", alTeclear);
    window.addEventListener("pointerdown", alTocar);
    return () => {
      window.removeEventListener("keydown", alTeclear);
      window.removeEventListener("pointerdown", alTocar);
    };
  }, [abierto]);

  return (
    <div
      ref={caja}
      className="cl-mas"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setAbierto(false);
      }}
    >
      <button
        ref={boton}
        type="button"
        className="cl-volver cl-mas-boton"
        aria-expanded={abierto}
        aria-controls={idLista}
        aria-label="Más opciones de Claude"
        title="Más opciones"
        onClick={() => setAbierto((v) => !v)}
      >
        <span aria-hidden="true">⋯</span>
      </button>
      <ul id={idLista} className="cl-mas-lista" hidden={!abierto}>
        {pantalla === "claude" ? (
          <li>
            <Link href="/claude-code" prefetch={false} className="cl-mas-item" onClick={() => setAbierto(false)}>
              Claude Code del panel
              <span className="cl-mas-detalle">Cambia el código en una rama y publica con respaldo</span>
            </Link>
          </li>
        ) : (
          <li>
            <Link href="/perfiles" prefetch={false} className="cl-mas-item" onClick={() => setAbierto(false)}>
              Volver al panel
              <span className="cl-mas-detalle">Los cuatro perfiles</span>
            </Link>
          </li>
        )}
        <li>
          <a href={CLAUDE_CODE_WEB} target="_blank" rel="noopener noreferrer" className="cl-mas-item" onClick={() => setAbierto(false)}>
            Abrir en claude.ai/code
            <span className="cl-mas-detalle">
              La versión web, incluida en el plan Max
              <span className="sr-only"> (se abre en una pestaña nueva)</span>
            </span>
          </a>
        </li>
      </ul>
    </div>
  );
}
