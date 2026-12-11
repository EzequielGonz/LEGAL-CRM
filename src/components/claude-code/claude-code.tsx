"use client";
/**
 * Pantalla Claude Code (11/12, ORDENES 20): el agente programador dentro del
 * panel. A la izquierda las sesiones (cada una es una rama nueva del repo), en
 * el centro la charla con el agente en streaming (con las herramientas que va
 * usando) y a la derecha «Cambios» con el diff de cada archivo, «Publicar» y
 * «Descartar». Celular primero: una columna, sesiones en un panel que se abre
 * y un selector Charla / Cambios.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { ESFUERZOS, NOMBRE_ESFUERZO, type Esfuerzo } from "@/lib/claude/modelos";
import { usdCorto } from "@/lib/claude/precios";
import { leerEstadoClaude, type EstadoClaude } from "@/components/ia/preferencia-claude";
import { Markdown } from "@/components/claude/markdown";
// TODO(coordinador): enchufar el bloque «Uso» del otro agente cuando exista src/components/claude/uso-claude.tsx.
// import { UsoClaude } from "@/components/claude/uso-claude";
import { PanelCambios } from "./panel-cambios";

type EstadoSesion = "activa" | "publicada" | "archivada";
interface Sesion {
  id: string;
  titulo: string;
  rama: string;
  modelo: string | null;
  esfuerzo: Esfuerzo | null;
  estado: EstadoSesion;
  archivado_at: string | null;
  updated_at: string;
}
interface Herramienta {
  id: string;
  nombre: string;
  resumen: string;
  estado: "corriendo" | "ok" | "falla";
  detalle?: string;
}
interface Mensaje {
  id: string;
  rol: "usuario" | "claude";
  texto: string;
  pensamiento?: string;
  herramientas: Herramienta[];
  estado: "ok" | "cortado" | "error" | "escribiendo";
  modelo?: string | null;
  aviso?: string | null;
  costoUsd?: number;
}

const PREF = "claude-code:pref";
let _n = 0;
const idLocal = () => `local-${Date.now()}-${++_n}`;

export function ClaudeCode({ hayClave, hayToken }: { hayClave: boolean; hayToken: boolean }) {
  const [estado, setEstado] = useState<EstadoClaude | null>(null);
  const [sesiones, setSesiones] = useState<Sesion[]>([]);
  const [verArchivadas, setVerArchivadas] = useState(false);
  const [avisoLista, setAvisoLista] = useState<string | null>(null);
  const [sesion, setSesion] = useState<Sesion | null>(null);
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [texto, setTexto] = useState("");
  const [modelo, setModelo] = useState("");
  const [esfuerzo, setEsfuerzo] = useState<Esfuerzo | "">("");
  const [generando, setGenerando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [panelAbierto, setPanelAbierto] = useState(false);
  const [vista, setVista] = useState<"charla" | "cambios">("charla");
  const [versionCambios, setVersionCambios] = useState(0);
  const [vueltas, setVueltas] = useState(0);
  const corte = useRef<AbortController | null>(null);
  const fin = useRef<HTMLDivElement | null>(null);
  const entrada = useRef<HTMLTextAreaElement | null>(null);
  const botonPanel = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    void leerEstadoClaude().then((e) => {
      setEstado(e);
      let guardado: { modelo?: string; esfuerzo?: string } = {};
      try {
        guardado = JSON.parse(localStorage.getItem(PREF) ?? "{}") ?? {};
      } catch {
        /* nada guardado */
      }
      setModelo(e.modelos.find((x) => x.id === guardado.modelo)?.id ?? e.predeterminado ?? e.modelos[0]?.id ?? "");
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

  const cargarSesiones = useCallback(async (archivadas: boolean) => {
    const r = await fetch(`/api/claude-code/sesiones${archivadas ? "?archivadas=1" : ""}`, { cache: "no-store" }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (!r || !r.ok) {
      setAvisoLista(d?.error ?? "No pude leer las sesiones.");
      return;
    }
    setAvisoLista(d?.aviso ?? null);
    setSesiones(Array.isArray(d?.sesiones) ? d.sesiones : []);
  }, []);

  useEffect(() => {
    void cargarSesiones(verArchivadas);
  }, [verArchivadas, cargarSesiones]);

  useEffect(() => {
    fin.current?.scrollIntoView({ block: "end" });
  }, [mensajes]);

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
  const sesionCerrada = !!sesion && (sesion.estado !== "activa" || !!sesion.archivado_at);
  const bloqueado = !hayClave || !hayToken || !estado?.hayClave || !!estado?.presupuesto?.bloquea || !modeloActual || sesionCerrada;

  async function abrirSesion(s: Sesion) {
    if (generando) return;
    setPanelAbierto(false);
    setError(null);
    setSesion(s);
    setMensajes([]);
    setVista("charla");
    const r = await fetch(`/api/claude-code/sesiones/${s.id}`, { cache: "no-store" }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (!r || !r.ok) return setError(d?.error ?? "No pude abrir la sesión.");
    setSesion(d.sesion);
    setMensajes(
      ((d.mensajes ?? []) as any[]).map((m) => ({
        id: m.id,
        rol: m.rol,
        texto: m.texto,
        estado: m.estado,
        modelo: m.modelo,
        costoUsd: m.costo_usd,
        herramientas: (Array.isArray(m.herramientas) ? m.herramientas : []).map((h: any, k: number) => ({ id: `${m.id}-${k}`, nombre: h.nombre, resumen: h.resumen, estado: h.ok ? "ok" : "falla" })),
      }))
    );
    if (s.modelo && estado?.modelos.some((m) => m.id === s.modelo)) setModelo(s.modelo);
    if (s.esfuerzo) setEsfuerzo(s.esfuerzo);
    setVersionCambios((v) => v + 1);
  }

  function sesionNueva() {
    if (generando) return;
    setSesion(null);
    setMensajes([]);
    setError(null);
    setPanelAbierto(false);
    setVista("charla");
    window.setTimeout(() => entrada.current?.focus(), 0);
  }

  async function restaurar(id: string) {
    const r = await fetch(`/api/claude-code/sesiones/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ archivar: false }) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (!r || !r.ok) return setError(d?.error ?? "No pude restaurar la sesión.");
    setSesiones((ss) => ss.filter((s) => s.id !== id));
  }

  async function enviar() {
    const limpio = texto.trim();
    if (!limpio || generando || bloqueado) return;
    setError(null);
    setTexto("");
    if (entrada.current) entrada.current.style.height = "auto";
    const idRespuesta = idLocal();
    setMensajes((ms) => [...ms, { id: idLocal(), rol: "usuario", texto: limpio, estado: "ok", herramientas: [] }, { id: idRespuesta, rol: "claude", texto: "", pensamiento: "", herramientas: [], estado: "escribiendo", modelo }]);
    setGenerando(true);
    const ctrl = new AbortController();
    corte.current = ctrl;
    const cambiar = (f: (m: Mensaje) => Mensaje) => setMensajes((ms) => ms.map((m) => (m.id === idRespuesta ? f(m) : m)));
    let sesionDelPedido = sesion?.id ?? null;
    try {
      const r = await fetch("/api/claude-code/mensaje", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sesionId: sesionDelPedido, texto: limpio, modelo, esfuerzo: esfuerzo || null }),
        signal: ctrl.signal,
      });
      if (!r.ok || !r.body) {
        const d = await r.json().catch(() => ({}));
        throw new Error(d?.error ?? "Claude Code no pudo responder.");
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
            if (!sesionDelPedido) {
              sesionDelPedido = ev.sesionId;
              setSesion({ id: ev.sesionId, titulo: ev.titulo, rama: ev.rama, modelo: ev.modelo, esfuerzo: ev.esfuerzo, estado: "activa", archivado_at: null, updated_at: new Date().toISOString() });
              setVerArchivadas(false);
              void cargarSesiones(false);
              setVersionCambios((v) => v + 1);
            }
            if (ev.aviso) cambiar((m) => ({ ...m, aviso: ev.aviso }));
          } else if (ev.tipo === "pensando") cambiar((m) => ({ ...m, pensamiento: (m.pensamiento ?? "") + ev.texto }));
          else if (ev.tipo === "texto") cambiar((m) => ({ ...m, texto: m.texto + ev.texto }));
          else if (ev.tipo === "herramienta") cambiar((m) => ({ ...m, herramientas: [...m.herramientas, { id: ev.id, nombre: ev.nombre, resumen: ev.resumen, estado: "corriendo" }] }));
          else if (ev.tipo === "resultado") cambiar((m) => ({ ...m, herramientas: m.herramientas.map((h) => (h.id === ev.id ? { ...h, estado: ev.ok ? "ok" : "falla", detalle: ev.resumen } : h)) }));
          else if (ev.tipo === "cambios") setVersionCambios((v) => v + 1);
          else if (ev.tipo === "fin") cambiar((m) => ({ ...m, estado: ev.estado === "cortado" ? "cortado" : "ok", aviso: ev.aviso ?? m.aviso ?? null, costoUsd: ev.costoUsd }));
          else if (ev.tipo === "error") cambiar((m) => ({ ...m, estado: "error", aviso: ev.mensaje }));
        }
      }
      void leerEstadoClaude(true).then(setEstado);
    } catch (e) {
      if ((e as Error).name === "AbortError") cambiar((m) => ({ ...m, estado: "cortado" }));
      else cambiar((m) => ({ ...m, estado: "error", aviso: (e as Error).message }));
    } finally {
      setGenerando(false);
      corte.current = null;
      setVueltas((n) => n + 1);
      setVersionCambios((v) => v + 1);
      setMensajes((ms) => ms.map((m) => (m.id === idRespuesta && m.estado === "escribiendo" ? { ...m, estado: "cortado" } : m)));
    }
  }

  const p = estado?.presupuesto ?? null;
  const tituloActual = sesion?.titulo ?? "Sesión nueva";

  return (
    <div className={`cl cc ${vista === "cambios" ? "cc-ver-cambios" : ""}`}>
      <aside id="cc-sesiones" className={`cl-lado ${panelAbierto ? "cl-lado-abierto" : ""}`} aria-label="Sesiones de Claude Code">
        <div className="cl-lado-cab">
          <button type="button" className="cl-boton cl-boton-fuerte" onClick={sesionNueva}>
            + Sesión nueva
          </button>
          <button type="button" className="cl-boton cl-solo-celu" onClick={() => setPanelAbierto(false)} aria-label="Cerrar la lista de sesiones">
            Cerrar
          </button>
        </div>
        <div className="cl-pestanas" role="group" aria-label="Qué sesiones ver">
          <button type="button" className="cl-pestana" aria-pressed={!verArchivadas} onClick={() => setVerArchivadas(false)}>
            Activas
          </button>
          <button type="button" className="cl-pestana" aria-pressed={verArchivadas} onClick={() => setVerArchivadas(true)}>
            Descartadas
          </button>
        </div>
        {avisoLista ? <p className="cl-nota cl-aviso">{avisoLista}</p> : null}
        <ul className="cl-lista">
          {sesiones.length === 0 && !avisoLista ? <li className="cl-nota">{verArchivadas ? "No hay sesiones descartadas." : "Todavía no hay sesiones."}</li> : null}
          {sesiones.map((s) => (
            <li key={s.id} className={`cl-item ${s.id === sesion?.id ? "cl-item-activo" : ""}`}>
              <button type="button" className="cl-item-abrir cc-item-abrir" onClick={() => void abrirSesion(s)} aria-current={s.id === sesion?.id ? "true" : undefined}>
                <span className="cc-item-titulo">{s.titulo}</span>
                <span className="cc-item-rama">
                  {s.estado === "publicada" ? "Publicada · " : ""}
                  {s.rama}
                </span>
              </button>
              {verArchivadas ? (
                <span className="cl-item-acciones">
                  <button type="button" className="cl-mini" onClick={() => void restaurar(s.id)} aria-label={`Restaurar «${s.titulo}»`}>
                    Restaurar
                  </button>
                </span>
              ) : null}
            </li>
          ))}
        </ul>
        {/* Lugar del bloque «Uso» (gasto de la API del panel vs USD 100, organización y plan Max). `vueltas` cambia después de cada mensaje. */}
        <div className="cc-uso" data-vueltas={vueltas}>
          {/* <UsoClaude /> */}
        </div>
      </aside>
      {panelAbierto ? <button type="button" className="cl-velo" aria-label="Cerrar la lista de sesiones" onClick={() => setPanelAbierto(false)} /> : null}

      <section className="cl-centro cc-centro" aria-labelledby="cc-titulo">
        <header className="cl-cab">
          <button ref={botonPanel} type="button" className="cl-boton cl-solo-celu" aria-expanded={panelAbierto} aria-controls="cc-sesiones" onClick={() => setPanelAbierto(true)}>
            Sesiones
          </button>
          <h1 id="cc-titulo" className="cl-titulo">
            {tituloActual}
            {sesion ? <span className="cc-titulo-rama">{sesion.rama}</span> : null}
          </h1>
          <button type="button" className="cl-boton cl-solo-celu" onClick={sesionNueva} aria-label="Sesión nueva">
            +
          </button>
        </header>
        <div className="cl-pestanas cc-selector" role="group" aria-label="Qué ver">
          <button type="button" className="cl-pestana" aria-pressed={vista === "charla"} onClick={() => setVista("charla")}>
            Charla
          </button>
          <button type="button" className="cl-pestana" aria-pressed={vista === "cambios"} onClick={() => setVista("cambios")}>
            Cambios
          </button>
        </div>

        {!hayClave || (estado && !estado.hayClave) ? (
          <p className="cl-banda cl-banda-aviso" role="alert">
            Falta cargar la clave de Claude en Vercel (ANTHROPIC_API_KEY). La cargan los dueños.
          </p>
        ) : !hayToken ? (
          <p className="cl-banda cl-banda-aviso" role="alert">
            Falta cargar el token de GitHub del panel en Vercel (GITHUB_TOKEN_PANEL). Lo cargan los dueños; mientras tanto podés ver las sesiones guardadas.
          </p>
        ) : estado?.aviso ? (
          <p className="cl-banda cl-banda-aviso" role="alert">
            {estado.aviso}
          </p>
        ) : p?.bloquea ? (
          <p className="cl-banda cl-banda-error" role="alert">
            Claude está en pausa: {p.motivo}
          </p>
        ) : sesionCerrada ? (
          <p className="cl-banda cl-banda-aviso" role="status">
            {sesion?.estado === "publicada" ? "Esta sesión ya se publicó en main. Abrí una sesión nueva para seguir." : "Esta sesión está descartada. Restaurala desde «Descartadas» para seguir."}
          </p>
        ) : null}

        <div className="cl-charla" aria-live="polite" aria-busy={generando}>
          {mensajes.length === 0 ? (
            <div className="cl-vacio">
              <p className="cl-vacio-titulo">¿Qué cambiamos en el panel?</p>
              <p className="cl-nota">Cada sesión trabaja en una rama nueva del repo, nunca en main. Ves cada cambio en «Cambios» y lo llevás a main con «Publicar».</p>
              <p className="cl-nota">No toca la base de producción, las variables de Vercel ni las claves: eso lo hacen los dueños.</p>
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
                <p className="sr-only">Claude Code:</p>
                {m.pensamiento ? (
                  <details className="cl-pensar" open={m.estado === "escribiendo" && !m.texto && m.herramientas.length === 0}>
                    <summary>{m.estado === "escribiendo" && !m.texto ? "Pensando…" : "Lo que pensó"}</summary>
                    <div className="cl-pensar-texto">{m.pensamiento}</div>
                  </details>
                ) : m.estado === "escribiendo" && !m.texto && m.herramientas.length === 0 ? (
                  <p className="cl-nota" role="status">
                    Trabajando…
                  </p>
                ) : null}
                {m.herramientas.length > 0 ? (
                  <ul className="cc-herr" aria-label="Lo que hizo">
                    {m.herramientas.map((h) => (
                      <li key={h.id} className={`cc-herr-item cc-herr-${h.estado}`}>
                        <span className="cc-herr-punto" aria-hidden="true" />
                        <span className="sr-only">{h.estado === "corriendo" ? "En curso: " : h.estado === "ok" ? "Hecho: " : "Falló: "}</span>
                        <span className="cc-herr-texto">
                          {h.resumen}
                          {h.detalle ? <span className="cc-herr-detalle"> — {h.detalle}</span> : null}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {m.texto ? <Markdown texto={m.texto} /> : null}
                {m.aviso ? <p className={`cl-nota ${m.estado === "error" ? "cl-error" : "cl-aviso"}`}>{m.aviso}</p> : null}
                {m.estado !== "escribiendo" ? (
                  <div className="cl-msj-pie">
                    {m.estado === "cortado" ? <span className="cl-nota">Detenido</span> : null}
                    <span className="cl-nota">
                      {estado?.modelos.find((x) => x.id === m.modelo)?.nombre ?? ""}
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
          <label htmlFor="cc-texto" className="sr-only">
            Pedido para Claude Code
          </label>
          <textarea
            id="cc-texto"
            ref={entrada}
            className="cl-texto"
            rows={1}
            value={texto}
            placeholder={bloqueado ? "Claude Code no está disponible ahora" : "Pedile un cambio al panel"}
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
              <label htmlFor="cc-modelo" className="sr-only">
                Modelo
              </label>
              <select id="cc-modelo" className="cl-select" value={modelo} disabled={!estado?.modelos.length || generando} onChange={(e) => setModelo(e.target.value)}>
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
                  <label htmlFor="cc-esfuerzo" className="sr-only">
                    Esfuerzo
                  </label>
                  <select id="cc-esfuerzo" className="cl-select" value={esfuerzo && esfuerzosModelo.includes(esfuerzo) ? esfuerzo : ""} disabled={generando} onChange={(e) => setEsfuerzo((e.target.value || "") as Esfuerzo | "")}>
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
        </form>
      </section>

      <aside className="cc-cambios" aria-label="Cambios de la sesión">
        <PanelCambios
          sesionId={sesion?.id ?? null}
          estadoSesion={sesion ? (sesion.archivado_at && sesion.estado === "activa" ? "archivada" : sesion.estado) : null}
          version={versionCambios}
          ocupado={generando}
          onPublicada={() => {
            setSesion((s) => (s ? { ...s, estado: "publicada" } : s));
            void cargarSesiones(false);
          }}
          onDescartada={() => {
            void cargarSesiones(false);
            sesionNueva();
          }}
        />
      </aside>
    </div>
  );
}
