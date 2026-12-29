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
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import type { EstadoEmpresa as EstadoMotor } from "@/lib/oficina/empresa/tipos";
import type { ResultadoEnvio } from "@/components/oficina/edificio-oficina";
import { cargarConReintento, clasificarGPU, elegirModoInicial, type CalidadEscena } from "@/lib/oficina/capacidad";
import { pisoDeArea, type GastoEmpresa } from "@/lib/oficina/edificio-datos";
import { cajonInforme, entregasParaOk } from "@/lib/oficina/panel";
import { direccionDeBorrador, prepararBorrador } from "@/lib/cerebro/traspaso";
import { avisoTextoLargo } from "@/lib/jarvis/largo";
import { MAX_PEDIDO_AGENTE, SUGERENCIAS, enlaceJarvis, iniciales, pedidoParaJarvis, type Pregunta } from "@/lib/oficina/recorrido";
import { colasDeTareas, type Area, type TareaOficina } from "@/lib/oficina/reglas";
import {
  COLOR_ESTADO_AGENTE,
  ENTRADA_LOBBY,
  FILTROS_PUESTOS,
  PISOS_TORRE,
  PISO_DE_ENTRADA,
  SALIDA_ASCENSOR,
  SALIDA_ESCALERA,
  actividadLeida,
  agentesDePisoTorre,
  buscarPuestos,
  contarPuestos,
  estadoTorre,
  listaDePuestos,
  nombreCompleto,
  pisoTorre,
  pisoVecino,
  pisosDeSede,
  plantaDePiso,
  recibePedidos,
  respuestaRapida,
  resumenPiso,
  resumenPuestos,
  textoDeEstado,
  textoDePiso,
  ultimaEntrega,
  type AgenteTorre,
  type Cercania,
  type FiltroPuestos,
  type PersonaTorre,
  type PisoTorreId,
  type PuntoDeVistaTorre,
} from "@/lib/oficina/torre";
import type { Joystick, LineaPiso, Torre3DProps } from "@/components/oficina/torre-3d";
import { GUIAS, SEDES, type Guia, type Sede, type Visita } from "@/lib/oficina/ciudad";
import { armarTablero, conDespachos, estiloDePiso, filasDeRanking, lideresDelTablero, type FilaResultados, type RankingParaTablero } from "@/lib/oficina/torre-vida";

function SinEscena({ alFallar }: Torre3DProps) {
  useEffect(alFallar, [alFallar]);
  return null;
}

const Torre3D = dynamic<Torre3DProps>(() => cargarConReintento(() => import("@/components/oficina/torre-3d")).catch(() => SinEscena), {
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
  /** Si viene, la lista de puestos se abre sola con esto ya buscado. */
  buscar?: string;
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
  useLayoutEffect(() => {
    if (!abierto) return;
    const previo = document.activeElement as HTMLElement | null;
    const el = ref.current;
    const vuelta = previo?.closest(".tr-menu")?.querySelector<HTMLElement>("button") ?? previo;
    const enfocables = () => Array.from(el?.querySelectorAll<HTMLElement>("button, a[href], textarea, input, select, summary, [tabindex]") ?? [])
      .filter((e) => e.tabIndex >= 0 && !e.matches(":disabled") && e.getClientRects().length);
    (el?.querySelector<HTMLElement>("[data-foco]") ?? enfocables()[0])?.focus();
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
      el?.removeEventListener("keydown", tecla);
      // Primero React levanta el inert del panel anterior y después se restaura el foco.
      queueMicrotask(() => {
        if (vuelta?.isConnected && !vuelta.closest("[inert]")) vuelta.focus({ preventScroll: true });
      });
    };
  }, [abierto, ref]);
}

function Punto({ estado }: { estado: AgenteTorre["estado"] }) {
  return <i className="tr-punto" aria-hidden="true" style={{ background: COLOR_ESTADO_AGENTE[estado] }} />;
}

