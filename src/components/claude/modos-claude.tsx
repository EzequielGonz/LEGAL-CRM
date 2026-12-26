"use client";
/**
 * SIN USO desde el 11/12 (pedido del dueño: «simplificalo en uno solo»). La
 * pantalla /claude ahora es única, sin pestañas: `chat-claude.tsx` con el agente
 * adentro. Se conserva (nada se borra) por si hay que volver atrás.
 *
 * Pantalla Claude con dos modos (11/12): «Agente» (por defecto: hace cosas,
 * con confirmación antes de lo delicado) y «Chat simple» (el chat de siempre).
 * Recuerda el último modo elegido en este navegador.
 */
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { ChatClaude } from "./chat-claude";
import { AgenteClaude } from "./agente/agente-claude";

type Modo = "agente" | "chat";
const CLAVE = "claude-modo";
const MODOS: { id: Modo; texto: string }[] = [
  { id: "agente", texto: "Agente" },
  { id: "chat", texto: "Chat simple" },
];

export function ModosClaude({ hayClave }: { hayClave: boolean }) {
  const [modo, setModo] = useState<Modo>("agente");
  const pestanas = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    try {
      if (localStorage.getItem(CLAVE) === "chat") setModo("chat");
    } catch {
      /* modo privado */
    }
  }, []);

  function elegir(m: Modo, enfocar = false) {
    setModo(m);
    try {
      localStorage.setItem(CLAVE, m);
    } catch {
      /* modo privado */
    }
    if (enfocar) pestanas.current[MODOS.findIndex((x) => x.id === m)]?.focus();
  }

  function alTeclear(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft" && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const i = MODOS.findIndex((x) => x.id === modo);
    const j = e.key === "Home" ? 0 : e.key === "End" ? MODOS.length - 1 : (i + (e.key === "ArrowRight" ? 1 : MODOS.length - 1)) % MODOS.length;
    elegir(MODOS[j].id, true);
  }

  return (
    <>
      <nav className="cl-arriba" aria-label="Claude">
        <Link href="/perfiles" prefetch={false} className="cl-volver">
          ← Panel
        </Link>
        <span className="cl-marca">Claude</span>
        <div className="ag-modos" role="tablist" aria-label="Modo de Claude" onKeyDown={alTeclear}>
          {MODOS.map((m, i) => (
            <button
              key={m.id}
              ref={(el) => {
                pestanas.current[i] = el;
              }}
              id={`modo-${m.id}`}
              type="button"
              role="tab"
              aria-selected={modo === m.id}
              aria-controls="claude-modo-panel"
              tabIndex={modo === m.id ? 0 : -1}
              className={`ag-modo${modo === m.id ? " ag-modo-activo" : ""}`}
              onClick={() => elegir(m.id)}
            >
              {m.texto}
            </button>
          ))}
        </div>
        <Link href="/claude-code" prefetch={false} className="cl-volver ag-enlace-code">
          Claude Code (anterior)
        </Link>
      </nav>
      <div id="claude-modo-panel" role="tabpanel" aria-labelledby={`modo-${modo}`} className="ag-panel-modo">
        {modo === "agente" ? <AgenteClaude alUsarChatSimple={() => elegir("chat")} /> : <ChatClaude hayClave={hayClave} />}
      </div>
    </>
  );
}
