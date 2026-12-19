"use client";

/**
 * La Oficina como edificio (11/12): un piso por área, con el Director arriba, ascensor, escalera y
 * mensajeros que llevan las carpetas a «Para tu OK».
 *
 * Todo lo que se lee y se toca está en HTML: el directorio de pisos (botones, teclado), el detalle
 * del piso con sus agentes y el panel de entregas. La escena 3D es una vista más, perezosa: se pide
 * después de pintar la página y, si el equipo no puede, queda el corte dibujado en CSS, que es la
 * misma información. Con «reducir movimiento» la escena queda quieta.
 *
 * Reemplaza a `OficinaVisual` (las mismas props) y suma `empresa`, el estado que va a dar el motor.
 */
import type { EstadoEmpresa as EstadoMotor } from "@/lib/oficina/empresa/tipos";
import { estadoEdificioDesdeMotor } from "@/lib/oficina/edificio-motor";
import dynamic from "next/dynamic";
import { Component, useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import type { Area, TareaOficina } from "@/lib/oficina/reglas";
import { actividadReciente, rotuloParaTuOk, separarParaTuOk } from "@/lib/oficina/panel";
import {
  COLOR_ESTADO_AGENTE,
  ETIQUETA_ESTADO_AGENTE,
  ORDEN_ESTADOS,
  agentesDePiso,
  areaDePiso,
  estadoEmpresaDesdeTareas,
  fraseDePiso,
  pisoDeArea,
  resumenDe,
  usd,
  type AgenteEmpresa,
  type EstadoEmpresa,
  type GastoEmpresa,
  type PisoEmpresa,
} from "@/lib/oficina/edificio-datos";
import { movimientoDeTecla, numeroPiso, ordenPisos, siguientePiso } from "@/lib/oficina/edificio-pisos";
import { cargarConReintento, clasificarGPU, elegirModoInicial, type CalidadEscena } from "@/lib/oficina/capacidad";
import { SUGERENCIAS, enlaceJarvis, type Pregunta } from "@/lib/oficina/recorrido";
import { canalDelEdificio, respuestaDelEdificio } from "@/lib/oficina/chat-edificio";

export interface ResultadoEnvio {
  ok: boolean;
  texto: string;
}

const Escena3D = dynamic(() => cargarConReintento(() => import("@/components/oficina/edificio-pisos-3d")), { ssr: false, loading: () => null });

type Fase3D = "esperando" | "cargando" | "lista" | "sin_webgl" | "fallo";

class BarreraEscena extends Component<{ alFallar: () => void; children: ReactNode }, { error: boolean }> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  componentDidCatch() {
    this.props.alFallar();
  }
  render() {
    return this.state.error ? null : this.props.children;
  }
}

function detectarWebGL(): { ok: boolean; renderer: string | null } {
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2");
    if (!gl) return { ok: false, renderer: null };
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? "") || null;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return { ok: true, renderer };
  } catch {
    return { ok: false, renderer: null };
  }
}

function hace(iso: string): string {
  const min = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (!Number.isFinite(min)) return "";
  if (min < 1) return "recién";
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  return `hace ${Math.round(h / 24)} d`;
}

function useQuietoDelSistema(): boolean {
  const [quieto, setQuieto] = useState(false);
  useEffect(() => {
    const m = window.matchMedia("(prefers-reduced-motion: reduce)");
    const cambiar = () => setQuieto(m.matches);
    cambiar();
    m.addEventListener("change", cambiar);
    return () => m.removeEventListener("change", cambiar);
  }, []);
  return quieto;
}