// Señalética lineal de la costanera. Los nombres y cifras siguen siendo texto seleccionable.
const TRAZOS = {
  torre: "M2 21h20M5 21V5l10-3v19m0-13 5 2v11M9 7v1m3-2v1m-3 4v1m3-2v1m-3 4v1m3-2v1",
  oficina: "M2 21h20M4 21V7h16v14M3 7h18M8 7V4h8v3M8 21v-5h8v5M8 11h2m4 0h2",
  plaza: "M10 20a8 8 0 1 1 8-8l2 5-5-1a8 8 0 0 1-5 1M7 10h.1M11 10h.1M15 10h.1",
  lugar: "M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 1 1 14 0Zm-4 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z",
  buscar: "M16.5 10a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0Zm-2 5 6 6",
  ir: "M4 12h16m-7-7 7 7-7 7",
  informe: "M6 3h8l4 4v14H6ZM14 3v5h4M9 12h6m-6 4h4",
  ascensor: "M4 9l4-4 4 4M8 5v14m4-4 4 4 4-4m-4 4V5",
  salir: "M11 4H4v16h7m-2-8h12m-5-5 5 5-5 5",
  mas: "M4 12h.5M12 12h.5M20 12h.5",
};
function Senal({ tipo }: { tipo: keyof typeof TRAZOS }) {
  return <svg className="tr-senal" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={TRAZOS[tipo]} /></svg>;
}

// --- Panel del agente -----------------------------------------------------------------------------

interface Mensaje {
  de: "vos" | "agente";
  texto: string;
}

