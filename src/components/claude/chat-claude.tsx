"use client";
/**
 * Pantalla Claude (11/12, ORDENES 19): un chat como claude.ai, en el tema oscuro
 * del panel. Lista de chats (nuevo, renombrar, archivar; nunca borrar), la
 * charla en el centro con respuestas en streaming y Markdown, y abajo la caja
 * con modelo (de la API de modelos), esfuerzo, detener y copiar.
 * Celular primero: una columna y la lista en un panel que se abre.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { ESFUERZOS, NOMBRE_ESFUERZO, type Esfuerzo } from "@/lib/claude/modelos";
import { usdCorto } from "@/lib/claude/precios";
import { leerEstadoClaude, type EstadoClaude } from "@/components/ia/preferencia-claude";
import { Markdown } from "./markdown";

interface Chat {
  id: string;
  titulo: string;
  modelo: string | null;
  esfuerzo: Esfuerzo | null;
  archivado_at: string | null;
  updated_at: string;
}
interface Mensaje {
  id: string;
  rol: "usuario" | "claude";
  texto: string;
  pensamiento?: string;
  estado: "ok" | "cortado" | "error" | "escribiendo";
  modelo?: string | null;
  aviso?: string | null;
  costoUsd?: number;
}

const PREF = "claude-chat:pref";
let _n = 0;
const idLocal = () => `local-${Date.now()}-${++_n}`;

function nombreModelo(estado: EstadoClaude | null, id: string | null | undefined) {
  return estado?.modelos.find((m) => m.id === id)?.nombre ?? null;
}

export function ChatClaude({ hayClave }: { hayClave: boolean }) {
  const [estado, setEstado] = useState<EstadoClaude | null>(null);
  const [chats, setChats] = useState<Chat[]>([]);
  const [verArchivados, setVerArchivados] = useState(false);
  const [avisoLista, setAvisoLista] = useState<string | null>(null);
  const [chatId, setChatId] = useState<string | null>(null);
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [texto, setTexto] = useState("");
  const [modelo, setModelo] = useState<string>("");
  const [esfuerzo, setEsfuerzo] = useState<Esfuerzo | "">("");
  const [generando, setGenerando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [panelAbierto, setPanelAbierto] = useState(false);
  const [renombrando, setRenombrando] = useState<string | null>(null);
  const [nombreNuevo, setNombreNuevo] = useState("");
  const [copiado, setCopiado] = useState<string | null>(null);
  const corte = useRef<AbortController | null>(null);
  const fin = useRef<HTMLDivElement | null>(null);
  const entrada = useRef<HTMLTextAreaElement | null>(null);
  const botonPanel = useRef<HTMLButtonElement | null>(null);

  // Modelos, esfuerzo guardado y tope del mes.
  useEffect(() => {
    void leerEstadoClaude().then((e) => {
      setEstado(e);
      let guardado: { modelo?: string; esfuerzo?: string } = {};
      try {
        guardado = JSON.parse(localStorage.getItem(PREF) ?? "{}") ?? {};
      } catch {
        /* nada guardado */
      }
      const m = e.modelos.find((x) => x.id === guardado.modelo)?.id ?? e.predeterminado ?? e.modelos[0]?.id ?? "";
      setModelo(m);
      setEsfuerzo((ESFUERZOS as readonly string[]).includes(guardado.esfuerzo ?? "") ? (guardado.esfuerzo as Esfuerzo) : "");
    });
  }, []);

  useEffect(() => {
    if (!modelo) return;
    try {
      localStorage.setItem(PREF, JSON.stringify({ modelo, esfuerzo }));
    } catch {
      /* modo privado */
    }
  }, [modelo, esfuerzo]);

  const cargarChats = useCallback(async (archivados: boolean) => {
    const r = await fetch(`/api/claude/chats${archivados ? "?archivados=1" : ""}`, { cache: "no-store" }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (!r || !r.ok) {
      setAvisoLista(d?.error ?? "No pude leer los chats.");
      return;
    }
    setAvisoLista(d?.aviso ?? null);
    setChats(Array.isArray(d?.chats) ? d.chats : []);
  }, []);

  useEffect(() => {
    void cargarChats(verArchivados);
  }, [verArchivados, cargarChats]);

  useEffect(() => {
    fin.current?.scrollIntoView({ block: "end" });
  }, [mensajes]);

  // Panel de chats en el celular: Escape lo cierra y el foco vuelve al botón.
  useEffect(() => {
    if (!panelAbierto) return;
    const al = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPanelAbierto(false);
        botonPanel.current?.focus();
      }
    };
    window.addEventListener("keydown", al);
    return () => window.removeEventListener("keydown", al);
  }, [panelAbierto]);

  const modeloActual = estado?.modelos.find((m) => m.id === modelo) ?? null;
  const esfuerzosModelo = modeloActual?.esfuerzos ?? [];
  const bloqueado = !hayClave || !estado?.hayClave || !!estado?.presupuesto?.bloquea || !modeloActual;

  async function abrirChat(c: Chat) {
    if (generando) return;
    setPanelAbierto(false);
    setError(null);
    setChatId(c.id);
    setMensajes([]);
    const r = await fetch(`/api/claude/chats/${c.id}`, { cache: "no-store" }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (!r || !r.ok) return setError(d?.error ?? "No pude abrir el chat.");
    setMensajes(((d.mensajes ?? []) as any[]).map((m) => ({ id: m.id, rol: m.rol, texto: m.texto, estado: m.estado, modelo: m.modelo, costoUsd: m.costo_usd })));
    if (c.modelo && estado?.modelos.some((m) => m.id === c.modelo)) setModelo(c.modelo);
    if (c.esfuerzo) setEsfuerzo(c.esfuerzo);
  }

  function chatNuevo() {
    if (generando) return;
    setChatId(null);
    setMensajes([]);
    setError(null);
    setPanelAbierto(false);
    window.setTimeout(() => entrada.current?.focus(), 0);
  }

  async function guardarNombre(id: string) {
    const titulo = nombreNuevo.trim();
    setRenombrando(null);
    if (!titulo) return;
    const r = await fetch(`/api/claude/chats/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ titulo }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (!r || !r.ok) return setError(d?.error ?? "No pude cambiar el nombre.");
    setChats((cs) => cs.map((c) => (c.id === id ? { ...c, titulo: d.chat.titulo } : c)));
  }

  async function archivar(id: string, archivar: boolean) {
    const r = await fetch(`/api/claude/chats/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ archivar }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (!r || !r.ok) return setError(d?.error ?? "No pude guardar el cambio.");
    setChats((cs) => cs.filter((c) => c.id !== id));
    if (archivar && chatId === id) chatNuevo();
  }

  async function enviar() {
    const limpio = texto.trim();
    if (!limpio || generando || bloqueado) return;
    setError(null);
    setTexto("");
    const idRespuesta = idLocal();
    setMensajes((ms) => [...ms, { id: idLocal(), rol: "usuario", texto: limpio, estado: "ok" }, { id: idRespuesta, rol: "claude", texto: "", pensamiento: "", estado: "escribiendo", modelo }]);
    setGenerando(true);
    const ctrl = new AbortController();
    corte.current = ctrl;
    const cambiar = (f: (m: Mensaje) => Mensaje) => setMensajes((ms) => ms.map((m) => (m.id === idRespuesta ? f(m) : m)));
    let chatDelPedido = chatId;
    try {
      const r = await fetch("/api/claude/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ chatId, texto: limpio, modelo, esfuerzo: esfuerzo || null }),
        signal: ctrl.signal,
      });
      if (!r.ok || !r.body) {
        const d = await r.json().catch(() => ({}));
        throw new Error(d?.error ?? "Claude no pudo responder.");
      }
      const lector = r.body.getReader();
      const dec = new TextDecoder();
      let resto = "";
      for (;;) {
        const { value, done } = await lector.read();
        if (done) break;
        resto += dec.decode(value, { stream: true });
        const lineas = resto.split("\n");
        resto = lineas.pop() ?? "";
        for (const l of lineas) {
          if (!l.trim()) continue;
          const ev = JSON.parse(l);
          if (ev.tipo === "inicio") {
            if (!chatDelPedido) {
              chatDelPedido = ev.chatId;
              setChatId(ev.chatId);
              void cargarChats(false);
              setVerArchivados(false);
            }
            if (ev.aviso) cambiar((m) => ({ ...m, aviso: ev.aviso }));
          } else if (ev.tipo === "pensando") cambiar((m) => ({ ...m, pensamiento: (m.pensamiento ?? "") + ev.texto }));
          else if (ev.tipo === "texto") cambiar((m) => ({ ...m, texto: m.texto + ev.texto }));
          else if (ev.tipo === "fin") cambiar((m) => ({ ...m, estado: ev.estado === "cortado" ? "cortado" : "ok", aviso: ev.aviso ?? m.aviso ?? null, costoUsd: ev.costoUsd, texto: m.texto || ev.aviso || "" }));
          else if (ev.tipo === "error") cambiar((m) => ({ ...m, estado: "error", texto: m.texto, aviso: ev.mensaje }));
        }
      }
      void leerEstadoClaude(true).then(setEstado);
    } catch (e) {
      if ((e as Error).name === "AbortError") cambiar((m) => ({ ...m, estado: "cortado" }));
      else {
        cambiar((m) => ({ ...m, estado: "error", aviso: (e as Error).message }));
      }
    } finally {
      setGenerando(false);
      corte.current = null;
      setMensajes((ms) => ms.map((m) => (m.id === idRespuesta && m.estado === "escribiendo" ? { ...m, estado: "cortado" } : m)));
    }
  }

  function copiar(m: Mensaje) {
    void navigator.clipboard?.writeText(m.texto).then(() => {
      setCopiado(m.id);
      window.setTimeout(() => setCopiado(null), 1600);
    });
  }

  const p = estado?.presupuesto ?? null;
  const tituloActual = chats.find((c) => c.id === chatId)?.titulo ?? (chatId ? "Chat" : "Chat nuevo");

  return (
    <div className="cl">
      <aside id="cl-chats" className={`cl-lado ${panelAbierto ? "cl-lado-abierto" : ""}`} aria-label="Chats de Claude">
        <div className="cl-lado-cab">
          <button type="button" className="cl-boton cl-boton-fuerte" onClick={chatNuevo}>
            + Chat nuevo
          </button>
          <button type="button" className="cl-boton cl-solo-celu" onClick={() => setPanelAbierto(false)} aria-label="Cerrar la lista de chats">
            Cerrar
          </button>
        </div>
        <div className="cl-pestanas" role="group" aria-label="Qué chats ver">
          <button type="button" className="cl-pestana" aria-pressed={!verArchivados} onClick={() => setVerArchivados(false)}>
            Activos
          </button>
          <button type="button" className="cl-pestana" aria-pressed={verArchivados} onClick={() => setVerArchivados(true)}>
            Archivados
          </button>
        </div>
        {avisoLista ? <p className="cl-nota cl-aviso">{avisoLista}</p> : null}
        <ul className="cl-lista">
          {chats.length === 0 && !avisoLista ? <li className="cl-nota">{verArchivados ? "No hay chats archivados." : "Todavía no hay chats."}</li> : null}
          {chats.map((c) => (
            <li key={c.id} className={`cl-item ${c.id === chatId ? "cl-item-activo" : ""}`}>
              {renombrando === c.id ? (
                <form
                  className="cl-renombrar"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void guardarNombre(c.id);
                  }}
                >
                  <label className="sr-only" htmlFor={`nombre-${c.id}`}>
                    Nombre del chat
                  </label>
                  <input id={`nombre-${c.id}`} className="cl-input" value={nombreNuevo} maxLength={80} autoFocus onChange={(e) => setNombreNuevo(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setRenombrando(null)} />
                  <button type="submit" className="cl-mini">
                    Guardar
                  </button>
                </form>
              ) : (
                <>
                  <button type="button" className="cl-item-abrir" onClick={() => void abrirChat(c)} aria-current={c.id === chatId ? "true" : undefined}>
                    {c.titulo}
                  </button>
                  <span className="cl-item-acciones">
                    {!verArchivados ? (
                      <button
                        type="button"
                        className="cl-mini"
                        onClick={() => {
                          setRenombrando(c.id);
                          setNombreNuevo(c.titulo);
                        }}
                        aria-label={`Renombrar «${c.titulo}»`}
                      >
                        Renombrar
                      </button>
                    ) : null}
                    <button type="button" className="cl-mini" onClick={() => void archivar(c.id, !verArchivados)} aria-label={`${verArchivados ? "Restaurar" : "Archivar"} «${c.titulo}»`}>
                      {verArchivados ? "Restaurar" : "Archivar"}
                    </button>
                  </span>
                </>
              )}
            </li>
          ))}
        </ul>
        {p ? (
          <p className={`cl-nota cl-gasto ${p.estado === "aviso" ? "cl-aviso" : p.bloquea ? "cl-error" : ""}`}>
            {p.medido ? `Este mes: ${usdCorto(p.mesUsd)} de USD ${p.mensualUsd} (${String(p.porcentajeMes).replace(".", ",")} %).` : p.motivo}
            {p.medido && p.estado === "aviso" ? " Pasó el 80 %." : ""}
            {p.medido && p.bloquea ? " Tope alcanzado: Claude queda en pausa." : ""}
          </p>
        ) : null}
      </aside>
      {panelAbierto ? <button type="button" className="cl-velo" aria-label="Cerrar la lista de chats" onClick={() => setPanelAbierto(false)} /> : null}

      <section className="cl-centro" aria-labelledby="cl-titulo">
        <header className="cl-cab">
          <button ref={botonPanel} type="button" className="cl-boton cl-solo-celu" aria-expanded={panelAbierto} aria-controls="cl-chats" onClick={() => setPanelAbierto(true)}>
            Chats
          </button>
          <h1 id="cl-titulo" className="cl-titulo">
            {tituloActual}
          </h1>
          <button type="button" className="cl-boton cl-solo-celu" onClick={chatNuevo} aria-label="Chat nuevo">
            +
          </button>
        </header>

        {!hayClave || (estado && !estado.hayClave) ? (
          <p className="cl-banda cl-banda-aviso" role="alert">
            Falta cargar la clave de Claude en Vercel (variable ANTHROPIC_API_KEY). La cargan los dueños; mientras tanto podés ver los chats guardados.
          </p>
        ) : estado?.aviso ? (
          <p className="cl-banda cl-banda-aviso" role="alert">
            {estado.aviso}
          </p>
        ) : p?.bloquea ? (
          <p className="cl-banda cl-banda-error" role="alert">
            Claude está en pausa: {p.motivo}
          </p>
        ) : null}

        <div className="cl-charla" aria-live="polite" aria-busy={generando}>
          {mensajes.length === 0 ? (
            <div className="cl-vacio">
              <p className="cl-vacio-titulo">¿En qué te ayudo?</p>
              <p className="cl-nota">Es un chat aparte de Jarvis: no ve el panel. Elegí modelo y esfuerzo abajo.</p>
            </div>
          ) : null}
          {mensajes.map((m) =>
            m.rol === "usuario" ? (
              <div key={m.id} className="cl-msj cl-msj-usuario">
                <p className="sr-only">Vos:</p>
                <div className="cl-burbuja">{m.texto}</div>
              </div>
            ) : (
              <article key={m.id} className="cl-msj cl-msj-claude">
                <p className="sr-only">Claude:</p>
                {m.pensamiento ? (
                  <details className="cl-pensar" open={m.estado === "escribiendo" && !m.texto}>
                    <summary>{m.estado === "escribiendo" && !m.texto ? "Pensando…" : "Lo que pensó"}</summary>
                    <div className="cl-pensar-texto">{m.pensamiento}</div>
                  </details>
                ) : m.estado === "escribiendo" && !m.texto ? (
                  <p className="cl-nota" role="status">
                    Escribiendo…
                  </p>
                ) : null}
                {m.texto ? <Markdown texto={m.texto} /> : null}
                {m.aviso ? <p className={`cl-nota ${m.estado === "error" ? "cl-error" : "cl-aviso"}`}>{m.aviso}</p> : null}
                {m.estado !== "escribiendo" ? (
                  <div className="cl-msj-pie">
                    {m.texto ? (
                      <button type="button" className="cl-mini" onClick={() => copiar(m)}>
                        {copiado === m.id ? "Copiado" : "Copiar"}
                      </button>
                    ) : null}
                    {m.estado === "cortado" ? <span className="cl-nota">Detenida</span> : null}
                    <span className="cl-nota">
                      {nombreModelo(estado, m.modelo) ?? ""}
                      {typeof m.costoUsd === "number" && m.costoUsd > 0 ? ` · ${usdCorto(m.costoUsd)}` : ""}
                    </span>
                  </div>
                ) : null}
              </article>
            )
          )}
          {error ? (
            <p className="cl-nota cl-error" role="alert">
              {error}
            </p>
          ) : null}
          <div ref={fin} />
        </div>

        <form
          className="cl-caja"
          onSubmit={(e) => {
            e.preventDefault();
            void enviar();
          }}
        >
          <label htmlFor="cl-texto" className="sr-only">
            Mensaje para Claude
          </label>
          <textarea
            id="cl-texto"
            ref={entrada}
            className="cl-texto"
            rows={1}
            value={texto}
            placeholder={bloqueado ? "Claude no está disponible ahora" : "Escribile a Claude"}
            disabled={bloqueado}
            onChange={(e) => {
              setTexto(e.target.value);
              e.target.style.height = "auto";
              e.target.style.height = `${Math.min(e.target.scrollHeight, 320)}px`;
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void enviar();
              }
            }}
          />
          <div className="cl-caja-pie">
            <span className="cl-selectores">
              <label htmlFor="cl-modelo" className="sr-only">
                Modelo
              </label>
              <select id="cl-modelo" className="cl-select" value={modelo} disabled={!estado?.modelos.length || generando} onChange={(e) => setModelo(e.target.value)}>
                {!estado ? <option value="">Cargando modelos…</option> : null}
                {estado && estado.modelos.length === 0 ? <option value="">Sin modelos</option> : null}
                {estado?.modelos.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nombre}
                  </option>
                ))}
              </select>
              {esfuerzosModelo.length > 0 ? (
                <>
                  <label htmlFor="cl-esfuerzo" className="sr-only">
                    Esfuerzo
                  </label>
                  <select id="cl-esfuerzo" className="cl-select" value={esfuerzo && esfuerzosModelo.includes(esfuerzo) ? esfuerzo : ""} disabled={generando} onChange={(e) => setEsfuerzo((e.target.value || "") as Esfuerzo | "")}>
                    <option value="">Esfuerzo automático</option>
                    {ESFUERZOS.filter((x) => esfuerzosModelo.includes(x)).map((x) => (
                      <option key={x} value={x}>
                        Esfuerzo {NOMBRE_ESFUERZO[x].toLowerCase()}
                      </option>
                    ))}
                  </select>
                </>
              ) : null}
            </span>
            {generando ? (
              <button type="button" className="cl-boton cl-boton-parar" onClick={() => corte.current?.abort()}>
                Detener
              </button>
            ) : (
              <button type="submit" className="cl-boton cl-boton-fuerte" disabled={bloqueado || !texto.trim()}>
                Enviar
              </button>
            )}
          </div>
          {modeloActual ? (
            <p className="cl-nota cl-precio">
              {modeloActual.nombre}: USD {String(modeloActual.precioEntradaMillon).replace(".", ",")} por millón de tokens de entrada y USD {String(modeloActual.precioSalidaMillon).replace(".", ",")} de salida{modeloActual.precioEstimado ? " (estimado)" : ""}.
            </p>
          ) : null}
        </form>
      </section>
    </div>
  );
}