export function EdificioOficina({
  tareas,
  sector = null,
  empresa: empresaMotor = null,
  motor = null,
  gasto = null,
  renderEnMarcha,
  renderAprobar,
  renderFormulario,
  alMandarAAgente,
}: {
  tareas: TareaOficina[];
  /** Piso que se abre al cargar (viene de `?sector=`). */
  sector?: Area | null;
  /** Estado del motor (`estadoEmpresa()`); mientras no exista, se arma con las tareas. */
  empresa?: EstadoEmpresa | null;
  /** Estado del motor de la empresa (`estadoEmpresa()`): si trabaja, la escena muestra a sus agentes. */
  motor?: EstadoMotor | null;
  /** Gasto del mes y tope, para el resumen del edificio. */
  gasto?: GastoEmpresa | null;
  renderEnMarcha: (t: TareaOficina) => ReactNode;
  renderAprobar: (t: TareaOficina) => ReactNode;
  /** El formulario de dejar una tarea; recibe el sector del piso abierto. */
  renderFormulario: (sala: Area | null) => ReactNode;
  alMandarAAgente: (area: Area, nombre: string, texto: string) => Promise<ResultadoEnvio>;
}) {
  const empresa = useMemo(
    () => empresaMotor ?? estadoEdificioDesdeMotor(motor, estadoEmpresaDesdeTareas(tareas, gasto)),
    [empresaMotor, motor, tareas, gasto],
  );
  const pisos = useMemo(() => ordenPisos(empresa.pisos), [empresa.pisos]);
  const total = pisos.length;
  // Auditoría de Codex (12/12) y su revisión (19/12): «Para tu OK» cuenta solo lo que espera al dueño.
  // Los informes de la empresa («Empresa · …») los aprueba su comité y van aparte, como en la Torre.
  const ok = useMemo(() => separarParaTuOk(tareas), [tareas]);
  const entregas = ok.propias;
  const informes = ok.informes;
  const rotuloOk = rotuloParaTuOk(entregas.length);
  const enMarcha = useMemo(() => tareas.filter((t) => t.estado === "en_curso"), [tareas]);
  const actividad = useMemo(() => actividadReciente(tareas, 6), [tareas]);
  const canal = useMemo(() => canalDelEdificio(tareas, empresa, 5), [tareas, empresa]);

  const inicial = sector ? pisos.findIndex((p) => p.id === pisoDeArea(sector)) : -1;
  const [piso, setPiso] = useState<number | null>(inicial >= 0 ? inicial : null);
  const [agenteSel, setAgenteSel] = useState<string | null>(null);
  const [anuncio, setAnuncio] = useState("");
  const prefiereQuieto = useQuietoDelSistema();
  const [pausa, setPausa] = useState<boolean | null>(null);
  const quieto = pausa ?? prefiereQuieto;
  const [verPlano, setVerPlano] = useState(false);
  const [fase, setFase] = useState<Fase3D>("esperando");
  const [calidad, setCalidad] = useState<CalidadEscena>("media");
  const [aviso3D, setAviso3D] = useState<string | null>(null);
  const [ancho, setAncho] = useState(0);
  const escena = useRef<HTMLDivElement>(null);
  const botones = useRef<(HTMLButtonElement | null)[]>([]);
  const idTitulo = useId();

  const pisoActual: PisoEmpresa | null = piso !== null ? (pisos[piso] ?? null) : null;

  // El 3D se pide cuando el navegador está libre, después de pintar la página.
  useEffect(() => {
    let cancelado = false;
    const arrancar = () => {
      if (cancelado) return;
      const w = detectarWebGL();
      if (!w.ok) {
        setFase("sin_webgl");
        return;
      }
      const nav = navigator as Navigator & { deviceMemory?: number };
      const pedida = new URLSearchParams(window.location.search).get("calidad");
      const modo = elegirModoInicial({ pedida, movil: window.matchMedia("(pointer: coarse)").matches, memoriaGB: nav.deviceMemory, nucleos: nav.hardwareConcurrency, gpu: clasificarGPU(w.renderer) });
      setCalidad(modo.calidad);
      if (modo.liviano) {
        setVerPlano(true);
        setAviso3D("Este equipo dibuja sin placa de video: te muestro el corte del edificio, que anda rápido.");
      }
      setFase("cargando");
    };
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(arrancar, { timeout: 1500 });
      return () => {
        cancelado = true;
        w.cancelIdleCallback?.(id);
      };
    }
    const id = window.setTimeout(arrancar, 300);
    return () => {
      cancelado = true;
      window.clearTimeout(id);
    };
  }, []);

  // Ancho de la escena: decide si entran todos los nombres.
  useEffect(() => {
    const el = escena.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const obs = new ResizeObserver(([e]) => setAncho(Math.round(e.contentRect.width)));
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const elegirPiso = useCallback(
    (i: number | null) => {
      setPiso(i);
      setAgenteSel(null);
      const p = i !== null ? pisos[i] : null;
      setAnuncio(p ? `Piso ${numeroPiso(i!, total)}, ${p.nombre}: ${fraseDePiso(resumenDe(agentesDePiso(empresa, p.id)))}.` : "Vista general del edificio.");
      const u = new URL(window.location.href);
      const area = areaDePiso(p?.id ?? null);
      if (area) u.searchParams.set("sector", area);
      else u.searchParams.delete("sector");
      window.history.replaceState(window.history.state, "", u);
    },
    [pisos, total, empresa],
  );

  // «Dejar una tarea» (barra de abajo) lleva al formulario.
  useEffect(() => {
    const abrir = () => {
      const caja = document.getElementById("ed-nueva");
      caja?.scrollIntoView({ behavior: quieto ? "auto" : "smooth", block: "start" });
      window.setTimeout(() => caja?.querySelector<HTMLTextAreaElement>("textarea")?.focus({ preventScroll: true }), quieto ? 0 : 350);
    };
    window.addEventListener("oficina:tarea", abrir);
    return () => window.removeEventListener("oficina:tarea", abrir);
  }, [quieto]);

  function alTeclado(e: KeyboardEvent<HTMLDivElement>) {
    const destino = e.target as HTMLElement;
    if (destino.closest("input, textarea, select, [contenteditable='true']")) return;
    if (e.key === "Escape") {
      if (agenteSel) setAgenteSel(null);
      else if (piso !== null) elegirPiso(null);
      else return;
      e.preventDefault();
      return;
    }
    const mov = movimientoDeTecla(e.key);
    if (!mov) return;
    e.preventDefault();
    const nuevo = siguientePiso(piso, mov, total);
    if (nuevo === piso) return;
    elegirPiso(nuevo);
    if (destino.closest(".ed-directorio") && nuevo !== null) requestAnimationFrame(() => botones.current[nuevo]?.focus());
  }

  const con3D = fase === "cargando" || fase === "lista";
  const mostrar3D = con3D && !verPlano;
  const resumenTotal = useMemo(() => resumenDe(empresa.agentes), [empresa.agentes]);

  return (
    <section className="ed" aria-labelledby={idTitulo}>
      <div className="ed-grilla" onKeyDown={alTeclado}>
        <nav className="ed-directorio" aria-label="Pisos del edificio">
          <div className="ed-directorio-cab">
            <h2 id={idTitulo} className="ed-h2">
              El edificio
            </h2>
            <p className="ed-ayuda">Tocá un piso para entrar. Con el teclado: flechas para subir y bajar, Esc para volver.</p>
          </div>
          <button type="button" className="ed-fila ed-fila--general" aria-pressed={piso === null} onClick={() => elegirPiso(null)}>
            <span className="ed-num ed-num--todo" aria-hidden="true" />
            <span className="ed-fila-txt">
              <strong>Vista general</strong>
              <small>
                {resumenTotal.total} agentes, {rotuloOk.resumen}
              </small>
            </span>
          </button>
          <ol className="ed-pisos">
            {pisos.map((p, i) => {
              const r = resumenDe(agentesDePiso(empresa, p.id));
              return (
                <li key={p.id}>
                  <button
                    ref={(b) => {
                      botones.current[i] = b;
                    }}
                    type="button"
                    className="ed-fila"
                    aria-pressed={piso === i}
                    aria-label={`Piso ${numeroPiso(i, total)}, ${p.nombre}. ${fraseDePiso(r)}.`}
                    onClick={() => elegirPiso(piso === i ? null : i)}
                  >
                    <span className="ed-num">{numeroPiso(i, total)}</span>
                    <span className="ed-fila-txt">
                      <strong>{p.nombre}</strong>
                      <small>{fraseDePiso(r)}</small>
                    </span>
                    <span className="ed-puntos" aria-hidden="true">
                      {ORDEN_ESTADOS.flatMap((est) => Array.from({ length: r.porEstado[est] }, (_, k) => <i key={`${est}${k}`} style={{ ["--c" as string]: COLOR_ESTADO_AGENTE[est] }} />)).slice(0, 5)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
          <ul className="ed-leyenda" aria-label="Qué significa cada color">
            {ORDEN_ESTADOS.map((est) => (
              <li key={est}>
                <i style={{ ["--c" as string]: COLOR_ESTADO_AGENTE[est] }} aria-hidden="true" />
                {ETIQUETA_ESTADO_AGENTE[est]}
              </li>
            ))}
          </ul>
        </nav>

        <div ref={escena} className={`ed-escena${mostrar3D && fase === "lista" ? " ed-escena--3d" : ""}`} role="group" aria-label={pisoActual ? `Escena del piso ${pisoActual.nombre}` : "Escena del edificio"}>
          <PlanoCorte pisos={pisos} empresa={empresa} piso={piso} alElegir={elegirPiso} />
          {mostrar3D && (
            <div className="ed-capa3d" aria-hidden="true">
              <BarreraEscena
                alFallar={() => {
                  setFase("fallo");
                  setAviso3D("No se pudo cargar la vista 3D. Te muestro el corte del edificio, con la misma información.");
                }}
              >
                <Escena3D
                  empresa={empresa}
                  pisos={pisos}
                  enfocado={piso}
                  alElegirPiso={elegirPiso}
                  agenteSel={agenteSel}
                  alElegirAgente={setAgenteSel}
                  quieto={quieto}
                  calidad={calidad}
                  anchoEscena={ancho}
                  alEstarLista={() => setFase("lista")}
                />
              </BarreraEscena>
            </div>
          )}
          <div className="ed-escena-barra">
            {piso !== null && (
              <button type="button" className="ed-boton-vidrio" onClick={() => elegirPiso(null)}>
                Vista general
              </button>
            )}
            {con3D && !verPlano && (
              <button type="button" className="ed-boton-vidrio" onClick={() => setPausa(!quieto)}>
                {quieto ? "Animar" : "Pausar"}
              </button>
            )}
            {con3D && (
              <button type="button" className="ed-boton-vidrio" onClick={() => setVerPlano(!verPlano)}>
                {verPlano ? "Ver en 3D" : "Ver corte"}
              </button>
            )}
          </div>
          {fase === "cargando" && !verPlano && (
            <p className="ed-cargando" role="status">
              Armando el edificio en 3D…
            </p>
          )}
        </div>
      </div>

      {aviso3D && (
        <p className="ed-aviso" role="status">
          {aviso3D}
        </p>
      )}

      <div className="ed-abajo">
        <section className="ed-detalle" aria-label={pisoActual ? `Piso ${pisoActual.nombre}` : "Resumen del edificio"}>
          {pisoActual && piso !== null ? (
            <DetallePiso piso={pisoActual} numero={numeroPiso(piso, total)} empresa={empresa} agenteSel={agenteSel} alElegirAgente={setAgenteSel} alMandar={alMandarAAgente} />
          ) : (
            <ResumenEdificio empresa={empresa} agenteSel={agenteSel} alElegirAgente={setAgenteSel} alMandar={alMandarAAgente} />
          )}
        </section>

        <aside className="ed-lateral" aria-label="Entregas y tareas">
          <section className="ed-bloque ed-bloque--ok" aria-labelledby={`${idTitulo}-ok`}>
            <h3 id={`${idTitulo}-ok`} className="ed-h3">
              {rotuloOk.titulo}
              {rotuloOk.cuenta !== null && <span className="ed-cuenta">{rotuloOk.cuenta}</span>}
            </h3>
            {entregas.length ? (
              <>
                <ul className="cz-of-tareas ed-tareas">{entregas.slice(0, 4).map((t) => renderAprobar(t))}</ul>
                {entregas.length > 4 && <p className="ed-nota">Y {entregas.length - 4} más en el tablero de abajo.</p>}
              </>
            ) : (
              <p className="ed-vacio">Lo de la empresa lo aprueba su comité de auditoría. Si algo necesita tu decisión, aparece acá.</p>
            )}
            {informes.length > 0 && (
              <p className="ed-nota">
                {informes.length === 1 ? "1 informe de la empresa está" : `${informes.length} informes de la empresa están`} en auditoría: los aprueba el comité, no hace falta tu OK. Los ves en el tablero de abajo.
              </p>
            )}
          </section>
          <section className="ed-bloque" aria-labelledby={`${idTitulo}-marcha`}>
            <h3 id={`${idTitulo}-marcha`} className="ed-h3">
              En marcha <span className="ed-cuenta ed-cuenta--suave">{enMarcha.length}</span>
            </h3>
            {enMarcha.length ? <ul className="cz-of-tareas ed-tareas">{enMarcha.slice(0, 4).map((t) => renderEnMarcha(t))}</ul> : <p className="ed-vacio">Nadie trabaja en una tarea ahora. Dejá una y tocá «Arrancar ahora».</p>}
          </section>
          <section id="ed-nueva" className="ed-bloque" aria-labelledby={`${idTitulo}-nueva`}>
            <h3 id={`${idTitulo}-nueva`} className="ed-h3">
              {pisoActual ? `Nueva tarea para ${pisoActual.nombre}` : "Nueva tarea"}
            </h3>
            {renderFormulario(areaDePiso(pisoActual?.id ?? null))}
          </section>
          <section className="ed-bloque" aria-labelledby={`${idTitulo}-act`}>
            <h3 id={`${idTitulo}-act`} className="ed-h3">
              Actividad
            </h3>
            {actividad.length ? (
              <ol className="ed-actividad">
                {actividad.map((x) => (
                  <li key={x.id}>
                    <strong>{x.titulo}</strong>
                    <small>
                      {x.sector}, {x.etapa.toLowerCase()}
                      <time dateTime={x.updated_at}> {hace(x.updated_at)}</time>
                    </small>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="ed-vacio">Todavía no hay movimiento.</p>
            )}
          </section>
          {/* Canal del equipo (vuelve de la Oficina caminable): quién dejó qué, con los pasos reales de las tareas. */}
          <section className="ed-bloque" aria-labelledby={`${idTitulo}-canal`}>
            <h3 id={`${idTitulo}-canal`} className="ed-h3">
              Canal del equipo
            </h3>
            {canal.length ? (
              <ol className="ed-canal">
                {canal.map((m) => (
                  <li key={m.id}>
                    <span className="ed-canal-quien">
                      <strong>{m.quien}</strong>
                      {m.at ? <time dateTime={m.at}>{hace(m.at)}</time> : <small>ahora</small>}
                    </span>
                    <p>{m.texto}</p>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="ed-vacio">Nadie habló todavía. Cuando un agente deja su parte, aparece acá.</p>
            )}
          </section>
        </aside>
      </div>

      <p className="sr-only" aria-live="polite">
        {anuncio}
      </p>
    </section>
  );
}

// --- Corte del edificio en CSS: primera imagen, respaldo sin 3D y plano quieto -------------------------

function PlanoCorte({ pisos, empresa, piso, alElegir }: { pisos: PisoEmpresa[]; empresa: EstadoEmpresa; piso: number | null; alElegir: (i: number | null) => void }) {
  const total = pisos.length;
  return (
    <div className="ed-plano" aria-hidden="true">
      <div className="ed-plano-edificio">
        {pisos.map((p, i) => {
          const agentes = agentesDePiso(empresa, p.id);
          return (
            <div key={p.id} className={`ed-plano-piso${piso === i ? " es-sel" : ""}`} onClick={() => alElegir(piso === i ? null : i)}>
              <span className="ed-plano-rotulo">
                <span className="ed-num ed-num--chico">{numeroPiso(i, total)}</span>
                {p.nombre}
              </span>
              <div className="ed-plano-salas">
                {p.salas.map((s) => (
                  <div key={s.id} className="ed-plano-sala">
                    {agentes
                      .filter((a) => a.sala === s.id)
                      .map((a) => (
                        <i key={a.id} className={a.director ? "dir" : undefined} style={{ ["--c" as string]: COLOR_ESTADO_AGENTE[a.estado] }} />
                      ))}
                    {s.id === "para-tu-ok" && empresa.paraTuOk > 0 && <b className="ed-plano-carpetas" style={{ ["--n" as string]: Math.min(empresa.paraTuOk, 6) }} />}
                  </div>
                ))}
              </div>
              <div className="ed-plano-nucleo">
                <span className="ed-plano-ascensor" />
                <span className="ed-plano-escalera" />
              </div>
            </div>
          );
        })}
      </div>
      <div className="ed-plano-zocalo" />
    </div>
  );
}

// --- Detalle del piso -----------------------------------------------------------------------------------

function DetallePiso({
  piso,
  numero,
  empresa,
  agenteSel,
  alElegirAgente,
  alMandar,
}: {
  piso: PisoEmpresa;
  numero: number;
  empresa: EstadoEmpresa;
  agenteSel: string | null;
  alElegirAgente: (id: string | null) => void;
  alMandar: (area: Area, nombre: string, texto: string) => Promise<ResultadoEnvio>;
}) {
  const agentes = agentesDePiso(empresa, piso.id);
  const r = resumenDe(agentes);
  return (
    <>
      <header className="ed-detalle-cab">
        <h3 className="ed-h2 ed-titulo-piso">
          <span className="ed-num">{numero}</span>
          {piso.nombre}
        </h3>
        <p className="ed-bajada">{piso.bajada}</p>
        <p className="ed-cifras-linea">
          {r.total} {r.total === 1 ? "agente" : "agentes"} en {piso.salas.length} salas
          {r.gastoUsd !== null ? `. Gasto del mes: ${usd(r.gastoUsd)}` : ""}
        </p>
      </header>
      {piso.salas.map((s) => {
        const lista = agentes.filter((a) => a.sala === s.id);
        return (
          <div key={s.id} className="ed-sala">
            <h4 className="ed-h4">{s.nombre}</h4>
            {lista.length ? (
              <ul className="ed-agentes">
                {lista.map((a) => (
                  <FilaAgente key={a.id} a={a} sel={agenteSel === a.id} alElegir={alElegirAgente} alMandar={alMandar} />
                ))}
              </ul>
            ) : (
              <p className="ed-vacio">Sala libre.</p>
            )}
          </div>
        );
      })}
    </>
  );
}

function ResumenEdificio({ empresa, agenteSel, alElegirAgente, alMandar }: { empresa: EstadoEmpresa; agenteSel: string | null; alElegirAgente: (id: string | null) => void; alMandar: (area: Area, nombre: string, texto: string) => Promise<ResultadoEnvio> }) {
  const r = resumenDe(empresa.agentes);
  const director = empresa.agentes.find((a) => a.director) ?? null;
  const { mesUsd, topeUsd } = empresa.gasto;
  const porcentaje = mesUsd !== null && topeUsd ? Math.min(100, Math.round((mesUsd / topeUsd) * 100)) : null;
  return (
    <>
      <header className="ed-detalle-cab">
        <h3 className="ed-h2">Todo el edificio</h3>
        <p className="ed-bajada">Seis pisos, uno por área. El Director, en el último, revisa cada entrega antes de que te llegue.</p>
      </header>
      <dl className="ed-cifras">
        {ORDEN_ESTADOS.map((est) => (
          <div key={est} className="ed-cifra">
            <dt>
              <i style={{ ["--c" as string]: COLOR_ESTADO_AGENTE[est] }} aria-hidden="true" />
              {ETIQUETA_ESTADO_AGENTE[est]}
            </dt>
            <dd>{r.porEstado[est]}</dd>
          </div>
        ))}
      </dl>
      <div className="ed-gasto">
        <p className="ed-gasto-txt">
          <span>Gasto del mes</span>
          <strong>{mesUsd !== null ? (topeUsd ? `${usd(mesUsd)} de ${usd(topeUsd)}` : usd(mesUsd)) : "Sin dato todavía"}</strong>
        </p>
        {porcentaje !== null && (
          <div className="ed-barra" role="img" aria-label={`${porcentaje} % del tope del mes`}>
            <span style={{ width: `${porcentaje}%` }} />
          </div>
        )}
      </div>
      {director && (
        <div className="ed-sala">
          <h4 className="ed-h4">En Dirección</h4>
          <ul className="ed-agentes">
            <FilaAgente a={director} sel={agenteSel === director.id} alElegir={alElegirAgente} alMandar={alMandar} />
          </ul>
        </div>
      )}
    </>
  );
}

// --- Un agente -------------------------------------------------------------------------------------------

function FilaAgente({ a, sel, alElegir, alMandar }: { a: AgenteEmpresa; sel: boolean; alElegir: (id: string | null) => void; alMandar: (area: Area, nombre: string, texto: string) => Promise<ResultadoEnvio> }) {
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [respuesta, setRespuesta] = useState<ResultadoEnvio | null>(null);
  const [pregunta, setPregunta] = useState<Pregunta | null>(null);
  const idForm = useId();
  const respuestaRapida = pregunta ? respuestaDelEdificio(a, pregunta) : null;

  async function mandar(e: FormEvent) {
    e.preventDefault();
    if (!a.area || !texto.trim()) return;
    setEnviando(true);
    const r = await alMandar(a.area, a.nombre, texto);
    setEnviando(false);
    setRespuesta(r);
    if (r.ok) setTexto("");
  }

  return (
    <li className={`ed-agente${sel ? " es-sel" : ""}${a.director ? " ed-agente--director" : ""}`}>
      <button type="button" className="ed-agente-boton" aria-pressed={sel} onClick={() => alElegir(sel ? null : a.id)}>
        <span className="ed-anillo" style={{ ["--c" as string]: COLOR_ESTADO_AGENTE[a.estado] }} aria-hidden="true" />
        <span className="ed-agente-txt">
          <strong>{a.nombre}</strong>
          <small>{a.rol}</small>
        </span>
        <span className="ed-estado">
          <i style={{ ["--c" as string]: COLOR_ESTADO_AGENTE[a.estado] }} aria-hidden="true" />
          {ETIQUETA_ESTADO_AGENTE[a.estado]}
        </span>
      </button>
      <div className="ed-agente-cuerpo">
        <p className="ed-agente-tarea">{a.tarea ?? "Sin tarea ahora."}</p>
        <div className="ed-agente-pie">
          {a.gastoUsd !== null && <span className="ed-agente-gasto">{usd(a.gastoUsd)} este mes</span>}
          {a.area && (
            <button type="button" className="ed-enlace" aria-expanded={abierto} aria-controls={idForm} onClick={() => setAbierto(!abierto)}>
              {abierto ? "Cerrar" : "Pedile algo"}
            </button>
          )}
        </div>
        {abierto && a.area && (
          <div id={idForm} className="ed-charla">
            {/* Preguntas rápidas (vuelven de la Oficina caminable): contesta con lo que el panel ya sabe, sin gastar IA. */}
            <div className="ed-sugerencias" role="group" aria-label={`Preguntas rápidas para ${a.nombre}`}>
              {SUGERENCIAS.map((s) => (
                <button key={s.id} type="button" className="ed-sugerencia" aria-pressed={pregunta === s.id} onClick={() => setPregunta(s.id)}>
                  {s.texto}
                </button>
              ))}
            </div>
            {respuestaRapida && (
              <p className="ed-respuesta" role="status">
                <strong>{a.nombre}:</strong> {respuestaRapida}
              </p>
            )}
            <form className="ed-pedido" onSubmit={mandar}>
              <label>
                <span className="sr-only">Pedido para {a.nombre}</span>
                <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={2} maxLength={1000} placeholder={`Qué necesitás de ${a.nombre}`} />
              </label>
              <div className="ed-pedido-acciones">
                <button type="submit" className="cz-btn of3-neu" disabled={enviando || !texto.trim()}>
                  {enviando ? "Mandando…" : "Mandar"}
                </button>
                <a className="ed-enlace" href={enlaceJarvis(a.area, a.nombre, texto)}>
                  Abrir en Jarvis
                </a>
                <small>Va a la mesa de entrada como tarea de su piso. Nada se publica sin tu OK.</small>
              </div>
              {respuesta && (
                <p className={respuesta.ok ? "cz-ok" : "cz-err"} role="status">
                  {respuesta.texto}
                  {!respuesta.ok && (
                    <>
                      {" "}
                      <a className="ed-enlace" href={enlaceJarvis(a.area, a.nombre, texto)}>
                        Pedírselo a Jarvis
                      </a>
                    </>
                  )}
                </p>
              )}
            </form>
          </div>
        )}
      </div>
    </li>
  );
}
