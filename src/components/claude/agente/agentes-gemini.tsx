"use client";
/**
 * Equipo Gemini dentro de /claude (12/12, pedido del dueño: «sumar Gemini
 * como una segunda agente… que sean varios agentes con un rol específico
 * para ayudarte con tareas de escritura o simplezas»). Vive junto al agente
 * de Claude, en la pantalla de inicio (sin sesión abierta): una tarjeta por
 * rol, un pedido corto y la misma propuesta con botón de siempre.
 *
 * No tiene lógica propia de lectura ni de IA: le manda un mensaje al mismo
 * asistente de Gemini que ya corre en cada perfil (`/api/asistente`, Jarvis),
 * con el rol adelante. Ese asistente decide qué leer del panel y, si hace
 * falta cambiar algo, lo deja como propuesta (`TarjetaPropuesta`, la misma
 * que usa el agente de Claude): nada se ejecuta sin ese botón.
 */
import { useId, useState } from "react";
import { SLUGS_PERFIL, esSlugPerfil, marcaDe, type SlugPerfil } from "@/lib/marca";
import { AGENTES_GEMINI, mensajeAgenteGemini, pedidoCompletoAgenteGemini, type AgenteGemini } from "@/lib/claude/agentes-gemini";
import { TarjetaPropuesta, type Propuesta } from "@/components/asistente/asistente-panel";
import { Markdown } from "../markdown";
import { Icono } from "../iconos";

interface Resultado {
  texto: string;
  propuestas: Propuesta[];
}

export function AgentesGemini({ perfilInicial }: { perfilInicial: string | null }) {
  const [abierto, setAbierto] = useState(false);
  const [agenteId, setAgenteId] = useState<string | null>(null);
  const [perfil, setPerfil] = useState<SlugPerfil | null>(esSlugPerfil(perfilInicial) ? perfilInicial : null);
  const [persona, setPersona] = useState("");
  const [pedido, setPedido] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const idTitulo = useId();
  const idError = useId();

  const agente = AGENTES_GEMINI.find((a) => a.id === agenteId) ?? null;

  function elegir(a: AgenteGemini) {
    setAgenteId(a.id);
    setPersona("");
    setPedido("");
    setError(null);
    setResultado(null);
  }

  function volverALaLista() {
    setAgenteId(null);
    setError(null);
    setResultado(null);
  }

  async function pedirPropuesta(a: AgenteGemini) {
    if (!perfil) {
      setError("Elegí primero un rubro: cada agente trabaja sobre un perfil.");
      return;
    }
    setEnviando(true);
    setError(null);
    setResultado(null);
    try {
      const mensaje = mensajeAgenteGemini(a, pedido, persona);
      const res = await fetch("/api/asistente", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ perfil, mensajes: [{ rol: "usuario", texto: mensaje }] }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error ?? "No se pudo pedir la propuesta.");
      setResultado({ texto: String(data?.texto ?? ""), propuestas: Array.isArray(data?.propuestas) ? data.propuestas : [] });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  const faltaPedido = agente ? !pedidoCompletoAgenteGemini(agente, pedido, persona) : true;

  return (
    <section className="ag-gemini" aria-labelledby={idTitulo}>
      <button type="button" className="ag-gemini-toggle" aria-expanded={abierto} onClick={() => setAbierto((v) => !v)}>
        <Icono nombre="agente" tamano={18} />
        <span id={idTitulo}>Equipo Gemini: tareas rápidas</span>
        <Icono nombre="flecha-abajo" tamano={16} />
      </button>
      {!abierto ? null : (
        <div className="ag-gemini-cuerpo">
          <p className="cl-nota">Redactar, resumir, dar ideas o revisar un texto: Gemini lee lo que necesita del perfil y te deja la propuesta lista, con su botón de confirmar (no envía ni cambia nada solo).</p>
          <label className="ag-gemini-perfil">
            Rubro
            <select className="cl-select" value={perfil ?? ""} onChange={(e) => setPerfil(esSlugPerfil(e.target.value) ? e.target.value : null)}>
              <option value="">Elegí un rubro…</option>
              {SLUGS_PERFIL.map((s) => (
                <option key={s} value={s}>
                  {marcaDe(s).nombre}
                </option>
              ))}
            </select>
          </label>
          {!agente ? (
            <ul className="ag-gemini-grid" aria-label="Agentes Gemini">
              {AGENTES_GEMINI.map((a) => (
                <li key={a.id}>
                  <button type="button" className="ag-gemini-card" onClick={() => elegir(a)}>
                    <span className="ag-gemini-card-nombre">{a.nombre}</span>
                    <span className="ag-gemini-card-rol">{a.rol}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="ag-gemini-form">
              <div className="ag-fila">
                <p className="ag-gemini-card-nombre">{agente.nombre}</p>
                <button type="button" className="cl-mini" onClick={volverALaLista}>
                  Elegir otro
                </button>
              </div>
              <p className="cl-nota">{agente.rol}</p>
              {agente.necesitaPersona && (
                <label className="ag-gemini-campo">
                  A quién (nombre o teléfono)
                  <input type="text" className="cl-input" value={persona} onChange={(e) => setPersona(e.target.value)} placeholder="Ej.: María G. o 11…" maxLength={120} />
                </label>
              )}
              <label className="ag-gemini-campo">
                Pedido{agente.pedidoObligatorio ? "" : " (opcional)"}
                <textarea className="cl-instr" rows={3} value={pedido} onChange={(e) => setPedido(e.target.value)} placeholder={agente.placeholderPedido} maxLength={2000} />
              </label>
              <div className="ag-fila">
                <button type="button" className="cl-boton cl-boton-fuerte" disabled={enviando || !perfil || faltaPedido} onClick={() => void pedirPropuesta(agente)}>
                  {enviando ? "Pensando…" : "Pedirle una propuesta"}
                </button>
              </div>
              {error && (
                <p id={idError} role="alert" className="cl-nota cl-error">
                  {error}
                </p>
              )}
              {resultado && (
                <div className="ag-gemini-resultado">
                  {resultado.texto && <Markdown texto={resultado.texto} />}
                  {resultado.propuestas.map((p) => (
                    <div key={p.id} className="ag-propuesta">
                      <TarjetaPropuesta p={p} alCambiar={(n) => setResultado((r) => (r ? { ...r, propuestas: r.propuestas.map((x) => (x.id === n.id ? n : x)) } : r))} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