export function PanelAgente({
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
  const avisoLargo = avisoTextoLargo(texto, MAX_PEDIDO_AGENTE);
  // Sin leer la empresa no se sabe si está libre ni si entregó algo.
  const leida = actividadLeida(motor);

  const preguntar = (p: Pregunta, t: string) => {
    if (!agente) return;
    const r = respuestaRapida(agente, p, leida);
    setCharla((c) => ({ ...c, [agente.id]: [...(c[agente.id] ?? []), { de: "vos" as const, texto: t }, { de: "agente" as const, texto: r }].slice(-8) }));
  };

  const mandar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agente?.area || enviando || avisoLargo) return;
    if (!texto.trim()) return setResultado({ ok: false, texto: "Escribí el pedido antes de mandarlo." });
    setEnviando(true);
    setResultado(null);
    const r = await alMandar(agente.area, nombre, texto);
    setEnviando(false);
    setResultado(r);
    if (r.ok) setTexto("");
  };

  // Rubros separados: el pedido a un agente de un negocio se abre en el Jarvis de ese negocio, no en el de los cuatro.
  const abrirEnSuJarvis = () => {
    if (!agente?.area || !agente.rubro) return;
    if (!prepararBorrador("Jarvis", { texto: pedidoParaJarvis(agente.area, nombre, texto), perfil: agente.rubro })) {
      setResultado({ ok: false, texto: "No se pudo abrir en Jarvis. Quitá datos personales y claves, o revisá que el navegador permita guardar en esta pestaña." });
      return;
    }
    window.location.assign(direccionDeBorrador("Jarvis", agente.rubro));
  };

  return (
    <aside ref={ref} className="tr-panel" data-abierto={abierto} role="dialog" data-sin-entrada aria-modal="true" aria-labelledby={titulo} aria-hidden={!abierto} inert={!abierto}>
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
              <b>{agente.previsto ? "Puesto previsto" : textoDeEstado(agente.estado, leida)}</b>
              <span className="tr-meta">
                Piso {pisoTorre(agente.piso).etiqueta} · {pisoTorre(agente.piso).nombre}
                {agente.equipo > 1 ? ` · equipo de ${agente.equipo}` : ""}
              </span>
            </p>
            {agente.previsto ? (
              <p className="tr-sec">Esta especialidad está en diseño. Todavía no tiene un agente asignado ni recibe pedidos.</p>
            ) : (
              <>
                <section className="tr-bloque" aria-label="Qué está haciendo">
                  <h3>Qué está haciendo</h3>
                  <p>{agente.tarea ?? (agente.estado !== "en_pausa" ? "Sin tarea con título." : leida ? "Nada ahora. Está libre para lo que le pidas." : "No pude leer sus tareas ahora. Probá recargar en un rato.")}</p>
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
                    <p className="tr-sec">{leida ? "Todavía no entregó nada." : "No pude leer sus entregas ahora."}</p>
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
                      aria-invalid={!!avisoLargo}
                      aria-describedby={avisoLargo ? `${titulo}-largo` : undefined}
                      onChange={(e) => setTexto(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void mandar(e);
                      }}
                      placeholder={`Ej.: ${agente.rubro ? "Revisá las últimas charlas del bot y marcá las respuestas flojas." : "Armame un borrador para la semana que viene."}`}
                    />
                    <p className="tr-meta">Va a la mesa de entrada de su sector. El resultado vuelve para tu decisión.</p>
                    {avisoLargo && (
                      <p id={`${titulo}-largo`} className="tr-err" role="status">
                        {avisoLargo}
                      </p>
                    )}
                    <div className="tr-fila">
                      <button type="submit" className="tr-btn" disabled={enviando || !!avisoLargo} aria-busy={enviando}>
                        {enviando ? "Mandando…" : "Mandar pedido"}
                      </button>
                      {avisoLargo ? null : agente.rubro ? (
                        <button type="button" className="tr-btn tr-btn-sec" onClick={abrirEnSuJarvis}>
                          Abrir en Jarvis
                        </button>
                      ) : (
                        <a className="tr-btn tr-btn-sec" href={enlaceJarvis(agente.area, nombre, texto)}>
                          Abrir en Jarvis
                        </a>
                      )}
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
              </>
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
  leida,
  alElegir,
  alCerrar,
  alSalir,
}: {
  abierto: boolean;
  actual: PisoTorreId;
  agentes: AgenteTorre[];
  /** Falso si no se pudo leer la empresa (`actividadLeida`). */
  leida: boolean;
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
    <section ref={ref} className="tr-ascensor" data-abierto={abierto} role="dialog" data-sin-entrada aria-modal="true" aria-labelledby={titulo} aria-hidden={!abierto} inert={!abierto}>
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
          const aca = p.id === actual;
          return (
            <li key={p.id}>
              <button type="button" className="tr-piso-btn" aria-current={aca ? "location" : undefined} onClick={() => alElegir(p.id)} data-foco={aca ? "" : undefined}>
                <b className="tr-piso-num">{p.etiqueta}</b>
                <span>
                  <span className="tr-piso-nombre">{p.nombre}</span>
                  <span className="tr-meta">
                    {textoDePiso(resumenPiso(agentes, p.id), leida)}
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
          Salir a la costanera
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
    if (!d && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const n = e.key === "Home" ? 0
      : e.key === "End" ? PESTANAS.length - 1
      : (i + d + PESTANAS.length) % PESTANAS.length;
    alPestana(PESTANAS[n].id);
    pestanas.current[n]?.focus();
  };
  return (
    <aside ref={ref} className="tr-panel tr-cajon" data-abierto={abierto} role="dialog" data-sin-entrada aria-modal="true" aria-labelledby={titulo} aria-hidden={!abierto} inert={!abierto}>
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

// El plano y la lista de puestos comparten los mismos botones y las mismas fichas.

interface PlanoProps {
  agentes: AgenteTorre[];
  /** Falso si no se pudo leer la empresa: los números de actividad no se muestran. */
  actividadComprobada: boolean;
  actual: PisoTorreId;
  alAbrir: (a: AgenteTorre) => void;
  alIr: ((p: PisoTorreId) => void) | null;
  /** Lo que ya viene buscado al abrir. */
  inicial?: string;
}

/** Un puesto de la lista. `lugar`: dónde está, cuando no lo dice el encabezado del piso. */
function FilaPuesto({ a, leida, lugar, alAbrir }: { a: AgenteTorre; leida: boolean; lugar?: string; alAbrir: (a: AgenteTorre) => void }) {
  return (
    <button type="button" className="tr-agente" data-previsto={a.previsto || undefined} onClick={() => alAbrir(a)}>
      <Punto estado={a.estado} />
      <span className="tr-agente-nombre">{nombreCompleto(a)}</span>
      <span className="tr-meta">
        {a.previsto && "Puesto previsto · "}{textoDeEstado(a.estado, leida)}
        {a.equipo > 1 ? ` · equipo de ${a.equipo}` : ""} · {recibePedidos(a) ? "Recibe pedidos" : "Solo consulta"}
      </span>
      {lugar && <span className="tr-meta">{lugar}</span>}
    </button>
  );
}

export function TorrePlano({ agentes, actividadComprobada, actual, alAbrir, alIr, inicial = "" }: PlanoProps) {
  const [busqueda, setBusqueda] = useState(inicial);
  const [filtro, setFiltro] = useState<FiltroPuestos>("todos");
  // Cada número cuenta dentro de lo buscado: es lo que se ve al tocar ese filtro.
  const buscados = buscarPuestos(agentes, busqueda);
  const cuentas = contarPuestos(buscados, actividadComprobada);
  const visibles = buscarPuestos(agentes, busqueda, filtro);
  const { enActividad, sedes } = listaDePuestos(visibles, filtro !== "todos" || busqueda.trim() !== "");
  return (
    <div className="tr-plano">
      <label className="tr-buscar">
        <span>Buscá por nombre, rubro, rol o piso</span>
        <input type="search" data-foco value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
      </label>
      <div className="tr-fila tr-filtros" role="group" aria-label="Filtrar puestos">
        {FILTROS_PUESTOS.map((f) => (
          <button key={f.id} type="button" className="tr-btn tr-btn-sec" aria-pressed={filtro === f.id} onClick={() => setFiltro(f.id)}>
            {f.etiqueta} {cuentas[f.id] !== null && <span className="tr-cuenta">{cuentas[f.id]}</span>}
          </button>
        ))}
      </div>
      {!actividadComprobada && <p className="tr-sec">No pude leer toda la empresa ahora: puede haber más puestos en actividad o en auditoría. Probá recargar en un rato.</p>}
      <p role="status" className="tr-sec">
        {resumenPuestos(visibles.length, busqueda, filtro, actividadComprobada, buscados.length)}
      </p>
      {enActividad.length > 0 && (
        <section className="tr-plano-sede" aria-labelledby="tr-plano-ahora">
          <h2 id="tr-plano-ahora" className="tr-plano-titulo">En actividad ahora</h2>
          <ul className="tr-plano-ahora">
            {enActividad.map((a) => (
              <li key={a.id}>
                <FilaPuesto a={a} leida={actividadComprobada} lugar={`${SEDES[a.sede].corto} · Piso ${pisoTorre(a.piso).etiqueta} · ${pisoTorre(a.piso).nombre}`} alAbrir={alAbrir} />
                {alIr && (
                  <button type="button" className="tr-btn tr-btn-sec" onClick={() => alIr(a.piso)} aria-label={`Ir en 3D al piso de ${nombreCompleto(a)}`}>
                    Ir en 3D
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {sedes.map(({ sede, pisos }) => (
        <div key={sede} className="tr-plano-sede">
          <h2 className="tr-plano-titulo">
            {SEDES[sede].nombre}
            <span className="tr-sec">{SEDES[sede].bajada}</span>
          </h2>
          {pisos.map(({ piso: p, agentes: propios }) => (
            <section key={p.id} className="tr-plano-piso" aria-labelledby={`tr-plano-${p.id}`} data-actual={p.id === actual}>
              <header>
                <b className="tr-piso-num">{p.etiqueta}</b>
                <div>
                  <h3 id={`tr-plano-${p.id}`}>{p.nombre}</h3>
                  <p className="tr-meta">
                    {estiloDePiso(p.id).nombre} · {textoDePiso(resumenPiso(agentes, p.id), actividadComprobada)}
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
                      <FilaPuesto a={a} leida={actividadComprobada} alAbrir={alAbrir} />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      ))}
    </div>
  );
}

function Puestos({ alCerrar, conFicha, ...plano }: PlanoProps & { alCerrar: () => void; conFicha: boolean }) {
  const ref = useRef<HTMLElement>(null);
  useDialogo(true, ref, alCerrar);
  return (
    <aside ref={ref} className="tr-panel tr-cajon tr-puestos" data-abierto="true" role="dialog" data-sin-entrada aria-label="Puestos" aria-modal="true" inert={conFicha}>
      <header className="tr-panel-cab">
        <h2>Puestos</h2>
        <button type="button" className="tr-btn tr-btn-sec" onClick={alCerrar}>Cerrar</button>
      </header>
      <TorrePlano {...plano} />
    </aside>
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
    principal = a?.previsto ? `Ver puesto de ${a.nombre}` : `Hablar con ${cerca.persona.titular && a ? nombreCompleto(a) : cerca.persona.nombre}`;
  } else if (cerca.tipo === "ascensor") principal = "Llamar al ascensor";
  else if (cerca.tipo === "directorio") principal = "Ver el directorio de pisos";
  else if (cerca.tipo === "bitacora") principal = "Abrir la bitácora del Director";
  else if (cerca.tipo === "para-tu-ok") principal = "Ver el informe para el dueño";
  else if (cerca.tipo === "salida") principal = "Salir a la costanera";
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

export function TorreOficina({ sector, buscar = "", tareas, gasto, motor, renderEnMarcha, renderAprobar, renderFormulario, alMandarAAgente, resumen, tablero, empresa, resultados }: TorreOficinaProps) {
  const contenedor = useRef<HTMLElement | null>(null);
  const joystick = useRef<Joystick>({ x: 0, y: 0 });
  const [piso, setPiso] = useState<PisoTorreId>(() => pisoDeSector(sector));
  const [entrada, setEntrada] = useState<PuntoDeVistaTorre>(() => (pisoDeSector(sector) === "lobby" ? { ...ENTRADA_LOBBY } : { ...SALIDA_ASCENSOR }));
  const [modo, setModo] = useState<"cargando" | "3d" | "plano">("cargando");
  const [sinWebGL, setSinWebGL] = useState(false);
  const [fallo, setFallo] = useState(false);
  const [calidad, setCalidad] = useState<CalidadEscena>("media");
  const [reducido, setReducido] = useState(false);
  const [tactil, setTactil] = useState(false);
  const [visible, setVisible] = useState(true);
  const [listo, setListo] = useState(false);
  const [cerca, setCerca] = useState<Cercania>(null);
  const [agenteAbierto, setAgenteAbierto] = useState<string | null>(null);
  const [ultimoAgente, setUltimoAgente] = useState<string | null>(null);
  const [ascensor, setAscensor] = useState(false);
  const [puestos, setPuestos] = useState(() => buscar !== "");
  // Lo buscado desde el Cerebro vale para la primera vez: después la lista se abre entera.
  const [buscado, setBuscado] = useState(buscar);
  const [cajon, setCajon] = useState<Cajon | null>(null);
  const [pestana, setPestana] = useState<Cajon>("ok");
  const [fundido, setFundido] = useState(false);
  const [anuncio, setAnuncio] = useState("");
  const [ayuda, setAyuda] = useState(true);
  // Primero se ve de afuera (la costanera); con un sector pedido se entra directo.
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
  const leida = actividadLeida(motor);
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
        return { etiqueta: p.etiqueta, nombre: p.nombre, detalle: leida ? `${r.personas} personas · ${r.trabajando} trabajando` : `${r.personas} personas` };
      }),
    [torre.agentes, leida],
  );

  const algoAbierto = !!agenteAbierto || ascensor || !!cajon || puestos;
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
    setPuestos(false);
    setAgenteAbierto(null);
    setAscensor(false);
    setMenu(false);
    setPestana(c);
    setCajon(c);
  }, []);
  const abrirAgente = useCallback((id: string) => {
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
    setAnuncio("Estás afuera, en la costanera. Elegí la Torre o la Oficina.");
  }, []);
  const guiaDeRegreso = useRef<Guia["id"] | null>(null);
  const visitar = useCallback((lugar: Visita) => {
    if (vuelo || algoAbierto || fundido) return;
    setMenu(false);
    setRespuesta(false);
    focoGuia.current = null;
    guiaDeRegreso.current = lugar === "plaza" && visita && visita !== "plaza" ? visita.id : null;
    navegando.current = true;
    setVisita(lugar);
    setAnuncio(!lugar ? "Vista general de la costanera" : lugar === "plaza" ? "Plaza. Elegí con quién hablar." : `${lugar.nombre} · ${lugar.rol}`);
  }, [vuelo, algoAbierto, fundido, visita]);
  useEffect(() => {
    if (!navegando.current) return;
    navegando.current = false;
    const id = guiaDeRegreso.current;
    const anterior = id && contenedor.current?.querySelector<HTMLButtonElement>(`[data-guia="${id}"]`);
    (anterior || contenedor.current?.querySelector<HTMLButtonElement>("[data-inicio-visita]"))?.focus({ preventScroll: true });
  }, [visita]);

  // Al reemplazar los botones de viaje, conservar un punto de entrada al recorrido.
  const vistaAnterior = useRef(vista);
  useEffect(() => {
    if (vistaAnterior.current === vista) return;
    vistaAnterior.current = vista;
    contenedor.current?.focus({ preventScroll: true });
  }, [vista]);

  // Enter en la vista de afuera: entra a la Torre (si el foco no está en otro control).
  useEffect(() => {
    if (vista !== "exterior" || modo !== "3d" || !visible || !listo) return;
    const tecla = (e: KeyboardEvent) => {
      if (algoAbierto || vuelo || menu || fundido || e.defaultPrevented || e.repeat || e.altKey || e.metaKey || e.ctrlKey) return;
      if (visita) {
        if (e.key === "Escape") {
          e.preventDefault();
          visitar(visita === "plaza" ? null : "plaza");
        }
        return;
      }
      if (e.key !== "Enter") return;
      const a = document.activeElement;
      if (a && a !== document.body && a !== contenedor.current) return;
      e.preventDefault();
      entrarSede("edificio");
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [vista, modo, visible, listo, algoAbierto, vuelo, entrarSede, visita, visitar, menu, fundido]);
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
  const alFallar = useCallback(() => {
    setPuestos(false);
    setListo(false);
    setFallo(true);
    setVuelo(null);
    setModo("plano");
  }, []);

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
        {colas.repasar.length > 0 && <p className="tr-nota">{colas.repasar.length === 1 ? "Una entrega está en revisión." : `${colas.repasar.length} entregas están en revisión.`}</p>}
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
      detalle: `Hay ${porSede.oficina} personas en la Oficina de apoyo. Abrí la ficha de cada puesto para ver qué hace y si recibe pedidos.`,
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
      tabIndex={-1}
      aria-label="Edificio de la Oficina"
      data-modo={modo}
      data-vista={vista}
    >
      <div className="tr-escena" inert={algoAbierto || undefined}>
        {/* Cabecera: dónde estás y qué necesita tu decisión. Una sola fila: lo demás va en «Más». */}
        <header className="tr-hud">
          {afuera && (
            <div className="tr-ubicacion" key={guia?.id ?? (visita ? "plaza" : "costa")}>
              <Senal tipo="lugar" />
              <span>{visita ? "Plaza" : "Costanera"}</span>
              <span className="tr-ubicacion-dato">
                {guia ? guia.nombre : visita ? "Guías" : `${torre.agentes.length} puestos`}
              </span>
            </div>
          )}
          <div className="tr-donde" hidden={afuera}>
            {adentro ? (
              <>
                <b className="tr-piso-num">{info.etiqueta}</b>
                <p className="tr-piso-actual">{info.nombre}</p>
                <p className="tr-sec">
                  {SEDES[sedeActual].corto} · {estiloDePiso(piso).nombre}
                </p>
                <p className="tr-meta">{textoDePiso(resumenPiso(torre.agentes, piso), leida)}</p>
              </>
            ) : afuera ? null : (
              <p className="tr-piso-actual">
                <span>Edificio de la Oficina</span>
              </p>
            )}
          </div>
          <div className="tr-acciones" role="group" aria-label="Acciones del edificio">
            {en3D && (
              <button type="button" className="tr-btn tr-btn-sec" aria-label="Puestos" title="Puestos" aria-haspopup="dialog" onClick={() => (setBuscado(""), setPuestos(true))}>
                <Senal tipo="buscar" />
                <span className="tr-leyenda">Puestos</span>
              </button>
            )}
            <button type="button" className={totalOk > 0 ? "tr-btn" : "tr-btn tr-btn-sec"} aria-label={`${PESTANAS[0].texto} · ${totalOk} pendientes`} title={PESTANAS[0].texto} aria-haspopup="dialog" onClick={() => abrirCajon("ok")}>
              <Senal tipo="informe" />
              <span>Informe</span>
              <span className="tr-cuenta">{totalOk}</span>
            </button>
            {adentro && (
              <button type="button" className="tr-btn tr-btn-sec" aria-label="Ascensor" title="Ascensor" aria-haspopup="dialog" onClick={() => setAscensor(true)}>
                <Senal tipo="ascensor" />
                <span className="tr-leyenda">Ascensor</span>
              </button>
            )}
            {adentro && (
              <button type="button" className="tr-btn tr-btn-sec" aria-label="Salir a la costanera" title="Salir a la costanera" onClick={salirAfuera}>
                <Senal tipo="salir" />
                <span className="tr-leyenda">Salir</span>
              </button>
            )}
            <div className="tr-menu">
              <button type="button" className="tr-btn tr-btn-sec" aria-label="Más" title="Más" aria-expanded={menu} aria-controls="tr-menu-lista" onClick={() => setMenu((m) => !m)}>
                <Senal tipo="mas" />
                <span className="tr-leyenda">Más</span>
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
        {fallo && modo === "plano" && <p role="status" className="tr-nota">No se pudo cargar el recorrido. Podés consultar todos los puestos en el plano.</p>}
        {modo === "plano" && <TorrePlano inicial={buscado} agentes={torre.agentes} actividadComprobada={leida} actual={piso} alAbrir={(a) => abrirAgente(a.id)} alIr={sinWebGL ? null : (p) => (setModo("3d"), irAPiso(p, "calle"))} />}

        {en3D && <div className="tr-fundido" data-on={fundido} aria-hidden="true" />}

        {/* Afuera: elegir a dónde entrar. Enter entra a la Torre. */}
        {afuera && listo && !vuelo && visita && (
          <div className="tr-elegir tr-plaza" key={guia?.id ?? "plaza"} role="region" aria-label="Conversaciones en la plaza">
            <div className="tr-fila">
              <b>{guia ? `${guia.nombre} · ${guia.rol}` : "¿Con quién querés hablar?"}</b>
              <button type="button" className="tr-btn tr-btn-sec" onClick={() => visitar(guia ? "plaza" : null)}>
                {guia ? "Volver" : "Salir"}
              </button>
            </div>
            {guia && dialogo ? (
              <>
                <p role="status" key={String(respuesta)}>{respuesta ? dialogo.detalle : dialogo.saludo}</p>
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
                    data-guia={g.id}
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
          <div className="tr-elegir tr-destinos" role="group" aria-label="Elegí a dónde entrar">
            <button type="button" className="tr-btn tr-elegir-btn" onClick={() => entrarSede("edificio")}>
              <Senal tipo="torre" />
              <span>
                <b>Entrar a la Torre</b>
                <span className="tr-elegir-sub">{porSede.edificio} puestos · {PISOS_TORRE.length} pisos</span>
              </span>
              {!tactil && <kbd>Enter</kbd>}
            </button>
            <button type="button" className="tr-btn tr-btn-sec tr-elegir-btn" onClick={() => entrarSede("oficina")}>
              <Senal tipo="oficina" />
              <span>
                <b>Ir a la Oficina</b>
                <span className="tr-elegir-sub">{porSede.oficina} puestos · cochera</span>
              </span>
              <Senal tipo="ir" />
            </button>
            <button type="button" data-inicio-visita className="tr-btn tr-btn-sec tr-elegir-btn" onClick={() => visitar("plaza")}>
              <Senal tipo="plaza" />
              <span><b>Explorar la plaza</b><span className="tr-elegir-sub">Hablar con los guías</span></span>
              <Senal tipo="ir" />
            </button>
          </div>
        )}

        {adentro && listo && (
          <div className="tr-recorrido">
            {tactil && <Palanca valor={joystick} />}
            {ayuda ? (
              <div className="tr-ayuda" role="status">
                {tactil ? (
                  <p>Usá la palanca para caminar. Arrastrá para mirar y tocá a alguien para hablar.</p>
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
            ) : <AvisoCerca cerca={cerca} piso={piso} agentes={porId} tactil={tactil} alInteractuar={interactuar} />}
          </div>
        )}
      </div>

      <p className="cz-sr" aria-live="polite">
        {anuncio}
      </p>

      {/* En el plano, la misma lista ya está en la página: no se repite encima. */}
      {puestos && modo !== "plano" && (
        <Puestos
          agentes={torre.agentes}
          actividadComprobada={leida}
          actual={piso}
          inicial={buscado}
          conFicha={!!agenteAbierto}
          alCerrar={() => setPuestos(false)}
          alAbrir={(a) => abrirAgente(a.id)}
          alIr={(p) => {
            setPuestos(false);
            irAPiso(p);
          }}
        />
      )}
      <PanelAgente agente={agenteVisible} abierto={!!agenteAbierto} tareas={tareas} motor={motor} alCerrar={() => setAgenteAbierto(null)} alMandar={alMandarAAgente} />
      <PanelAscensor abierto={ascensor} actual={piso} agentes={torre.agentes} leida={leida} alElegir={(p) => irAPiso(p, "ascensor")} alCerrar={() => setAscensor(false)} alSalir={salirAfuera} />
      <CajonLateral abierto={!!cajon} pestana={pestana} alPestana={setPestana} alCerrar={() => setCajon(null)} contenido={contenidoCajon} paraTuOk={totalOk} />
    </section>
  );
}
