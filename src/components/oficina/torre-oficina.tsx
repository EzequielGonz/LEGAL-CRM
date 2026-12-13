"use client";

/**
 * La Oficina como un edificio que se recorre (12/12, pedido del dueño). Una sola vista, sin pestañas:
 * entrás por la recepción de planta baja, caminás (WASD o flechas; en el celular, joystick o tocar el
 * piso), tomás el ascensor o la escalera y en cada piso está su departamento con toda su gente,
 * trabajando según su estado real. Te acercás a alguien y apretás E (o lo tocás) para ver quién es,
 * qué está haciendo, su última entrega y pedirle algo. La bitácora del Director y el tablero de la
 * empresa viven en el piso de Dirección y en el cajón lateral, a un botón desde cualquier piso.
 *
 * Interfaz 2D: movimientos de 150–200 ms (entrada ease-out, salida ease-in), solo transform y
 * opacity, y sin movimiento con «reducir movimiento». Sin WebGL, el plano del edificio muestra a los
 * mismos agentes y abre el mismo panel.
 */
import dynamic from "next/dynamic";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { esSlugPerfil, marcaDe } from "@/lib/marca";
import type { EstadoEmpresa as EstadoMotor } from "@/lib/oficina/empresa/tipos";
import type { ResultadoEnvio } from "@/components/oficina/edificio-oficina";
import { cargarConReintento, clasificarGPU, elegirModoInicial, type CalidadEscena } from "@/lib/oficina/capacidad";
import { respuestaDelEdificio } from "@/lib/oficina/chat-edificio";
import { pisoDeArea, type GastoEmpresa } from "@/lib/oficina/edificio-datos";
import { cajonInforme, entregasParaOk } from "@/lib/oficina/panel";
import { SUGERENCIAS, enlaceJarvis, iniciales, type Pregunta } from "@/lib/oficina/recorrido";
import { colasDeTareas, type Area, type TareaOficina } from "@/lib/oficina/reglas";
import {
  COLOR_ESTADO_AGENTE,
  ENTRADA_LOBBY,
  FILTROS_AGENTES,
  buscarAgentes,
  type FiltroAgentes,
  ETIQUETA_ESTADO_AGENTE,
  PISOS_OFICINA,
  PISOS_TORRE,
  PISO_DE_ENTRADA,
  SALIDA_ASCENSOR,
  SALIDA_ESCALERA,
  agenteParaChat,
  agentesDePisoTorre,
  estadoTorre,
  nombreCompleto,
  pisoTorre,
  pisoVecino,
  pisosDeSede,
  plantaDePiso,
  resumenPiso,
  ultimaEntrega,
  type AgenteTorre,
  type Cercania,
  type PersonaTorre,
  type PisoTorreId,
  type PuntoDeVistaTorre,
} from "@/lib/oficina/torre";
import type { Joystick, LineaPiso } from "@/components/oficina/torre-3d";
import { GUIAS, SEDES, type Guia, type Sede, type Visita } from "@/lib/oficina/ciudad";
import { armarTablero, conDespachos, estiloDePiso, filasDeRanking, lideresDelTablero, type FilaResultados, type RankingParaTablero } from "@/lib/oficina/torre-vida";

const Torre3D = dynamic(() => cargarConReintento(() => import("@/components/oficina/torre-3d")), {
  ssr: false,
  loading: () => (
    <div className="tr-progreso" role="status">
      <span>Abriendo el edificio…</span>
    </div>
  ),
});

type Cajon = "ok" | "empresa" | "tareas" | "nueva";

const PESTANAS: { id: Cajon; texto: string }[] = [
  { id: "ok", texto: "Informe para el dueño" },
  { id: "empresa", texto: "Empresa y bitácora" },
  { id: "tareas", texto: "Tareas" },
  { id: "nueva", texto: "Nueva tarea" },
];

export interface TorreOficinaProps {
  sector: Area | null;
  tareas: TareaOficina[];
  gasto: GastoEmpresa | null;
  motor: EstadoMotor | null;
  renderEnMarcha: (t: TareaOficina) => ReactNode;
  renderAprobar: (t: TareaOficina) => ReactNode;
  renderFormulario: (sala: Area | null) => ReactNode;
  alMandarAAgente: (area: Area, nombre: string, texto: string) => Promise<ResultadoEnvio>;
  /** Cifras de la mesa de entrada y «Arrancar ahora». */
  resumen: ReactNode;
  /** Tablero de tareas de la Oficina. */
  tablero: ReactNode;
  /** Tablero de la empresa, con la bitácora del Director. */
  empresa: ReactNode;
  /** Captados y ventas por agente o equipo (tablero de resultados de la empresa). Sin datos: «Sin medir». */
  resultados?: FilaResultados[] | null;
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

function hace(iso: string | null): string {
  if (!iso) return "";
  const min = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (!Number.isFinite(min)) return "";
  if (min < 1) return "recién";
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  return h < 24 ? `hace ${h} h` : `hace ${Math.round(h / 24)} d`;
}

function pisoDeSector(area: Area | null): PisoTorreId {
  if (!area) return "lobby";
  if (area === "bots") return "captacion";
  if (area === "asistente") return "lobby";
  return pisoDeArea(area);
}

/** Atrapa el foco en un panel abierto, cierra con Esc y devuelve el foco a quien lo abrió. */
function useDialogo(abierto: boolean, ref: RefObject<HTMLElement | null>, alCerrar: () => void) {
  const cerrar = useRef(alCerrar);
  useEffect(() => {
    cerrar.current = alCerrar;
  }, [alCerrar]);
  useEffect(() => {
    if (!abierto) return;
    const previo = document.activeElement as HTMLElement | null;
    const el = ref.current;
    const enfocables = () => Array.from(el?.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], textarea, input, select, [tabindex]:not([tabindex="-1"])') ?? []);
    const id = window.setTimeout(() => (el?.querySelector<HTMLElement>("[data-foco]") ?? enfocables()[0])?.focus(), 0);
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        cerrar.current();
        return;
      }
      if (e.key !== "Tab") return;
      const l = enfocables();
      if (!l.length) return;
      const primero = l[0];
      const ultimo = l[l.length - 1];
      if (e.shiftKey && document.activeElement === primero) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && document.activeElement === ultimo) {
        e.preventDefault();
        primero.focus();
      }
    };
    el?.addEventListener("keydown", tecla);
    return () => {
      window.clearTimeout(id);
      el?.removeEventListener("keydown", tecla);
      if (previo && document.contains(previo)) previo.focus();
    };
  }, [abierto, ref]);
}

function Punto({ estado }: { estado: AgenteTorre["estado"] }) {
  return <i className="tr-punto" aria-hidden="true" style={{ background: COLOR_ESTADO_AGENTE[estado] }} />;
}

