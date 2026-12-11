"use client";
/**
 * Pantalla Claude en una sola vista (11/12, traspaso p7/interfaz). Pedido del dueño: «un solo
 * botón Claude» y, adentro, una sola pantalla como la app de Claude: conversaciones a la
 * izquierda, una caja y sin pestañas.
 * - Trabaja el agente (hace cosas, con confirmación antes de lo delicado). Si todavía no está
 *   listo, la pantalla cae sola al chat y avisa por qué, sin cambiar la preferencia guardada.
 * - Quién trabaja («Agente» o «Chat») se elige adentro de la caja, al lado del modelo, y se
 *   recuerda en este navegador. Antes eran dos pestañas arriba.
 * - La lista de la izquierda muestra las dos cosas: las sesiones del agente y los chats. Al tocar
 *   una se abre con quien corresponde.
 */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ChatClaude } from "./chat-claude";
import { AgenteClaude } from "./agente/agente-claude";
import { MenuMasClaude } from "./menu-mas-claude";

type Modo = "agente" | "chat";
const CLAVE = "claude-modo";

export function ModosClaude({ hayClave }: { hayClave: boolean }) {
  const [modo, setModo] = useState<Modo>("agente");
  const [agenteNoListo, setAgenteNoListo] = useState(false);
  const [verPreparacion, setVerPreparacion] = useState(false);
  const [chatPedido, setChatPedido] = useState<{ id: string; titulo: string } | null>(null);
  const [sesionPedida, setSesionPedida] = useState<string | null>(null);

  useEffect(() => {
    try {
      if (localStorage.getItem(CLAVE) === "chat") setModo("chat");
    } catch {
      /* modo privado */
    }
  }, []);

  const alSaberSiEstaListo = useCallback((listo: boolean) => setAgenteNoListo(!listo), []);

  /** Elección a mano en la caja: se recuerda en este navegador. */
  function elegir(m: Modo) {
    setModo(m);
    setVerPreparacion(m === "agente" && agenteNoListo);
    setChatPedido(null);
    setSesionPedida(null);
    try {
      localStorage.setItem(CLAVE, m);
    } catch {
      /* modo privado */
    }
  }

  /** Abrir algo de la lista de la izquierda no cambia la preferencia guardada. */
  function abrirChatDeLista(c: { id: string; titulo: string }) {
    setChatPedido(c);
    setSesionPedida(null);
    setVerPreparacion(false);
    setModo("chat");
  }
  function abrirSesionDeLista(id: string) {
    setSesionPedida(id);
    setChatPedido(null);
    setVerPreparacion(true);
    setModo("agente");
  }

  // Si el agente no puede trabajar todavía, se muestra el chat (salvo que pidas ver qué falta).
  const cayoAlChat = modo === "agente" && agenteNoListo && !verPreparacion;
  const muestra: Modo = cayoAlChat ? "chat" : modo;

  const selectorModo = (
    <>
      <label htmlFor="cl-quien" className="sr-only">
        Quién trabaja
      </label>
      <select id="cl-quien" className="cl-select" value={muestra} title="Agente: hace cambios y te pide confirmación antes de lo delicado. Chat: conversa y consulta, sin cambiar nada." onChange={(e) => elegir(e.target.value === "chat" ? "chat" : "agente")}>
        <option value="agente">Agente: hace cambios</option>
        <option value="chat">Chat: conversa</option>
      </select>
    </>
  );

  const avisoAgente = cayoAlChat ? (
    <p className="cl-banda cl-banda-aviso" role="status">
      El agente todavía no está listo, por eso estás en el chat: conversa y consulta el panel, pero no hace cambios.{" "}
      <button type="button" className="cl-mini" onClick={() => setVerPreparacion(true)}>
        Ver qué falta
      </button>
    </p>
  ) : null;

  return (
    <>
      <nav className="cl-arriba" aria-label="Claude">
        <Link href="/perfiles" prefetch={false} className="cl-volver">
          ← Panel
        </Link>
        <span className="cl-marca">Claude</span>
        {/* Un solo botón «Claude»; Claude Code del panel y claude.ai/code van en «⋯». */}
        <MenuMasClaude pantalla="claude" />
      </nav>
      <div className="ag-panel-modo">
        {muestra === "agente" ? (
          <AgenteClaude alUsarChatSimple={() => setVerPreparacion(false)} alSaberSiEstaListo={alSaberSiEstaListo} selectorModo={selectorModo} sesionPedida={sesionPedida} alAbrirChat={abrirChatDeLista} />
        ) : (
          <ChatClaude hayClave={hayClave} selectorModo={selectorModo} avisoAgente={avisoAgente} chatPedido={chatPedido} alAbrirSesion={abrirSesionDeLista} />
        )}
      </div>
    </>
  );
}