/** Búsqueda local. El 3D queda en pausa y sólo se montan las filas que se van leyendo. */
function DirectorioAgentes({ agentes, inicial, alAbrir, alIr, alCerrar }: {
  inicial: string;
  agentes: AgenteTorre[];
  alAbrir: (id: string) => void;
  alIr: ((piso: PisoTorreId) => void) | null;
  alCerrar: () => void;
}) {
  const ref = useRef<HTMLElement>(null);
  const titulo = useId();
  useDialogo(true, ref, alCerrar);
  const [texto, setTexto] = useState(inicial);
  const [filtro, setFiltro] = useState<FiltroAgentes>("todos");
  const [tope, setTope] = useState(12);
  const filas = useMemo(() => buscarAgentes(agentes, texto, filtro), [agentes, texto, filtro]);
  return (
    <aside ref={ref} className="tr-panel tr-cajon" data-abierto="true" role="dialog" aria-modal="true" aria-labelledby={titulo}>
      <header className="tr-panel-cab">
        <div>
          <h2 id={titulo}>Agentes</h2>
          <p className="tr-sec">Torre y Oficina de apoyo</p>
        </div>
        <button type="button" className="tr-btn tr-btn-sec" onClick={alCerrar}>Cerrar</button>
      </header>
      <div className="tr-panel-cuerpo tr-directorio">
        <label className="tr-buscar">
          Buscá por nombre, rubro, función o piso
          <input type="search" data-foco placeholder="Ej. Captación VITA" value={texto}
            onChange={(e) => { setTexto(e.target.value); setTope(12); }} />
        </label>
        <div className="tr-fila" role="group" aria-label="Filtrar agentes">
          {(Object.keys(FILTROS_AGENTES) as FiltroAgentes[]).map((id) => (
            <button key={id} type="button" className="tr-btn tr-btn-sec" aria-pressed={id === filtro}
              onClick={() => { setFiltro(id); setTope(12); }}>{FILTROS_AGENTES[id]}</button>
          ))}
        </div>
        <p role="status" className="tr-sec">
          {filas.length ? `${filas.length} ${filas.length === 1 ? "puesto" : "puestos"} · Abrí la ficha para ver su tarea.` : "Sin coincidencias. Probá con otro nombre o filtro."}
        </p>
        <ul className="tr-resultados">
          {filas.slice(0, tope).map((a) => {
            const piso = pisoTorre(a.piso);
            const ubicacion = `${SEDES[a.sede].corto} · ${piso.etiqueta} · ${piso.nombre}`;
            return (
              <li key={a.id}>
                <button type="button" className="tr-piso-btn" onClick={() => alAbrir(a.id)}>
                  <Punto estado={a.estado} />
                  <span>
                    <span className="tr-piso-nombre">{nombreCompleto(a)}</span>
                    <span className="tr-sec">{ETIQUETA_ESTADO_AGENTE[a.estado]} · {a.area ? "Recibe pedidos" : "Solo consulta"}</span>
                    <span className="tr-meta">{ubicacion}</span>
                  </span>
                </button>
                {alIr && <button type="button" className="tr-btn tr-btn-sec" aria-label={`Ir al piso de ${nombreCompleto(a)}, ${ubicacion}`} onClick={() => alIr(a.piso)}>Ir al piso</button>}
              </li>
            );
          })}
        </ul>
        {filas.length > tope && <button type="button" className="tr-btn tr-btn-sec" onClick={() => setTope(tope + 12)}>Ver más agentes</button>}
        <a href="/perfiles#central" className="tr-btn tr-btn-sec">Centro de actividad</a>
      </div>
    </aside>
  );
}

// --- Panel del agente -----------------------------------------------------------------------------

interface Mensaje {
  de: "vos" | "agente";
  texto: string;
}

function PanelAgente({
  agente,
  abierto,
  tareas,
  motor,
  alCerrar,
  alMandar,
}: {
  agente: AgenteTorre | null;
  abierto: boolean;
  tareas: TareaOficina[];
  motor: EstadoMotor | null;
  alCerrar: () => void;
  alMandar: TorreOficinaProps["alMandarAAgente"];
}) {
  const ref = useRef<HTMLElement>(null);
  const titulo = useId();
  useDialogo(abierto, ref, alCerrar);
  const [charla, setCharla] = useState<Record<string, Mensaje[]>>({});
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<ResultadoEnvio | null>(null);
  const idAgente = agente?.id ?? "";
  useEffect(() => {
    setTexto("");
    setResultado(null);
  }, [idAgente]);
  const entrega = useMemo(() => (agente ? ultimaEntrega(agente, tareas, motor) : null), [agente, tareas, motor]);
  const mensajes = charla[idAgente] ?? [];
  const nombre = agente ? nombreCompleto(agente) : "";

  const preguntar = (p: Pregunta, t: string) => {
    if (!agente) return;
    const r = respuestaDelEdificio(agenteParaChat(agente), p) ?? "Este puesto no recibe pedidos directos: hablalo con el Director.";
    setCharla((c) => ({ ...c, [agente.id]: [...(c[agente.id] ?? []), { de: "vos" as const, texto: t }, { de: "agente" as const, texto: r }].slice(-8) }));
  };

  const mandar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agente?.area || enviando) return;
    if (!texto.trim()) return setResultado({ ok: false, texto: "Escribí el pedido antes de mandarlo." });
    setEnviando(true);
    setResultado(null);
    const r = await alMandar(agente.area, nombre, texto);
    setEnviando(false);
    setResultado(r);
    if (r.ok) setTexto("");
  };

  return (
    <aside ref={ref} className="tr-panel" data-abierto={abierto} role="dialog" aria-modal="true" aria-labelledby={titulo} aria-hidden={!abierto} inert={!abierto}>
      {agente && (
        <>
          <header className="tr-panel-cab">
            <span className="tr-avatar" aria-hidden="true">
              {iniciales(agente.nombre)}
            </span>
            <div>
              <h2 id={titulo}>{nombre}</h2>
              <p className="tr-sec">{agente.rol}</p>
            </div>
            <button type="button" className="tr-btn tr-btn-sec" onClick={alCerrar} data-foco>
              Cerrar
            </button>
          </header>
          <div className="tr-panel-cuerpo">
            <p className="tr-estado">
              <Punto estado={agente.estado} />
              <b>{ETIQUETA_ESTADO_AGENTE[agente.estado]}</b>
              <span className="tr-meta">
                Piso {pisoTorre(agente.piso).etiqueta} · {pisoTorre(agente.piso).nombre}
                {agente.equipo > 1 ? ` · equipo de ${agente.equipo}` : ""}
              </span>
            </p>
            <section className="tr-bloque" aria-label="Qué está haciendo">
              <h3>Qué está haciendo</h3>
              <p>{agente.tarea ?? (agente.estado === "en_pausa" ? "Nada ahora. Está libre para lo que le pidas." : "Sin tarea con título.")}</p>
            </section>
            <section className="tr-bloque" aria-label="Última entrega">
              <h3>Última entrega</h3>
              {entrega ? (
                <p>
                  {entrega.titulo}
                  <span className="tr-meta">
                    {" "}
                    · {entrega.estado}
                    {entrega.at ? ` · ${hace(entrega.at)}` : ""}
                  </span>
                </p>
              ) : (
                <p className="tr-sec">Todavía no entregó nada.</p>
              )}
            </section>
            <section className="tr-bloque" aria-label="Preguntas rápidas">
              <h3>Preguntale</h3>
              <div className="tr-sugerencias">
                {SUGERENCIAS.map((s) => (
                  <button key={s.id} type="button" className="tr-btn tr-btn-sec" onClick={() => preguntar(s.id, s.texto)}>
                    {s.texto}
                  </button>
                ))}
              </div>
              {mensajes.length > 0 && (
                <ol className="tr-charla" aria-live="polite">
                  {mensajes.map((m, i) => (
                    <li key={i} data-de={m.de}>
                      <span className="tr-meta">{m.de === "vos" ? "Vos" : agente.nombre}</span>
                      {m.texto}
                    </li>
                  ))}
                </ol>
              )}
            </section>
            {agente.area ? (
              <form className="tr-bloque tr-pedido" onSubmit={mandar}>
                <label htmlFor={`${titulo}-pedido`} className="tr-rotulo">
                  Pedile algo
                </label>
                <textarea
                  id={`${titulo}-pedido`}
                  rows={3}
                  value={texto}
                  maxLength={2000}
                  onChange={(e) => setTexto(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void mandar(e);
                  }}
                  placeholder={`Ej.: ${agente.rubro ? "Revisá las últimas charlas del bot y marcá las respuestas flojas." : "Armame un borrador para la semana que viene."}`}
                />
                {agente.area === "bots" && (
                  <button type="button" className="tr-btn tr-btn-sec" disabled={!!texto.trim() || enviando}
                    onClick={() => {
                      setTexto(`Revisá las conversaciones pendientes de ${nombre}. Agrupá las consultas por urgencia y prepará borradores de respuesta sin datos personales. No envíes mensajes.`);
                      ref.current?.querySelector("textarea")?.focus();
                    }}>
                    Preparar pedido de seguimiento
                  </button>
                )}
                <p className="tr-meta">El pedido va a la mesa de entrada del sector cuando lo mandás.</p>
                <div className="tr-fila">
                  <button type="submit" className="tr-btn" disabled={enviando} aria-busy={enviando}>
                    {enviando ? "Mandando…" : "Mandar pedido"}
                  </button>
                  <a className="tr-btn tr-btn-sec" href={enlaceJarvis(agente.area, nombre, texto)}>
                    Abrir en Jarvis
                  </a>
                </div>
                {resultado && (
                  <p className={resultado.ok ? "tr-ok" : "tr-err"} role={resultado.ok ? "status" : "alert"}>
                    {resultado.texto}
                  </p>
                )}
              </form>
            ) : (
              <p className="tr-sec">Este puesto no recibe pedidos directos: hablalo con el Director.</p>
            )}
          </div>
        </>
      )}
    </aside>
  );
}

// --- Ascensor -----------------------------------------------------------------------------------

function PanelAscensor({
  abierto,
  actual,
  agentes,
  alElegir,
  alCerrar,
  alSalir,
}: {
  abierto: boolean;
  actual: PisoTorreId;
  agentes: AgenteTorre[];
  alElegir: (p: PisoTorreId) => void;
  alCerrar: () => void;
  alSalir: () => void;
}) {
  const sede = pisoTorre(actual).sede;
  const otra: Sede = sede === "edificio" ? "oficina" : "edificio";
  const ref = useRef<HTMLElement>(null);
  const titulo = useId();
  useDialogo(abierto, ref, alCerrar);
  return (
    <section ref={ref} className="tr-ascensor" data-abierto={abierto} role="dialog" aria-modal="true" aria-labelledby={titulo} aria-hidden={!abierto} inert={!abierto}>
      <header className="tr-panel-cab">
        <div>
          <h2 id={titulo}>Ascensor · {SEDES[sede].corto}</h2>
          <p className="tr-sec">Elegí a qué piso vas.</p>
        </div>
        <button type="button" className="tr-btn tr-btn-sec" onClick={alCerrar}>
          Cerrar
        </button>
      </header>
      <ol className="tr-botonera">
        {[...pisosDeSede(sede)].reverse().map((p) => {
          const r = resumenPiso(agentes, p.id);
          const aca = p.id === actual;
          return (
            <li key={p.id}>
              <button type="button" className="tr-piso-btn" aria-current={aca ? "location" : undefined} onClick={() => alElegir(p.id)} data-foco={aca ? "" : undefined}>
                <b className="tr-piso-num">{p.etiqueta}</b>
                <span>
                  <span className="tr-piso-nombre">{p.nombre}</span>
                  <span className="tr-meta">
                    {r.personas} personas · {r.trabajando} trabajando{r.esperanOk ? ` · ${r.esperanOk} en auditoría` : ""}
                    {aca ? " · estás acá" : ""}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <div className="tr-ascensor-pie">
        <button type="button" className="tr-btn tr-btn-sec" onClick={() => alElegir(PISO_DE_ENTRADA[otra])}>
          Ir a {otra === "oficina" ? "la Oficina de apoyo" : "la Torre"}
        </button>
        <button type="button" className="tr-btn tr-btn-sec" onClick={alSalir}>
          Volver a la plaza
        </button>
      </div>
    </section>
  );
}

// --- Cajón lateral (Informe para el dueño, empresa, tareas, nueva tarea) ----------------------------------------

function CajonLateral({
  abierto,
  pestana,
  alPestana,
  alCerrar,
  contenido,
  paraTuOk,
}: {
  abierto: boolean;
  pestana: Cajon;
  alPestana: (c: Cajon) => void;
  alCerrar: () => void;
  contenido: Record<Cajon, ReactNode>;
  paraTuOk: number;
}) {
  const ref = useRef<HTMLElement>(null);
  const titulo = useId();
  useDialogo(abierto, ref, alCerrar);
  const pestanas = useRef<(HTMLButtonElement | null)[]>([]);
  const mover = (e: React.KeyboardEvent, i: number) => {
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const n = (i + d + PESTANAS.length) % PESTANAS.length;
    alPestana(PESTANAS[n].id);
    pestanas.current[n]?.focus();
  };
  return (
    <aside ref={ref} className="tr-panel tr-cajon" data-abierto={abierto} role="dialog" aria-modal="true" aria-labelledby={titulo} aria-hidden={!abierto} inert={!abierto}>
      <header className="tr-panel-cab">
        <h2 id={titulo}>Mesa del dueño</h2>
        <button type="button" className="tr-btn tr-btn-sec" onClick={alCerrar}>
          Cerrar
        </button>
      </header>
      <div className="tr-pestanas" role="tablist" aria-label="Secciones">
        {PESTANAS.map((p, i) => (
          <button
            key={p.id}
            ref={(el) => {
              pestanas.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`${titulo}-${p.id}`}
            aria-selected={pestana === p.id}
            aria-controls={`${titulo}-panel`}
            tabIndex={pestana === p.id ? 0 : -1}
            data-foco={pestana === p.id ? "" : undefined}
            onClick={() => alPestana(p.id)}
            onKeyDown={(e) => mover(e, i)}
          >
            {p.texto}
            {p.id === "ok" && paraTuOk > 0 ? <span className="tr-cuenta">{paraTuOk}</span> : null}
          </button>
        ))}
      </div>
      <div className="tr-panel-cuerpo" role="tabpanel" id={`${titulo}-panel`} aria-labelledby={`${titulo}-${pestana}`}>
        {contenido[pestana]}
      </div>
    </aside>
  );
}

// --- Joystick para pantallas táctiles ----------------------------------------------------------------

function Palanca({ valor }: { valor: React.MutableRefObject<Joystick> }) {
  const base = useRef<HTMLDivElement>(null);
  const perilla = useRef<HTMLSpanElement>(null);
  const soltar = () => {
    valor.current = { x: 0, y: 0 };
    if (perilla.current) perilla.current.style.transform = "";
  };
  const mover = (e: React.PointerEvent) => {
    const b = base.current?.getBoundingClientRect();
    if (!b) return;
    const r = b.width / 2;
    let x = (e.clientX - (b.left + r)) / r;
    let y = (e.clientY - (b.top + r)) / r;
    const n = Math.hypot(x, y);
    if (n > 1) {
      x /= n;
      y /= n;
    }
    valor.current = { x, y };
    if (perilla.current) perilla.current.style.transform = `translate(${x * r * 0.6}px, ${y * r * 0.6}px)`;
  };
  return (
    <div
      ref={base}
      className="tr-palanca"
      aria-hidden="true"
      onPointerDown={(e) => {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        mover(e);
      }}
      onPointerMove={(e) => e.buttons && mover(e)}
      onPointerUp={soltar}
      onPointerCancel={soltar}
    >
      <span ref={perilla} />
    </div>
  );
}

// --- Plano 2D (sin WebGL o a pedido) --------------------------------------------------------------

function TorrePlano({ agentes, actual, alAbrir, alIr }: { agentes: AgenteTorre[]; actual: PisoTorreId; alAbrir: (a: AgenteTorre) => void; alIr: ((p: PisoTorreId) => void) | null }) {
  return (
    <div className="tr-plano">
      {(["edificio", "oficina"] as const).map((sede) => (
        <div key={sede} className="tr-plano-sede">
          <h2 className="tr-plano-titulo">
            {SEDES[sede].nombre}
            <span className="tr-sec">{SEDES[sede].bajada}</span>
          </h2>
          {[...pisosDeSede(sede)].reverse().map((p) => {
            const propios = agentesDePisoTorre(agentes, p.id);
            const r = resumenPiso(agentes, p.id);
            return (
              <section key={p.id} className="tr-plano-piso" aria-labelledby={`tr-plano-${p.id}`} data-actual={p.id === actual}>
                <header>
                  <b className="tr-piso-num">{p.etiqueta}</b>
                  <div>
                    <h3 id={`tr-plano-${p.id}`}>{p.nombre}</h3>
                    <p className="tr-meta">
                      {estiloDePiso(p.id).nombre} · {r.personas} personas · {r.trabajando} trabajando{r.esperanOk ? ` · ${r.esperanOk} en auditoría` : ""}
                    </p>
                  </div>
                  {alIr && (
                    <button type="button" className="tr-btn tr-btn-sec" onClick={() => alIr(p.id)} aria-label={`Ir en 3D a ${p.nombre}, ${SEDES[sede].corto}`}>
                      Ir en 3D
                    </button>
                  )}
                </header>
                {propios.length > 0 && (
                  <ul>
                    {propios.map((a) => (
                      <li key={a.id}>
                        <button type="button" className="tr-agente" onClick={() => alAbrir(a)}>
                          <Punto estado={a.estado} />
                          <span className="tr-agente-nombre">{nombreCompleto(a)}</span>
                          <span className="tr-meta">
                            {ETIQUETA_ESTADO_AGENTE[a.estado]}
                            {a.equipo > 1 ? ` · equipo de ${a.equipo}` : ""}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      ))}
    </div>
  );
}

// --- Aviso de lo que tenés cerca ------------------------------------------------------------------

function AvisoCerca({ cerca, piso, agentes, tactil, alInteractuar }: { cerca: Cercania; piso: PisoTorreId; agentes: Map<string, AgenteTorre>; tactil: boolean; alInteractuar: (c: Cercania, alt?: boolean) => void }) {
  if (!cerca) return null;
  const tecla = (k: string) => (tactil ? null : <kbd>{k}</kbd>);
  let principal = "";
  let alterno: string | null = null;
  if (cerca.tipo === "agente") {
    const a = agentes.get(cerca.persona.agente);
    principal = `Hablar con ${cerca.persona.titular && a ? nombreCompleto(a) : cerca.persona.nombre}`;
  } else if (cerca.tipo === "ascensor") principal = "Llamar al ascensor";
  else if (cerca.tipo === "directorio") principal = "Ver el directorio de pisos";
  else if (cerca.tipo === "bitacora") principal = "Abrir la bitácora del Director";
  else if (cerca.tipo === "para-tu-ok") principal = "Ver el informe para el dueño";
  else if (cerca.tipo === "salida") principal = "Volver a la plaza";
  else {
    const arriba = pisoVecino(piso, 1);
    const abajo = pisoVecino(piso, -1);
    principal = arriba ? `Subir al ${pisoTorre(arriba).etiqueta} · ${pisoTorre(arriba).nombre}` : `Bajar al ${pisoTorre(abajo!).etiqueta} · ${pisoTorre(abajo!).nombre}`;
    alterno = arriba && abajo ? `Bajar al ${pisoTorre(abajo).etiqueta} · ${pisoTorre(abajo).nombre}` : null;
  }
  return (
    <div className="tr-aviso" role="status">
      <button type="button" className="tr-btn" onClick={() => alInteractuar(cerca)}>
        {tecla("E")}
        {principal}
      </button>
      {alterno && (
        <button type="button" className="tr-btn tr-btn-sec" onClick={() => alInteractuar(cerca, true)}>
          {tecla("Q")}
          {alterno}
        </button>
      )}
    </div>
  );
}

// --- Componente principal -------------------------------------------------------------------------

export function TorreOficina({ sector, tareas, gasto, motor, renderEnMarcha, renderAprobar, renderFormulario, alMandarAAgente, resumen, tablero, empresa, resultados }: TorreOficinaProps) {
  const contenedor = useRef<HTMLElement | null>(null);
  const joystick = useRef<Joystick>({ x: 0, y: 0 });
  const [piso, setPiso] = useState<PisoTorreId>(() => pisoDeSector(sector));
  const [entrada, setEntrada] = useState<PuntoDeVistaTorre>(() => (pisoDeSector(sector) === "lobby" ? { ...ENTRADA_LOBBY } : { ...SALIDA_ASCENSOR }));
  const [modo, setModo] = useState<"cargando" | "3d" | "plano">("cargando");
  const [sinWebGL, setSinWebGL] = useState(false);
  const [calidad, setCalidad] = useState<CalidadEscena>("media");
  const [reducido, setReducido] = useState(false);
  const [tactil, setTactil] = useState(false);
  const [visible, setVisible] = useState(true);
  const [listo, setListo] = useState(false);
  const [cerca, setCerca] = useState<Cercania>(null);
  const [agenteAbierto, setAgenteAbierto] = useState<string | null>(null);
  const [ultimoAgente, setUltimoAgente] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState<string | null>(null);
  const buscando = busqueda !== null;
  useEffect(() => {
    if (sector !== "bots") return;
    const mesa = new URLSearchParams(window.location.search).get("mesa");
    if (esSlugPerfil(mesa)) setBusqueda(`Captación ${marcaDe(mesa).nombre}`);
  }, [sector]);
  const [ascensor, setAscensor] = useState(false);
  const [cajon, setCajon] = useState<Cajon | null>(null);
  const [pestana, setPestana] = useState<Cajon>("ok");
  const [fundido, setFundido] = useState(false);
  const [anuncio, setAnuncio] = useState("");
  const [ayuda, setAyuda] = useState(true);
  // Primero se ven las dos sedes desde afuera; con un sector pedido se entra directo.
  const [vista, setVista] = useState<"exterior" | "interior">(() => (sector ? "interior" : "exterior"));
  const focoGuia = useRef<Guia | null>(null);
  const [visita, setVisita] = useState<Visita>(null);
  const [respuesta, setRespuesta] = useState(false);
  const navegando = useRef(false);
  const [vuelo, setVuelo] = useState<Sede | null>(null);
  const [menu, setMenu] = useState(false);

  // Equipo, movimiento reducido, táctil y si la escena está a la vista (si no, no dibuja).
  useEffect(() => {
    const w = detectarWebGL();
    const nav = navigator as Navigator & { deviceMemory?: number };
    const pedida = new URLSearchParams(window.location.search).get("calidad");
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const m = elegirModoInicial({ pedida, movil: coarse, memoriaGB: nav.deviceMemory, nucleos: nav.hardwareConcurrency, gpu: clasificarGPU(w.renderer) });
    setCalidad(m.calidad);
    setSinWebGL(!w.ok);
    setModo(!w.ok || m.liviano ? "plano" : "3d");
    setTactil(coarse);
    try {
      if (window.localStorage.getItem("torre-ayuda") === "vista") setAyuda(false);
    } catch {}
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const rm = () => setReducido(mq.matches);
    rm();
    mq.addEventListener("change", rm);
    return () => mq.removeEventListener("change", rm);
  }, []);
  useEffect(() => {
    const el = contenedor.current;
    if (!el) return;
    let enPantalla = true;
    const actualizar = () => setVisible(enPantalla && !document.hidden);
    const io = new IntersectionObserver(([e]) => {
      enPantalla = e.isIntersecting;
      actualizar();
    });
    io.observe(el);
    document.addEventListener("visibilitychange", actualizar);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", actualizar);
    };
  }, []);

  const torre = useMemo(() => estadoTorre({ tareas, motor, gasto }), [tareas, motor, gasto]);
  const porId = useMemo(() => new Map(torre.agentes.map((a) => [a.id, a])), [torre.agentes]);
  const planta = useMemo(() => conDespachos(piso, plantaDePiso(piso, torre.agentes)), [piso, torre.agentes]);
  const info = pisoTorre(piso);
  const resumenActual = resumenPiso(torre.agentes, piso);
  const colas = useMemo(() => colasDeTareas(tareas), [tareas]);
  const paraOk = useMemo(() => entregasParaOk(tareas), [tareas]);
  // 12/12 (bug): las entregas de la empresa ya están en `paraOk`; antes se sumaban otra vez desde el motor.
  const informe = useMemo(() => cajonInforme(paraOk, motor?.entregas ?? []), [paraOk, motor]);
  const totalOk = informe.total;
  const bitacora = useMemo(() => (motor?.bitacora ?? []).slice(0, 6).map((b) => b.texto), [motor]);
  const directorio = useMemo<LineaPiso[]>(
    () =>
      PISOS_TORRE.map((p) => {
        const r = resumenPiso(torre.agentes, p.id);
        return { etiqueta: p.etiqueta, nombre: p.nombre, actividad: r.trabajando, auditoria: r.esperanOk };
      }),
    [torre.agentes],
  );

  const algoAbierto = buscando || !!agenteAbierto || ascensor || !!cajon;
  const sedeActual = info.sede;
  const porSede = useMemo(() => {
    const n = { edificio: 0, oficina: 0 };
    for (const a of torre.agentes) n[a.sede]++;
    return n;
  }, [torre.agentes]);
  // Ranking real de la empresa (captados y ventas por equipo contra el grupo de control). Si no llega
  // por props, se lee del servidor; sin datos o sin acceso, el tablero dice «Sin medir todavía».
  const [rankingApi, setRankingApi] = useState<FilaResultados[] | null>(null);
  useEffect(() => {
    if (resultados !== undefined) return;
    let vivo = true;
    fetch("/api/oficina/empresa/resultados", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<{ ranking?: RankingParaTablero }>) : null))
      .then((d) => vivo && setRankingApi(filasDeRanking(d?.ranking)))
      .catch(() => vivo && setRankingApi(null));
    return () => {
      vivo = false;
    };
  }, [resultados]);
  const filasTablero = resultados !== undefined ? resultados : rankingApi;
  const tableroVentas = useMemo(() => armarTablero(filasTablero), [filasTablero]);
  const lideres = useMemo(() => lideresDelTablero(filasTablero), [filasTablero]);

  const abrirCajon = useCallback((c: Cajon) => {
    setBusqueda(null);
    setAgenteAbierto(null);
    setAscensor(false);
    setMenu(false);
    setPestana(c);
    setCajon(c);
  }, []);
  const abrirAgente = useCallback((id: string) => {
    setBusqueda(null);
    setCajon(null);
    setAscensor(false);
    setAgenteAbierto(id);
    setUltimoAgente(id);
  }, []);

  useEffect(() => {
    const abrir = () => abrirCajon("nueva");
    window.addEventListener("oficina:tarea", abrir);
    return () => window.removeEventListener("oficina:tarea", abrir);
  }, [abrirCajon]);

  const irAPiso = useCallback(
    (destino: PisoTorreId, por: "ascensor" | "escalera" | "calle" = "ascensor") => {
      setAscensor(false);
      setMenu(false);
      if (destino === piso && vista === "interior") return;
      // Cambiar de edificio es salir por la calle y entrar por la puerta del otro.
      const calle = por === "calle" || pisoTorre(destino).sede !== pisoTorre(piso).sede || vista !== "interior";
      const llegar = () => {
        setPiso(destino);
        const porLaPuerta = calle && destino === PISO_DE_ENTRADA[pisoTorre(destino).sede];
        setEntrada({ ...(porLaPuerta ? ENTRADA_LOBBY : por === "escalera" ? SALIDA_ESCALERA : SALIDA_ASCENSOR) });
        setCerca(null);
        setVisita(null);
        setVista("interior");
        setVuelo(null);
        const p = pisoTorre(destino);
        setAnuncio(`${SEDES[p.sede].corto}: llegaste al piso ${p.etiqueta}, ${p.nombre}.`);
      };
      if (reducido || modo !== "3d") return llegar();
      setFundido(true);
      window.setTimeout(() => {
        llegar();
        window.setTimeout(() => setFundido(false), 60);
      }, 200);
    },
    [piso, reducido, modo, vista],
  );

  // Desde afuera: el vuelo corto hasta la puerta (sin vuelo con «reducir movimiento»).
  const entrarSede = useCallback(
    (s: Sede) => {
      setMenu(false);
      if (visita || reducido || modo !== "3d") return irAPiso(PISO_DE_ENTRADA[s], "calle");
      setVuelo(s);
      setAnuncio(`Entrando a ${SEDES[s].nombre}.`);
    },
    [visita, reducido, modo, irAPiso],
  );
  const alLlegarSede = useCallback((s: Sede) => irAPiso(PISO_DE_ENTRADA[s], "calle"), [irAPiso]);
  const salirAfuera = useCallback(() => {
    setAscensor(false);
    setMenu(false);
    setCerca(null);
    setVuelo(null);
    setVisita(null);
    setVista("exterior");
    setAnuncio("Estás en la plaza. Elegí la Torre o la Oficina.");
  }, []);
  const visitar = useCallback((lugar: Visita) => {
    if (vuelo || algoAbierto || fundido) return;
    setMenu(false);
    setRespuesta(false);
    focoGuia.current = null;
    navegando.current = true;
    setVisita(lugar);
    setAnuncio(!lugar ? "Vista general de las dos sedes" : lugar === "plaza" ? "Plaza. Elegí con quién hablar." : `${lugar.nombre} · ${lugar.rol}`);
  }, [vuelo, algoAbierto, fundido]);
  useEffect(() => {
    if (!navegando.current) return;
    navegando.current = false;
    contenedor.current?.querySelector<HTMLButtonElement>("[data-inicio-visita]")?.focus({ preventScroll: true });
  }, [visita]);

  // Enter en la vista de afuera: entra a la Torre (si el foco no está en otro control).
  useEffect(() => {
    if (vista !== "exterior" || modo !== "3d") return;
    const tecla = (e: KeyboardEvent) => {
      if (algoAbierto || vuelo || menu || e.defaultPrevented) return;
      if (visita) {
        if (e.key === "Escape") {
          e.preventDefault();
          visitar(visita === "plaza" ? null : "plaza");
        }
        return;
      }
      if (e.key !== "Enter") return;
      const a = document.activeElement;
      if (a && a !== document.body && a !== contenedor.current && /^(BUTTON|A|INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
      e.preventDefault();
      entrarSede("edificio");
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [vista, modo, algoAbierto, vuelo, entrarSede, visita, visitar, menu]);
  // Esc cierra el menú de acciones.
  useEffect(() => {
    if (!menu) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setMenu(false);
      contenedor.current?.querySelector<HTMLButtonElement>(".tr-menu > button")?.focus();
    };
    const afuera = (e: Event) => {
      if (e.target instanceof Element && !e.target.closest(".tr-menu")) setMenu(false);
    };
    window.addEventListener("keydown", tecla);
    document.addEventListener("pointerdown", afuera);
    document.addEventListener("focusin", afuera);
    return () => {
      window.removeEventListener("keydown", tecla);
      document.removeEventListener("pointerdown", afuera);
      document.removeEventListener("focusin", afuera);
    };
  }, [menu]);

  const interactuar = useCallback(
    (c: Cercania, alternativa = false) => {
      if (!c) return;
      if (c.tipo === "agente") abrirAgente(c.persona.agente);
      else if (c.tipo === "ascensor" || c.tipo === "directorio") {
        setCajon(null);
        setAgenteAbierto(null);
        setAscensor(true);
      } else if (c.tipo === "bitacora") abrirCajon("empresa");
      else if (c.tipo === "para-tu-ok") abrirCajon("ok");
      else if (c.tipo === "salida") salirAfuera();
      else if (c.tipo === "escalera") {
        const arriba = pisoVecino(piso, 1);
        const abajo = pisoVecino(piso, -1);
        const destino = alternativa ? abajo : (arriba ?? abajo);
        if (destino) irAPiso(destino, "escalera");
      }
    },
    [abrirAgente, abrirCajon, irAPiso, piso, salirAfuera],
  );

  const elegirPersona = useCallback((p: PersonaTorre) => abrirAgente(p.agente), [abrirAgente]);
  const marcarListo = useCallback(() => setListo(true), []);
  const alFallar = useCallback(() => setModo("plano"), []);

  const agenteVisible = porId.get(agenteAbierto ?? ultimoAgente ?? "") ?? null;
  const areaDelPiso: Area | null = piso === "captacion" ? "bots" : piso === "lobby" ? null : (agentesDePisoTorre(torre.agentes, piso)[0]?.area ?? null);

  const contenidoCajon: Record<Cajon, ReactNode> = {
    ok: (
      <div className="tr-lista">
        {/* 12/12 (bug al abrir una tarjeta): las tarjetas son <li> y sus estilos de detalle (acciones, nota,
            textarea) viven bajo .cz-of-tareas; sin la lista quedaban sueltas y el detalle se veía roto. */}
        {informe.propias.length > 0 && (
          <>
            <h3 className="tr-sub">Tus pedidos, para tu decisión</h3>
            <ul className="cz-of-tareas">{informe.propias.map((t) => renderAprobar(t))}</ul>
          </>
        )}
        {informe.informes.length > 0 && (
          <>
            <h3 className="tr-sub">Informes de la empresa</h3>
            <p className="tr-nota">Los vota el comité de auditoría (calidad, riesgo y marca; dos de tres) y los ejecuta su mano dentro del arnés. No esperan tu OK: si algo no te gusta, usá «Deshacer» en «Empresa y bitácora».</p>
            <ul className="cz-of-tareas">{informe.informes.map((t) => renderEnMarcha(t))}</ul>
          </>
        )}
        {informe.propias.length === 0 && informe.informes.length === 0 && (
          <div className="tr-vacio">
            <p>No hay informes nuevos.</p>
            <p className="tr-sec">Cuando la empresa termine algo, el informe aparece acá y en la bandeja de Dirección.</p>
            <button type="button" className="tr-btn tr-btn-sec" onClick={() => setPestana("nueva")}>
              Dejar una tarea
            </button>
          </div>
        )}
        {colas.repasar.length > 0 && <p className="tr-nota">{colas.repasar.length === 1 ? "1 entrega de Gemini" : `${colas.repasar.length} entregas de Gemini`} todavía pasan por el repaso de Claude antes de llegar acá.</p>}
        {colas.marcha.length > 0 && (
          <>
            <h3 className="tr-sub">En marcha</h3>
            <ul className="cz-of-tareas">{colas.marcha.map((t) => renderEnMarcha(t))}</ul>
          </>
        )}
      </div>
    ),
    empresa: <div className="tr-lista">{empresa}</div>,
    tareas: (
      <div className="tr-lista">
        {resumen}
        {tablero}
      </div>
    ),
    nueva: <div className="tr-lista">{renderFormulario(areaDelPiso)}</div>,
  };

  const en3D = modo === "3d";
  const afuera = en3D && vista === "exterior";
  const adentro = en3D && vista === "interior";
  const guia = visita && visita !== "plaza" ? visita : null;
  const dialogo = guia && {
    recepcion: {
      saludo: "Te puedo acompañar al equipo que atiende las consultas.",
      pregunta: "¿Dónde se revisan los chats?",
      detalle: "En el primer piso, Captación. Elegí a alguien del equipo para ver en qué está trabajando.",
      accion: "Ir a Captación", hacer: () => irAPiso("captacion"),
    },
    operaciones: {
      saludo: colas.marcha.length === 0 ? "No hay tareas en marcha. Podemos visitar al equipo de apoyo." :
        colas.marcha.length === 1 ? "Hay una tarea en marcha. ¿Querés ver el avance?" :
        `Hay ${colas.marcha.length} tareas en marcha. ¿Querés ver el avance?`,
      pregunta: "¿Quién puede ayudarme?",
      detalle: `Hay ${porSede.oficina} personas en la Oficina de apoyo. Desde cada puesto podés abrir la ficha y pedir una tarea.`,
      accion: "Ver tareas", hacer: () => abrirCajon("tareas"),
    },
    direccion: {
      saludo: "Revisemos juntos las entregas para el dueño.",
      pregunta: "¿Hay algo pendiente?",
      detalle: totalOk === 0 ? "No hay entregas pendientes de tu revisión en este momento." : totalOk === 1 ? "Hay una entrega para revisar en el informe." : `Tenés ${totalOk} entregas para revisar en el informe.`,
      accion: "Abrir informe", hacer: () => abrirCajon("ok"),
    },
  }[guia.id];
  const accionesMenu: { texto: string; hacer: () => void }[] = [
    { texto: "Empresa y bitácora", hacer: () => abrirCajon("empresa") },
    { texto: "Tareas", hacer: () => abrirCajon("tareas") },
    { texto: "Nueva tarea", hacer: () => abrirCajon("nueva") },
    ...(!sinWebGL && modo !== "cargando" ? [{ texto: en3D ? "Ver plano" : "Ver en 3D", hacer: () => setModo(en3D ? "plano" : "3d") }] : []),
  ];

  return (
    <section
      ref={(el) => {
        contenedor.current = el;
      }}
      className="tr"
      aria-label="Edificio de la Oficina"
      data-modo={modo}
      data-vista={vista}
    >
      {/* Sólo el lienzo recupera el margen de .of3-seccion. Los controles se adaptan al
          ancho real de la escena, incluso con zoom y en la vista de plano. */}
      <style>{`
        .of3-ancho .tr { min-width: 0; container-type: inline-size; }
        .of3-ancho .tr[data-modo="3d"] {
          margin-inline: calc(-1 * max(16px, env(safe-area-inset-left, 0px)));
          height: clamp(560px, 100svh, 1080px);
        }
        .tr .tr-lienzo-gl canvas { display: block; max-width: none; border: 0; }
        .tr .tr-lienzo-gl canvas[data-guia] { cursor: pointer; }
        .tr .tr-hud { flex-wrap: wrap; z-index: 14; pointer-events: none; }
        .tr .tr-donde[hidden] { display: none; }
        .tr[data-vista="exterior"] .tr-hud { justify-content: flex-end; background: none; }
        .tr .tr-pista-camara { padding: 8px 12px; color: var(--tr-texto-2); font-size: 14px; line-height: 1.45; }
        .tr .tr-donde { pointer-events: none; overflow-wrap: anywhere; }
        .tr .tr-acciones { max-width: 100%; flex-wrap: wrap; align-items: center; }
        .tr .tr-btn { white-space: normal; overflow-wrap: anywhere; max-width: 100%; padding-block: 8px; }
        .tr .tr-menu { margin-inline-start: auto; }
        .tr .tr-menu-lista { max-height: 44svh; overflow-y: auto; min-width: min(224px, 88cqw); }
        .tr .tr-elegir { width: max-content; }
        .tr .tr-elegir-btn b, .tr .tr-piso-actual, .tr .tr-fila b {
          letter-spacing: -0.015em; text-wrap: balance; line-height: 1.3;
        }
        .tr .tr-elegir-sub { line-height: 1.4; font-variant-numeric: tabular-nums; }
        .tr .tr-plaza {
          width: min(560px, calc(100% - 32px)); display: grid; gap: 8px;
          background: var(--tr-sup); border: 1px solid var(--tr-linea-f);
          border-radius: 16px; box-shadow: var(--tr-sombra); padding: 12px 16px;
          max-height: 42%; overflow-y: auto; bottom: 16px;
        }
        .tr-plaza .tr-fila { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
        .tr-plaza .tr-opciones { display: flex; flex-wrap: wrap; gap: 8px; }
        .tr-plaza .tr-opciones .tr-btn { flex: 1 1 120px; padding-inline: 8px; }
        .tr-plaza .tr-fila b { font-weight: 600; color: var(--tr-oro); }
        .tr-plaza p { font-size: 14px; line-height: 1.45; margin: 0; }
        .tr-plaza .tr-guias { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px; }
        .tr-plaza .tr-guias button { display: grid; padding-inline: 2px; gap: 4px; }
        .tr-plaza .tr-guias small { color: var(--tr-texto-2); font-size: 12px; }
        .tr .tr-btn:focus-visible { outline: 2px solid var(--tr-oro); outline-offset: 2px; }
        @container (max-width: 760px) {
          .tr .tr-elegir:not(.tr-plaza) { display: grid; grid-template-columns: 1fr 1fr; bottom: 16px; }
          .tr .tr-elegir:not(.tr-plaza) .tr-elegir-btn { min-height: 48px; padding: 8px; text-align: center; }
          .tr .tr-elegir-btn:last-child { grid-column: 1 / -1; }
          .tr .tr-elegir-btn:last-child .tr-elegir-sub, .tr .tr-elegir-btn kbd { display: none; }
          .tr .tr-plaza { padding: 8px; }
        }
        .tr .tr-elegir-btn { padding: 12px 20px; min-height: 64px; }
        .tr .tr-ayuda { flex-wrap: wrap; gap: 8px; }
        .tr .tr-ayuda p { flex: 1 1 220px; }
        .tr .tr-aviso { max-height: 40%; overflow: auto; padding: 4px; }
        .tr .tr-pestanas { flex-wrap: wrap; }
        .tr .tr-pestanas button { white-space: normal; }
        .tr .tr-acciones .tr-btn, .tr .tr-elegir-btn, .tr .tr-plaza .tr-btn {
          transition: transform 180ms var(--tr-entra), border-color 160ms ease, opacity 160ms ease;
        }
        @media (hover: hover) and (prefers-reduced-motion: no-preference) {
          .tr .tr-elegir-btn:hover, .tr .tr-guias button:hover { transform: perspective(760px) translateY(-2px) rotateX(1.5deg); }
          .tr .tr-elegir-btn:active, .tr .tr-acciones .tr-btn:active { transform: translateY(1px); }
        }
        @media (prefers-reduced-motion: no-preference) {
          .tr .tr-plaza [role="status"] { animation: tr-aparece 180ms var(--tr-entra); }
        }
        @media (prefers-reduced-motion: reduce) {
          .tr .tr-acciones .tr-btn, .tr .tr-elegir-btn, .tr .tr-plaza .tr-btn { transition: none; }
        }
        @container (max-width: 760px) {
          .tr .tr-elegir { width: calc(100% - 32px); flex-direction: column; gap: 8px; }
          .tr .tr-acciones { width: 100%; justify-content: flex-start; }
          .tr .tr-acciones .tr-btn { padding-inline: 12px; }
          .tr .tr-acciones > :first-child { margin-inline-end: auto; }
          .tr .tr-menu { margin-inline-start: 0; }
          .tr .tr-ayuda { padding: 12px; }
          .tr .tr-ayuda .tr-btn { margin-left: auto; }
          .tr .tr-pestanas { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .tr .tr-pestanas button { padding: 4px; text-align: left; }
        }
        @container (max-width: 484px) {
          .tr .tr-menu { margin-inline-start: auto; }
          .tr .tr-acciones > :first-child { flex: 1 1 160px; }
          .tr[data-vista="interior"][data-modo="3d"] .tr-acciones > :first-child { flex-basis: 100%; }
        }
      `}</style>
      {/* Para teclado y lectores: los edificios, los pisos y los agentes del piso, como botones. Se ve al enfocarlo. */}
      {en3D && (
        <nav className="tr-accesible" aria-label="Edificios, pisos y agentes">
          <p>Edificios</p>
          <ul>
            <li>
              <button type="button" aria-current={afuera ? "location" : undefined} onClick={salirAfuera}>
                Ver las dos sedes desde afuera
              </button>
            </li>
            {(["edificio", "oficina"] as const).map((s) => (
              <li key={s}>
                <button type="button" onClick={() => irAPiso(PISO_DE_ENTRADA[s], "calle")}>
                  Entrar a {SEDES[s].nombre}
                </button>
              </li>
            ))}
          </ul>
          {(["edificio", "oficina"] as const).map((s) => (
            <div key={s}>
              <p>Pisos de {SEDES[s].nombre}</p>
              <ul>
                {[...pisosDeSede(s)].reverse().map((p) => (
                  <li key={p.id}>
                    <button type="button" aria-current={adentro && p.id === piso ? "location" : undefined} onClick={() => irAPiso(p.id)}>
                      {p.etiqueta} · {p.nombre}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {adentro && (
            <>
              <p>Agentes en {info.nombre}</p>
              <ul>
                {agentesDePisoTorre(torre.agentes, piso).map((a) => (
                  <li key={a.id}>
                    <button type="button" onClick={() => abrirAgente(a.id)}>
                      {nombreCompleto(a)}: {ETIQUETA_ESTADO_AGENTE[a.estado]}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </nav>
      )}

      <div className="tr-escena" inert={algoAbierto || undefined}>
        {/* Cabecera: dónde estás y qué necesita tu decisión. Una sola fila: lo demás va en «Más». */}
        <header className="tr-hud">
          <div className="tr-donde" hidden={afuera}>
            {adentro ? (
              <>
                <p className="tr-piso-actual">
                  <b className="tr-piso-num">{info.etiqueta}</b>
                  <span>{info.nombre}</span>
                </p>
                <p className="tr-sec">
                  {SEDES[sedeActual].corto} · {estiloDePiso(piso).nombre}
                </p>
                <p className="tr-meta">
                  {resumenActual.personas} personas · {resumenActual.trabajando} trabajando
                  {resumenActual.esperanOk ? ` · ${resumenActual.esperanOk} en auditoría` : ""}
                </p>
              </>
            ) : afuera ? null : (
              <p className="tr-piso-actual">
                <span>Edificio de la Oficina</span>
              </p>
            )}
          </div>
          <div className="tr-acciones" role="toolbar" aria-label="Acciones del edificio">
            <button type="button" className={totalOk > 0 ? "tr-btn" : "tr-btn tr-btn-sec"} onClick={() => abrirCajon("ok")}>
              {PESTANAS[0].texto}
              <span className="tr-cuenta">{totalOk}</span>
            </button>
            <button type="button" className="tr-btn tr-btn-sec" aria-haspopup="dialog" disabled={!!vuelo || fundido} onClick={() => { setMenu(false); setBusqueda(""); }}>
              Agentes
            </button>
            {adentro && (
              <button type="button" className="tr-btn tr-btn-sec" onClick={() => setAscensor(true)}>
                Ascensor
              </button>
            )}
            {adentro && (
              <button type="button" className="tr-btn tr-btn-sec" onClick={salirAfuera}>
                Salir
              </button>
            )}
            <div className="tr-menu">
              <button type="button" className="tr-btn tr-btn-sec" aria-expanded={menu} aria-controls="tr-menu-lista" onClick={() => setMenu((m) => !m)}>
                Más
              </button>
              <ul id="tr-menu-lista" className="tr-menu-lista" data-abierto={menu} hidden={!menu}>
                {afuera && <li className="tr-pista-camara">{tactil ? "Arrastrá para mirar y pellizcá para acercar." : "Arrastrá para mirar y usá la rueda para acercar."}</li>}
                {accionesMenu.map((a) => (
                  <li key={a.texto}>
                    <button
                      type="button"
                      className="tr-menu-item"
                      onClick={() => {
                        setMenu(false);
                        a.hacer();
                      }}
                    >
                      {a.texto}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </header>

        {modo === "cargando" && (
          <div className="tr-progreso" role="status">
            <span>Abriendo el edificio…</span>
          </div>
        )}
        {en3D && (
          <Torre3D
            vista={vista}
            vuelo={vuelo}
            visita={visita}
            focoGuia={focoGuia}
            hablar={visitar}
            alElegirSede={(s) => { if (!visita && !algoAbierto && !vuelo && !menu) entrarSede(s); }}
            alLlegarSede={alLlegarSede}
            tablero={tableroVentas}
            lideres={lideres}
            piso={piso}
            planta={planta}
            entrada={entrada}
            calidad={calidad}
            reducido={reducido}
            activa={visible}
            pausado={algoAbierto || menu || fundido}
            paraTuOk={totalOk}
            bitacora={bitacora}
            directorio={directorio}
            joystick={joystick}
            contenedor={contenedor}
            alCambiarCercania={setCerca}
            alInteractuar={interactuar}
            alElegirPersona={elegirPersona}
            alListo={marcarListo}
            alFallar={alFallar}
            alPerderContexto={alFallar}
          />
        )}
        {sinWebGL && <p role="status" className="tr-nota">Este navegador muestra el plano de los dos edificios con los mismos agentes.</p>}
        {modo === "plano" && <TorrePlano agentes={torre.agentes} actual={piso} alAbrir={(a) => abrirAgente(a.id)} alIr={sinWebGL ? null : (p) => (setModo("3d"), irAPiso(p, "calle"))} />}

        {en3D && <div className="tr-fundido" data-on={fundido} aria-hidden="true" />}

        {/* Afuera: elegir a dónde entrar. Enter entra a la Torre. */}
        {afuera && listo && !vuelo && visita && (
          <div className="tr-elegir tr-plaza" role="region" aria-label="Conversaciones en la plaza">
            <div className="tr-fila">
              <b>{guia ? `${guia.nombre} · ${guia.rol}` : "¿Con quién querés hablar?"}</b>
              <button type="button" className="tr-btn tr-btn-sec" onClick={() => visitar(guia ? "plaza" : null)}>
                {guia ? "Volver" : "Salir"}
              </button>
            </div>
            {guia && dialogo ? (
              <>
                <p role="status">{respuesta ? dialogo.detalle : dialogo.saludo}</p>
                <div className="tr-opciones">
                  <button type="button" data-inicio-visita className="tr-btn tr-btn-sec" onClick={() => setRespuesta(!respuesta)}>
                    {respuesta ? "Ver saludo" : dialogo.pregunta}
                  </button>
                  {guia.id === "operaciones" && <button type="button" className="tr-btn tr-btn-sec" onClick={() => irAPiso("apoyo")}>Ir a Apoyo</button>}
                  <button type="button" className="tr-btn" onClick={dialogo.hacer}>{dialogo.accion}</button>
                </div>
              </>
            ) : (
              <div className="tr-guias">
                {GUIAS.map((g, i) => (
                  <button
                    type="button" key={g.id} className="tr-btn tr-btn-sec"
                    data-inicio-visita={i === 0 || undefined}
                    onFocus={e => { if (e.currentTarget.matches(":focus-visible")) focoGuia.current = g; }}
                    onBlur={() => { focoGuia.current = null; }}
                    onMouseEnter={() => { focoGuia.current = g; }}
                    onMouseLeave={e => { if (!e.currentTarget.matches(":focus-visible")) focoGuia.current = null; }}
                    onClick={() => visitar(g)}
                  >
                    {g.nombre}<small>{g.rol}</small>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {afuera && listo && !vuelo && !visita && (
          <div className="tr-elegir" role="group" aria-label="Elegí a dónde entrar">
            <button type="button" className="tr-btn tr-elegir-btn" onClick={() => entrarSede("edificio")}>
              <span>
                <b>Entrar a la Torre</b>
                <span className="tr-elegir-sub">
                  {porSede.edificio} agentes · {PISOS_TORRE.length} pisos
                </span>
              </span>
              {!tactil && <kbd>Enter</kbd>}
            </button>
            <button type="button" className="tr-btn tr-btn-sec tr-elegir-btn" onClick={() => entrarSede("oficina")}>
              <span>
                <b>Ir a la Oficina</b>
                <span className="tr-elegir-sub">
                  {porSede.oficina} agentes · cochera y {PISOS_OFICINA.length - 1} planta
                </span>
              </span>
            </button>
            <button type="button" data-inicio-visita className="tr-btn tr-btn-sec tr-elegir-btn" onClick={() => visitar("plaza")}>
              <span><b>Explorar la plaza</b><span className="tr-elegir-sub">Hablar con los guías</span></span>
            </button>
          </div>
        )}

        {adentro && listo && !ayuda && <AvisoCerca cerca={cerca} piso={piso} agentes={porId} tactil={tactil} alInteractuar={interactuar} />}
        {adentro && tactil && <Palanca valor={joystick} />}
        {adentro && listo && ayuda && (
          <div className="tr-ayuda" role="status">
            {tactil ? (
              <p>Caminá con la palanca. Arrastrá para mirar, pellizcá para acercar y tocá a alguien para hablar.</p>
            ) : (
              <p>
                <kbd>W</kbd>
                <kbd>A</kbd>
                <kbd>S</kbd>
                <kbd>D</kbd> o flechas para caminar · arrastrá para mirar · rueda para acercar · clic en el piso para ir · <kbd>E</kbd> para hablar
              </p>
            )}
            <button
              type="button"
              className="tr-btn tr-btn-sec"
              onClick={() => {
                setAyuda(false);
                try {
                  window.localStorage.setItem("torre-ayuda", "vista");
                } catch {}
              }}
            >
              Entendido
            </button>
          </div>
        )}
      </div>

      <p className="cz-sr" aria-live="polite">
        {anuncio}
      </p>

      {buscando && <DirectorioAgentes
        inicial={busqueda}
        agentes={torre.agentes}
        alAbrir={abrirAgente}
        alIr={en3D ? (p) => { setBusqueda(null); irAPiso(p); } : null}
        alCerrar={() => setBusqueda(null)}
      />}
      <PanelAgente agente={agenteVisible} abierto={!!agenteAbierto} tareas={tareas} motor={motor} alCerrar={() => setAgenteAbierto(null)} alMandar={alMandarAAgente} />
      <PanelAscensor abierto={ascensor} actual={piso} agentes={torre.agentes} alElegir={(p) => irAPiso(p, "ascensor")} alCerrar={() => setAscensor(false)} alSalir={salirAfuera} />
      <CajonLateral abierto={!!cajon} pestana={pestana} alPestana={setPestana} alCerrar={() => setCajon(null)} contenido={contenidoCajon} paraTuOk={totalOk} />
    </section>
  );
}
