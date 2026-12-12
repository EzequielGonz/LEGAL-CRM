"use client";
/**
 * El agente de la pantalla Claude (11/12, ORDENES 19 y 20). Desde el pedido del
 * dueño «simplificalo en uno solo» (11/12) vive adentro de la pantalla única
 * (`ChatClaude`, prop `embebido`): sin lista ni barra propias, con la misma caja
 * que el chat. Sin `embebido` conserva su pantalla completa (sin uso hoy). Pedido del
 * dueño: «que sea literalmente como este chat… que ejecute que haga todo
 * todo, que sea igual q aca». Un agente de Claude Managed Agents con el repo,
 * los controles, las herramientas del panel y Gemini. Muestra los pasos en
 * vivo (qué ejecuta y qué edita), los archivos cambiados con su diff, los
 * botones de confirmación, «Frenar» y el costo de la sesión.
 */
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { Markdown } from "@/components/claude/markdown";
import { PanelCambios } from "@/components/claude-code/panel-cambios";
import { TarjetaPropuesta } from "@/components/asistente/asistente-panel";
import type { Propuesta } from "@/lib/asistente/eventos";
import { leerEstadoClaude, type EstadoClaude } from "@/components/ia/preferencia-claude";
import { usdCorto } from "@/lib/claude/precios";
import { OPCIONES_PRESUPUESTO_USD, usdDeCentavos, type PreferenciaIA } from "@/lib/claude/agente/reglas";
import { Icono } from "@/components/claude/iconos";
import { AgentesGemini } from "./agentes-gemini";

export interface EstadoAgente {
  hayClave: boolean;
  hayTokenGithub: boolean;
  hayGemini: boolean;
  migracion: boolean;
  preparado: boolean;
  agenteVersion?: number | null;
  modelo?: string | null;
  preparadoAt?: string | null;
  ultimoError?: string | null;
  desdeVariables?: boolean;
  presupuestoSesionUsd: number;
  skills?: { subidas: number; total: number };
  gasto: { mensualUsd: number; mesUsd: number; porcentajeMes: number; bloquea: boolean; motivo: string; medido: boolean } | null;
  aviso?: string;
}

export interface Sesion {
  id: string;
  titulo: string;
  code_sesion_id: string | null;
  rama: string | null;
  estado_code: "activa" | "publicada" | "archivada" | null;
  preferencia: PreferenciaIA;
  presupuesto_centavos: number;
  costo_centavos: number;
  updated_at: string;
}

interface PasoBase {
  id: string;
  tipo: string;
  titulo?: string;
  detalle?: string;
  error?: boolean;
  centavos?: number;
  archivo?: string;
  fin?: boolean;
}
interface PasoConfirmacion extends PasoBase {
  tipo: "confirmacion";
  accionId: string;
  nombre: string;
  /** Conector MCP (Vercel, Supabase, GitHub…) y su función; null si es un comando o una herramienta del panel. */
  conector?: string | null;
  funcion?: string;
  motivo: string;
  categoria: string;
  estado: string;
}
interface PasoPropuesta extends PasoBase {
  tipo: "propuesta";
  propuesta: Propuesta & { perfil?: string | null };
}
type Paso = PasoBase | PasoConfirmacion | PasoPropuesta;

const PREF_MODO = "claude-agente-preferencia";
const PREF_MODELO = "claude-agente-modelo";
const TIPOS_CHARLA = new Set(["usuario", "mensaje", "confirmacion", "propuesta"]);
const ICONO: Record<string, string> = { comando: "›_", edicion: "✎", lectura: "◱", web: "◎", herramienta: "◆", resultado: "↳", estado: "•", pensando: "…", error: "!" };
const CATEGORIA: Record<string, string> = {
  base: "Base de producción",
  mensajes: "Mensajes a personas",
  campanas: "Campañas o publicidad",
  borrar: "Borrar",
  gasto: "Gasto",
  publicar: "Publicar",
  claves: "Claves",
  comun: "Confirmación",
};
const LANZAN_DUENOS = new Set(["lanzar_campana", "plan_campanas", "crear_campana"]);

const SUGERENCIAS = [
  "Corré los 5 controles del proyecto y contame qué falla",
  "¿Cuántas personas esperan respuesta hoy en cada perfil?",
  "Revisá la pantalla Hoy y proponé mejoras de accesibilidad",
  "Prepará una campaña de Coberturas médicas con la última base cargada",
];

function leerLocal(clave: string): string | null {
  try {
    return localStorage.getItem(clave);
  } catch {
    return null;
  }
}
function guardarLocal(clave: string, valor: string) {
  try {
    localStorage.setItem(clave, valor);
  } catch {
    /* modo privado */
  }
}

/** Une pasos nuevos con los que ya están (mismo id: se reemplaza; nuevo: al final). */
function unir(previos: Paso[], nuevos: Paso[]): Paso[] {
  if (nuevos.length === 0) return previos;
  const indice = new Map(previos.map((p, i) => [p.id, i]));
  const salida = [...previos];
  for (const p of nuevos) {
    const i = indice.get(p.id);
    if (i === undefined) {
      indice.set(p.id, salida.length);
      salida.push(p);
    } else salida[i] = p;
  }
  return salida;
}

function VistaDiffCorta({ texto }: { texto: string }) {
  return (
    <pre className="ag-diff" tabIndex={0} aria-label="Cambio en el archivo">
      {texto.split("\n").map((l, i) => (
        <span key={i} className={l.startsWith("+ ") ? "ag-mas" : l.startsWith("- ") ? "ag-menos" : undefined}>
          {l}
          {"\n"}
        </span>
      ))}
    </pre>
  );
}

function GrupoPasos({ pasos, abierto, enCurso }: { pasos: PasoBase[]; abierto: boolean; enCurso: boolean }) {
  const comandos = pasos.filter((p) => p.tipo === "comando").length;
  const ediciones = pasos.filter((p) => p.tipo === "edicion").length;
  const otros = pasos.length - comandos - ediciones;
  const partes = [comandos && `${comandos} comando${comandos === 1 ? "" : "s"}`, ediciones && `${ediciones} edición${ediciones === 1 ? "" : "es"}`, otros && `${otros} paso${otros === 1 ? "" : "s"} más`].filter(Boolean);
  return (
    <details className="ag-pasos" open={abierto}>
      <summary>
        <span className="ag-pasos-flecha" aria-hidden="true" />
        <span className="ag-pasos-titulo">{enCurso ? "Trabajando" : "Lo que hizo"}</span>
        <span className="ag-pasos-resumen">{partes.join(" · ") || "pasos"}</span>
        {enCurso && pasos.length ? <span className="ag-pasos-ultimo">{pasos[pasos.length - 1].titulo}</span> : null}
      </summary>
      <ol className="ag-pasos-lista">
        {pasos.map((p) => (
          <li key={p.id} className={`ag-paso ag-paso-${p.tipo}${p.error ? " ag-paso-error" : ""}`}>
            <span className="ag-paso-icono" aria-hidden="true">
              {ICONO[p.tipo] ?? "•"}
            </span>
            <div className="ag-paso-cuerpo">
              <p className="ag-paso-titulo">{p.titulo}</p>
              {p.detalle && p.tipo === "edicion" && <VistaDiffCorta texto={p.detalle} />}
              {p.detalle && p.tipo === "comando" && <pre className="ag-codigo">{p.detalle}</pre>}
              {p.detalle && (p.tipo === "resultado" || p.tipo === "herramienta" || p.tipo === "error") && (
                <details className="ag-salida">
                  <summary>Ver {p.tipo === "herramienta" ? "lo que pidió" : "la salida"}</summary>
                  <pre className="ag-codigo" tabIndex={0}>
                    {p.detalle}
                  </pre>
                </details>
              )}
            </div>
          </li>
        ))}
      </ol>
    </details>
  );
}

function TarjetaConfirmacion({ paso, ocupado, alResponder }: { paso: PasoConfirmacion; ocupado: boolean; alResponder: (permitir: boolean) => void }) {
  const idTitulo = useId();
  const idMotivo = useId();
  const resuelta = paso.estado !== "pendiente";
  const permitida = paso.estado !== "denegada";
  return (
    <section id={`permiso-${paso.id}`} tabIndex={-1} className={`ag-confirmar${resuelta ? " ag-confirmar-resuelta" : ""}`} aria-labelledby={idTitulo} aria-describedby={idMotivo}>
      <p className="ag-confirmar-etiqueta">
        <span className="ag-confirmar-categoria">{CATEGORIA[paso.categoria] ?? "Confirmación"}</span>
        <span>{resuelta ? (permitida ? "Permitido" : "No permitido") : "Espera tu permiso"}</span>
      </p>
<h3 id={idTitulo} className="ag-confirmar-titulo">
        {paso.titulo}
      </h3>
      {paso.conector && (
        <p className="cl-nota">
          Conector <strong>{paso.conector}</strong> · función <code>{paso.funcion}</code>
        </p>
      )}
      {paso.detalle && (
        <pre className="ag-codigo" tabIndex={0} aria-label="Lo que pide (con las claves tapadas)">
          {paso.detalle}
        </pre>
      )}
      <p id={idMotivo} className="ag-confirmar-motivo">
        {paso.motivo}
      </p>
      {resuelta ? (
        <p role="status" className="ag-confirmar-resultado">
          <Icono nombre={permitida ? "listo" : "cerrar"} tamano={16} />
          {permitida ? "Lo permitiste: el agente sigue." : "Respondiste que no: no se hizo."}
        </p>
      ) : (
        <div className="ag-confirmar-botones">
          <button type="button" className="cl-boton cl-boton-fuerte" disabled={ocupado} onClick={() => alResponder(true)}>
            {ocupado ? "Mandando…" : "Permitir"}
          </button>
          <button type="button" className="cl-boton" disabled={ocupado} onClick={() => alResponder(false)}>
            No permitir
          </button>
        </div>
      )}
    </section>
  );
}

/** Lo que le pasa la pantalla única cuando el agente vive adentro. */
export interface AgenteEmbebido {
  estado: EstadoAgente;
  /** La sesión elegida en la lista única (null: conversación nueva). */
  sesion: Sesion | null;
  preferencia: PreferenciaIA;
  verCambios: boolean;
  saludo: string;
  /** El selector de modelo, el mismo de la charla, adentro de la caja. */
  selectorModelo: ReactNode;
  herramientas?: ReactNode;
  /** Avisa la sesión activa (al crearla, al abrirla o cuando cambia su costo o estado). */
  alSesion: (s: Sesion | null) => void;
  alCambiarLista: () => void;
  /** Inicio (12/12): lo que va arriba y abajo de la caja cuando no hay sesión abierta. */
  inicioArriba?: ReactNode;
  inicioAbajo?: ReactNode;
  /** Un pedido que llega desde un atajo o desde «Seguí donde lo dejaste» (n cambia en cada uno). */
  pedido?: { texto: string; enviar: boolean; n: number } | null;
  /** Perfil elegido en la barra izquierda: la sesión nueva queda de ese perfil. */
  perfil?: string | null;
  /** Avisa si trabaja y cuántos permisos esperan, para la pestaña de arriba. */
  alActividad?: (a: { trabajando: boolean; pendientes: number }) => void;
}

export function AgenteClaude({ alUsarChatSimple, embebido }: { alUsarChatSimple?: () => void; embebido?: AgenteEmbebido }) {
  const [estadoPropio, setEstado] = useState<EstadoAgente | null>(null);
  const estado = embebido?.estado ?? estadoPropio;
  const [modelos, setModelos] = useState<EstadoClaude | null>(null);
  const [modeloPreparar, setModeloPreparar] = useState("");
  const [preparando, setPreparando] = useState(false);
  const [resultadoPreparar, setResultadoPreparar] = useState<{ pasos: string[]; avisos: string[] } | null>(null);
  const [sesiones, setSesiones] = useState<Sesion[]>([]);
  const [activa, setActiva] = useState<Sesion | null>(null);
  const [pasos, setPasos] = useState<Paso[]>([]);
  const [parciales, setParciales] = useState<Record<string, string>>({});
  const [propuestas, setPropuestas] = useState<Record<string, Propuesta>>({});
  const [trabajando, setTrabajando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [texto, setTexto] = useState("");
  const [preferencia, setPreferencia] = useState<PreferenciaIA>("claude");
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [versionCambios, setVersionCambios] = useState(0);
  const [verCambios, setVerCambios] = useState(false);
  const [listaAbierta, setListaAbierta] = useState(false);
  // 12/12: el dueño elige el presupuesto de cada sesión (antes, fijo en USD 5 y sin forma de subirlo).
  const [presupuestoUsd, setPresupuestoUsd] = useState<number>(() => {
    const n = Number(leerLocal("agente-presupuesto-usd"));
    return (OPCIONES_PRESUPUESTO_USD as readonly number[]).includes(n) ? n : 15;
  });
  const canal = useRef<AbortController | null>(null);
  const finCharla = useRef<HTMLDivElement | null>(null);
  const cajaTexto = useRef<HTMLTextAreaElement | null>(null);
  const idCaja = useId();
  const embebidoRef = useRef(embebido);
  embebidoRef.current = embebido;
  const esEmbebido = !!embebido;
  const preferenciaActual = embebido?.preferencia ?? preferencia;
  const verCambiosActual = embebido ? embebido.verCambios : verCambios;

  const cargarEstado = useCallback(async () => {
    try {
      const r = await fetch("/api/claude/agente/estado", { cache: "no-store" });
      setEstado(await r.json());
    } catch {
      setError("No pude consultar el estado del agente. Probá recargar.");
    }
  }, []);

  const cargarSesiones = useCallback(async () => {
    // Adentro de la pantalla única, la lista es de la pantalla: solo se le avisa.
    if (embebidoRef.current) return embebidoRef.current.alCambiarLista();
    const r = await fetch("/api/claude/agente/sesiones", { cache: "no-store" }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (Array.isArray(d?.sesiones)) setSesiones(d.sesiones);
  }, []);

  useEffect(() => {
    setPreferencia(leerLocal(PREF_MODO) === "gemini" ? "gemini" : "claude");
    if (!embebidoRef.current) {
      void cargarEstado();
      void cargarSesiones();
    }
    void leerEstadoClaude().then((e) => {
      setModelos(e);
      const guardado = leerLocal(PREF_MODELO);
      setModeloPreparar(e.modelos.find((m) => m.id === guardado)?.id ?? e.predeterminadoAgente ?? e.modelos[0]?.id ?? "");
    });
    return () => canal.current?.abort();
  }, [cargarEstado, cargarSesiones]);

  useEffect(() => {
    finCharla.current?.scrollIntoView({ block: "end", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [pasos.length, parciales]);

  const agregarPropuestas = useCallback((nuevos: Paso[]) => {
    const props = nuevos.filter((p): p is PasoPropuesta => p.tipo === "propuesta");
    if (props.length) setPropuestas((prev) => ({ ...Object.fromEntries(props.map((p) => [p.propuesta.id, p.propuesta])), ...prev }));
  }, []);

  /** Canal en vivo (SSE por fetch): historial, pasos, texto parcial, fin y reconexión. */
  const conectar = useCallback(
    async (sesionId: string, intentos = 0): Promise<void> => {
      canal.current?.abort();
      const ac = new AbortController();
      canal.current = ac;
      setTrabajando(true);
      let terminado = false;
      let reconectar = false;
      try {
        const r = await fetch(`/api/claude/agente/sesiones/${sesionId}/eventos`, { signal: ac.signal, cache: "no-store" });
        if (!r.ok || !r.body) {
          const d = await r.json().catch(() => ({}));
          setError(d?.error ?? "No pude conectarme con el agente.");
          terminado = true;
          return;
        }
        const lector = r.body.getReader();
        const deco = new TextDecoder();
        let buffer = "";
        for (;;) {
          const { value, done } = await lector.read();
          if (done) break;
          buffer += deco.decode(value, { stream: true });
          let corte: number;
          while ((corte = buffer.indexOf("\n\n")) >= 0) {
            const bloque = buffer.slice(0, corte);
            buffer = buffer.slice(corte + 2);
            const linea = bloque.split("\n").find((l) => l.startsWith("data: "));
            if (!linea) continue;
            let m: any;
            try {
              m = JSON.parse(linea.slice(6));
            } catch {
              continue;
            }
            if (m.tipo === "historial" || m.tipo === "pasos") {
              const nuevos = (m.pasos ?? []) as Paso[];
              setPasos((prev) => (m.tipo === "historial" ? unir([], nuevos) : unir(prev, nuevos)));
              agregarPropuestas(nuevos);
              const finales = new Set(nuevos.filter((p) => p.tipo === "mensaje").map((p) => p.id));
              if (finales.size) setParciales((prev) => Object.fromEntries(Object.entries(prev).filter(([k]) => !finales.has(k))));
              if (nuevos.some((p) => p.tipo === "edicion" || (p.tipo === "resultado" && /push|commit/i.test(p.detalle ?? "")))) setVersionCambios((v) => v + 1);
            } else if (m.tipo === "parcial") {
              setParciales((prev) => ({ ...prev, [m.eventoId]: (prev[m.eventoId] ?? "") + m.texto }));
            } else if (m.tipo === "fin") {
              terminado = true;
            } else if (m.tipo === "reconectar") {
              reconectar = true;
            } else if (m.tipo === "error") {
              setError(m.mensaje ?? "Se cortó la conexión con el agente.");
            }
          }
        }
      } catch (e) {
        if (ac.signal.aborted) return;
        setError("Se cortó la conexión con el agente. Reintento…");
      } finally {
        if (canal.current === ac && !ac.signal.aborted) {
          if (terminado) {
            setTrabajando(false);
            setParciales({});
            setVersionCambios((v) => v + 1);
            void cargarSesiones();
          } else if (reconectar || intentos < 5) {
            setTimeout(() => void conectar(sesionId, reconectar ? 0 : intentos + 1), reconectar ? 100 : 1500);
          } else {
            setTrabajando(false);
          }
        }
      }
    },
    [agregarPropuestas, cargarSesiones]
  );

  const abrirSesion = useCallback(
    async (s: Sesion) => {
      canal.current?.abort();
      setActiva(s);
      setPasos([]);
      setParciales({});
      setPropuestas({});
      setError(null);
      setAviso(null);
      setVerCambios(false);
      setListaAbierta(false);
      setPreferencia(s.preferencia);
      const r = await fetch(`/api/claude/agente/sesiones/${s.id}`, { cache: "no-store" }).catch(() => null);
      const d = r ? await r.json().catch(() => ({})) : {};
      if (Array.isArray(d?.propuestas)) setPropuestas(Object.fromEntries(d.propuestas.map((p: Propuesta) => [p.id, p])));
      if (d?.sesion) setActiva(d.sesion);
      void conectar(s.id);
    },
    [conectar]
  );

  // Pantalla única: avisa la sesión activa y sigue la que se elige en la lista.
  const activaRef = useRef<Sesion | null>(null);
  activaRef.current = activa;
  useEffect(() => {
    embebidoRef.current?.alSesion(activa);
  }, [activa]);
  const pedidaId = embebido?.sesion?.id ?? null;
  useEffect(() => {
    if (!esEmbebido) return;
    const pedida = embebidoRef.current?.sesion ?? null;
    if (!pedida) {
      if (activaRef.current) nuevaSesion();
      return;
    }
    if (activaRef.current?.id !== pedida.id) void abrirSesion(pedida);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [esEmbebido, pedidaId]);

  function nuevaSesion() {
    canal.current?.abort();
    setActiva(null);
    setPasos([]);
    setParciales({});
    setPropuestas({});
    setTrabajando(false);
    setError(null);
    setAviso(null);
    setListaAbierta(false);
  }

  async function enviar(contenido?: string) {
    const t = (contenido ?? texto).trim();
    if (!t || enviando) return;
    setEnviando(true);
    setError(null);
    try {
      if (!activa) {
        const r = await fetch("/api/claude/agente/sesiones", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ texto: t, preferencia: preferenciaActual, presupuestoUsd, perfil: embebidoRef.current?.perfil ?? null }) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d?.error ?? "No pude abrir la sesión.");
        setTexto("");
        if (cajaTexto.current) cajaTexto.current.style.height = "auto";
        setAviso(d.aviso ?? null);
        setActiva(d.sesion);
        setSesiones((prev) => [d.sesion, ...prev]);
        void cargarSesiones();
        void conectar(d.sesion.id);
      } else {
        const r = await fetch(`/api/claude/agente/sesiones/${activa.id}/mensaje`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ texto: t, preferencia: preferenciaActual }) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d?.error ?? "No pude mandar el mensaje.");
        setTexto("");
        if (cajaTexto.current) cajaTexto.current.style.height = "auto";
        if (!trabajando) void conectar(activa.id);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  /** «Pasar a otra sesión desde un botón» (12/12): agente nuevo, presupuesto nuevo, misma rama. */
  async function seguirEnNueva() {
    if (!activa || enviando) return;
    setEnviando(true);
    setError(null);
    try {
      const r = await fetch("/api/claude/agente/sesiones", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ continuarDe: activa.id, texto: texto.trim() || undefined, preferencia: preferenciaActual, presupuestoUsd, perfil: embebidoRef.current?.perfil ?? null }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d?.error ?? "No pude abrir la sesión nueva.");
      canal.current?.abort();
      setTexto("");
      setPasos([]);
      setParciales({});
      setAviso(d.aviso ?? "Sigue en una sesión nueva, en la misma rama: lo ya subido se conserva.");
      setActiva(d.sesion);
      setSesiones((prev) => [d.sesion, ...prev]);
      void cargarSesiones();
      void conectar(d.sesion.id);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  async function frenar() {
    if (!activa) return;
    const r = await fetch(`/api/claude/agente/sesiones/${activa.id}/interrumpir`, { method: "POST" }).catch(() => null);
    if (!r?.ok) setError("No pude frenar al agente. Probá de nuevo.");
  }

  async function responder(paso: PasoConfirmacion, permitir: boolean) {
    if (!activa) return;
    setEnviando(true);
    try {
      const r = await fetch(`/api/claude/agente/sesiones/${activa.id}/confirmar`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accion_id: paso.accionId, permitir }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d?.error ?? "No pude responder.");
      const nuevos = [{ ...paso, estado: permitir ? "permitida" : "denegada" } as Paso, ...((d.pasos ?? []) as Paso[])];
      setPasos((prev) => unir(prev, nuevos));
      agregarPropuestas(nuevos);
      if (!trabajando) void conectar(activa.id);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  async function preparar() {
    setPreparando(true);
    setError(null);
    setResultadoPreparar(null);
    try {
      if (modeloPreparar) guardarLocal(PREF_MODELO, modeloPreparar);
      const r = await fetch("/api/claude/agente/preparar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ modelo: modeloPreparar || null }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok && !Array.isArray(d?.avisos)) throw new Error(d?.error ?? "No pude preparar el agente.");
      setResultadoPreparar({ pasos: d.pasos ?? [], avisos: d.avisos ?? [] });
      await cargarEstado();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPreparando(false);
    }
  }

  async function archivar() {
    if (!activa) return;
    const r = await fetch(`/api/claude/agente/sesiones/${activa.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ archivar: true }) }).catch(() => null);
    if (r?.ok) {
      nuevaSesion();
      void cargarSesiones();
    } else setError("No pude archivar la sesión.");
  }

  function cambiarPreferencia(p: PreferenciaIA) {
    setPreferencia(p);
    guardarLocal(PREF_MODO, p);
    if (activa) void fetch(`/api/claude/agente/sesiones/${activa.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ preferencia: p }) }).catch(() => null);
  }

  // Costo de la sesión: el último informado por Anthropic o el guardado.
  const costoCentavos = useMemo(() => {
    const ultimo = [...pasos].reverse().find((p) => p.tipo === "costo" && typeof p.centavos === "number");
    return Math.max(ultimo?.centavos ?? 0, activa?.costo_centavos ?? 0);
  }, [pasos, activa]);

  // La charla en bloques: mensajes y tarjetas a la vista; lo demás, plegado en «Lo que hizo».
  const bloques = useMemo(() => {
    const salida: ({ tipo: "charla"; paso: Paso } | { tipo: "grupo"; id: string; pasos: PasoBase[] })[] = [];
    let grupo: PasoBase[] = [];
    const cerrar = () => {
      if (grupo.length) salida.push({ tipo: "grupo", id: grupo[0].id, pasos: grupo });
      grupo = [];
    };
    for (const p of pasos) {
      if (p.tipo === "costo") continue;
      if (p.tipo === "estado" && !p.error && !p.fin) continue;
      if (TIPOS_CHARLA.has(p.tipo)) {
        cerrar();
        salida.push({ tipo: "charla", paso: p });
      } else grupo.push(p);
    }
    cerrar();
    return salida;
  }, [pasos]);

  const modeloNombre = modelos?.modelos.find((m) => m.id === estado?.modelo)?.nombre ?? estado?.modelo ?? null;
  const sesionTerminada = pasos.some((p) => p.tipo === "estado" && !!(p as { fin?: boolean }).fin);
  const pendientes = pasos.filter((p): p is PasoConfirmacion => p.tipo === "confirmacion" && (p as PasoConfirmacion).estado === "pendiente").length;

  // La pestaña de arriba muestra si trabaja o espera tu permiso.
  useEffect(() => {
    embebidoRef.current?.alActividad?.({ trabajando, pendientes });
  }, [trabajando, pendientes]);

  // Atajos y «Seguí donde lo dejaste»: rellenan la caja o mandan el pedido.
  const pedidoN = embebido?.pedido?.n ?? 0;
  useEffect(() => {
    const p = embebidoRef.current?.pedido;
    if (!p) return;
    if (p.enviar) void enviar(p.texto);
    else {
      setTexto(p.texto);
      window.setTimeout(() => cajaTexto.current?.focus(), 0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedidoN]);
  const [copiado, setCopiado] = useState<string | null>(null);
  function copiarTexto(id: string, t: string) {
    void navigator.clipboard?.writeText(t).then(() => {
      setCopiado(id);
      window.setTimeout(() => setCopiado(null), 1600);
    });
  }

  // --- Sin lo necesario: aviso claro y el Chat simple a mano. ---
  if (!estado) {
    return (
      <div className="ag-centro">
        <p className="cl-nota" role="status">
          Cargando el agente…
        </p>
      </div>
    );
  }
  const faltante = !estado.hayClave
    ? "Falta la clave de Claude (ANTHROPIC_API_KEY) en Vercel. La cargan los dueños."
    : !estado.migracion
      ? estado.aviso ?? "Falta aplicar la migración 0704 en la base. La aplican los dueños."
      : !estado.hayTokenGithub
        ? "Falta el token de GitHub del panel (GITHUB_TOKEN_PANEL) en Vercel: sin él el agente no puede tocar el repo."
        : null;
  if (faltante || !estado.preparado) {
    return (
      <div className="ag-centro">
        <section className="ag-tarjeta" aria-labelledby="ag-falta-titulo">
          <h2 id="ag-falta-titulo" className="ag-tarjeta-titulo">
            {faltante ? "El agente todavía no puede arrancar" : "Falta preparar el agente"}
          </h2>
          <p className="cl-nota">{faltante ?? "Se hace una sola vez: crea en Anthropic el entorno, guarda el token de GitHub en un lugar seguro, sube las 10 skills del proyecto y arma el agente. Las claves no pasan por la pantalla."}</p>
          {!faltante && (
            <div className="ag-fila">
              <label htmlFor="ag-modelo" className="cl-nota">
                Modelo
              </label>
              <select id="ag-modelo" className="cl-select" value={modeloPreparar} onChange={(e) => setModeloPreparar(e.target.value)}>
                {(modelos?.modelos ?? []).map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nombre} · {usdCorto(m.precioEntradaMillon)} / {usdCorto(m.precioSalidaMillon)} por millón
                  </option>
                ))}
              </select>
              <button type="button" className="cl-boton cl-boton-fuerte" disabled={preparando} onClick={preparar}>
                {preparando ? "Preparando…" : "Preparar agente"}
              </button>
            </div>
          )}
          {resultadoPreparar && (
            <ul className="ag-lista-nota" role="status">
              {[...resultadoPreparar.pasos, ...resultadoPreparar.avisos].map((t, i) => (
                <li key={i}>{t}</li>
              ))}
            </ul>
          )}
          {estado.ultimoError && <p className="cl-nota cl-error">Último error al preparar: {estado.ultimoError}</p>}
          {error && (
            <p role="alert" className="cl-nota cl-error">
              {error}
            </p>
          )}
          {alUsarChatSimple ? (
            <button type="button" className="cl-boton" onClick={alUsarChatSimple}>
              Usar el Chat simple
            </button>
          ) : null}
        </section>
      </div>
    );
  }

  const presupuesto = activa?.presupuesto_centavos ?? Math.round(estado.presupuestoSesionUsd * 100);

  const charla = (
    <div className="cl-charla ag-charla" role="log" aria-live="polite" aria-relevant="additions" aria-busy={trabajando}>
      {!activa && pasos.length === 0 && !embebido && (
        <div className="cl-vacio">
          <p className="cl-vacio-titulo">¿Qué hacemos?</p>
          <p className="cl-nota">Lee y edita el código, corre los controles, consulta el panel y prepara cambios en los datos. Antes de lo delicado (publicar, la base, mensajes, campañas, borrar o gastar) te pide confirmación con un botón.</p>
          <ul className="cl-sugerencias" aria-label="Ideas para empezar">
            {SUGERENCIAS.map((s) => (
              <li key={s}>
                <button type="button" className="cl-sugerencia" onClick={() => void enviar(s)} disabled={enviando}>
                  {s}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {bloques.map((b, i) => {
        if (b.tipo === "grupo") return <GrupoPasos key={`g-${b.id}`} pasos={b.pasos} abierto={false} enCurso={trabajando && i === bloques.length - 1} />;
        const p = b.paso;
        if (p.tipo === "usuario")
          return (
            <div key={p.id} className="cl-msj cl-msj-usuario">
              <p className="sr-only">Vos:</p>
              <div className="cl-burbuja">{p.detalle}</div>
            </div>
          );
        if (p.tipo === "mensaje")
          return (
            <article key={p.id} className="cl-msj cl-msj-claude">
              <p className="sr-only">Agente:</p>
              <Markdown texto={p.detalle ?? ""} />
              <div className="cl-acciones">
                <button type="button" className="cl-accion" aria-label={copiado === p.id ? "Copiado" : "Copiar la respuesta"} title={copiado === p.id ? "Copiado" : "Copiar"} onClick={() => copiarTexto(p.id, p.detalle ?? "")}>
                  <Icono nombre={copiado === p.id ? "listo" : "copiar"} tamano={18} />
                </button>
              </div>
            </article>
          );
        if (p.tipo === "confirmacion") return <TarjetaConfirmacion key={p.id} paso={p as PasoConfirmacion} ocupado={enviando} alResponder={(ok) => void responder(p as PasoConfirmacion, ok)} />;
        if (p.tipo === "propuesta") {
          const prop = propuestas[(p as PasoPropuesta).propuesta.id] ?? (p as PasoPropuesta).propuesta;
          return (
            <div key={p.id} className="ag-propuesta">
              {LANZAN_DUENOS.has(prop.tipo) && <p className="ag-propuesta-etiqueta">La lanzan los dueños</p>}
              <TarjetaPropuesta p={prop} alCambiar={(n) => setPropuestas((prev) => ({ ...prev, [n.id]: n }))} />
            </div>
          );
        }
        return null;
      })}
      {Object.entries(parciales).map(([id, t]) => (
        <div key={`parcial-${id}`} className="cl-msj cl-msj-claude">
          <Markdown texto={t} />
        </div>
      ))}
      {trabajando && (
        <div className={`ag-trabajando${pendientes > 0 ? " ag-trabajando-permiso" : ""}`}>
          <p role="status">
            <span className="ag-punto" aria-hidden="true" /> {pendientes > 0 ? `Espera tu permiso${pendientes > 1 ? ` (${pendientes})` : ""}.` : "Trabajando…"}
          </p>
          {pendientes > 0 ? (
            <button
              type="button"
              className="cl-mini"
              onClick={() => {
                const primero = pasos.find((x) => x.tipo === "confirmacion" && (x as PasoConfirmacion).estado === "pendiente");
                const el = primero ? document.getElementById(`permiso-${primero.id}`) : null;
                el?.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
                el?.focus({ preventScroll: true });
              }}
            >
              Ver el permiso
            </button>
          ) : null}
        </div>
      )}
      {aviso && <p className="cl-nota cl-aviso">{aviso}</p>}
      {error && (
        <p role="alert" className="cl-nota cl-error">
          {error}
        </p>
      )}
      {activa && !trabajando && (sesionTerminada || /presupuesto/i.test(error ?? "")) && (
        <section className="ag-seguir" aria-labelledby="ag-seguir-t">
          <h3 id="ag-seguir-t" className="ag-seguir-titulo">
            {/presupuesto/i.test(error ?? "") ? "La sesión llegó a su tope" : "Esta sesión terminó"}
          </h3>
          <p className="cl-nota">Seguí en una nueva: arranca con el tope que elijas abajo ({`USD ${presupuestoUsd}`}) y en la misma rama, así no se pierde lo que ya subió.</p>
          <button type="button" className="cl-boton cl-boton-fuerte" onClick={() => void seguirEnNueva()} disabled={enviando}>
            {enviando ? "Abriendo…" : "Seguir en sesión nueva"}
          </button>
        </section>
      )}
      <div ref={finCharla} />
    </div>
  );

  const caja = (
    <form
      className="cl-caja ag-caja"
      onSubmit={(e) => {
        e.preventDefault();
        void enviar();
      }}
    >
      <label htmlFor={idCaja} className="sr-only">
        Pedido para el agente
      </label>
      <textarea
        id={idCaja}
        ref={cajaTexto}
        className="cl-texto"
        rows={1}
        value={texto}
        placeholder={activa ? "Seguí la charla o pedile otra cosa…" : "Contale qué querés hacer: código, datos del panel, campañas, documentos…"}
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
      <div className="cl-herramientas">
        <span className="cl-izq">{embebido?.herramientas}</span>
        <span className="cl-der">
          {embebido?.selectorModelo}
          {!activa ? (
            <label className="ag-presupuesto" title="Lo máximo que puede gastar esta sesión. Siempre dentro del tope del mes.">
              <span className="ag-presupuesto-rotulo">Tope</span>
              <select
                className="cl-select"
                value={presupuestoUsd}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  setPresupuestoUsd(n);
                  guardarLocal("agente-presupuesto-usd", String(n));
                }}
              >
                {OPCIONES_PRESUPUESTO_USD.map((n) => (
                  <option key={n} value={n}>
                    USD {n}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {trabajando && activa ? (
            <button type="button" className="cl-enviar cl-enviar-parar" aria-label="Frenar al agente" title="Frenar al agente" onClick={frenar}>
              <Icono nombre="parar" tamano={18} />
            </button>
          ) : null}
          <button type="submit" className="cl-enviar" aria-label={enviando ? "Mandando" : activa ? "Mandar" : "Empezar"} title={activa ? "Mandar (Enter)" : "Empezar (Enter)"} disabled={enviando || !texto.trim()}>
            <Icono nombre="enviar" tamano={18} />
          </button>
        </span>
      </div>
      {!activa ? (
        <p className="cl-nota cl-precio" role={enviando ? "status" : undefined}>
          {enviando ? "Abriendo la sesión del agente…" : "Trabaja el agente: hace los cambios y te pide permiso antes de lo delicado."}
        </p>
      ) : null}
    </form>
  );

  const enTope = !!activa && costoCentavos >= presupuesto && presupuesto > 0;
  const barraSesion = activa ? (
    <div className="ag-barra-sesion" role="group" aria-label="Esta sesión">
      <span className="ag-barra-dato" title="Costo de lista de esta sesión (tiempo del contenedor más tokens) contra su tope">
        <span className="sr-only">Gasto de la sesión: </span>
        {usdCorto(usdDeCentavos(costoCentavos))} de {usdCorto(usdDeCentavos(presupuesto))}
        {enTope ? " · tope alcanzado" : ""}
      </span>
      {estado.gasto ? <span className="ag-barra-dato" title="Gasto de Claude en el mes contra su tope">Claude en el mes: {Math.round(estado.gasto.porcentajeMes)} %</span> : null}
      {activa.rama ? (
        <span className="ag-barra-dato ag-barra-rama" title={`Rama: ${activa.rama}`}>
          {activa.rama}
        </span>
      ) : null}
      {!(activa && !trabajando && (sesionTerminada || /presupuesto/i.test(error ?? ""))) ? (
        <button
          type="button"
          className="cl-mini ag-barra-seguir"
          onClick={() => void seguirEnNueva()}
          disabled={enviando || trabajando}
          title={trabajando ? "Frená al agente o esperá a que termine para pasar a una sesión nueva" : `Abre una sesión nueva en la misma rama, con tope de USD ${presupuestoUsd}`}
        >
          {enviando ? "Abriendo…" : "Seguir en sesión nueva"}
        </button>
      ) : null}
    </div>
  ) : null;

  const cambios = activa?.code_sesion_id ? (
      <aside className="ag-cambios" aria-label="Archivos cambiados">
        {activa.rama && <p className="cl-nota">Rama de la sesión: <code className="cc-rama">{activa.rama}</code></p>}
        <PanelCambios
          sesionId={activa.code_sesion_id}
          estadoSesion={activa.estado_code}
          version={versionCambios}
          ocupado={trabajando}
          onPublicada={() => {
            setActiva((s) => (s ? { ...s, estado_code: "publicada" } : s));
            void cargarSesiones();
          }}
          onDescartada={() => {
            setActiva((s) => (s ? { ...s, estado_code: "archivada" } : s));
            void cargarSesiones();
          }}
        />
      </aside>
    ) : null;

  if (embebido) {
    const vacio = !activa && pasos.length === 0;
    return (
      <div className={`ag-cuerpo${verCambiosActual ? " ag-ver-cambios" : ""}${activa?.code_sesion_id ? " ag-con-cambios" : ""}`}>
        <div className="ag-cuerpo-col">
          {vacio ? (
            <div className="cl-inicio">
              {embebido.inicioArriba}
              {error ? (
                <p role="alert" className="cl-nota cl-error">
                  {error}
                </p>
              ) : null}
              {caja}
              <AgentesGemini perfilInicial={embebido.perfil ?? null} />
              {embebido.inicioAbajo}
            </div>
          ) : (
            <>
              {charla}
              <div className="cl-pie">
                {barraSesion}
                {caja}
              </div>
            </>
          )}
        </div>
        {cambios}
      </div>
    );
  }

  return (
    <div className={`cl ag${verCambiosActual ? " ag-ver-cambios" : ""}${activa?.code_sesion_id ? " ag-con-cambios" : ""}`}>
      <aside className={`cl-lado ag-lado${listaAbierta ? " cl-lado-abierto" : ""}`} aria-label="Sesiones del agente">
        <div className="cl-lado-cab">
          <button type="button" className="cl-boton cl-boton-fuerte ag-nueva" onClick={nuevaSesion}>
            Sesión nueva
          </button>
        </div>
        <ul className="ag-sesiones">
          {sesiones.length === 0 && <li className="cl-nota">Todavía no hay sesiones.</li>}
          {sesiones.map((s) => (
            <li key={s.id}>
              <button type="button" className={`ag-sesion${activa?.id === s.id ? " ag-sesion-activa" : ""}`} aria-current={activa?.id === s.id ? "true" : undefined} onClick={() => void abrirSesion(s)}>
                <span className="ag-sesion-titulo">{s.titulo}</span>
                <span className="ag-sesion-dato">
                  {usdCorto(usdDeCentavos(s.costo_centavos))}
                  {s.estado_code === "publicada" ? " · publicada" : ""}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </aside>

      <section className="cl-centro ag-centro-col" aria-label="Agente">
        <div className="ag-barra">
          <button type="button" className="cl-mini cl-solo-celu" aria-expanded={listaAbierta} onClick={() => setListaAbierta((v) => !v)}>
            Sesiones
          </button>
          <span className="ag-estado">
            Agente{estado.agenteVersion ? ` v${estado.agenteVersion}` : ""}
            {modeloNombre ? ` · ${modeloNombre}` : ""}
          </span>
          <button type="button" className="cl-mini" disabled={preparando || trabajando} onClick={preparar} title="Vuelve a preparar el agente: sube las skills que cambiaron y crea una versión nueva si hace falta">
            {preparando ? "Actualizando…" : "Actualizar agente"}
          </button>
          {estado.hayGemini && (
            <div className="ag-preferencia" role="radiogroup" aria-label="Qué IA va primero">
              {(["claude", "gemini"] as const).map((p) => (
                <button key={p} type="button" role="radio" aria-checked={preferencia === p} className={`ag-pref${preferencia === p ? " ag-pref-activa" : ""}`} onClick={() => cambiarPreferencia(p)}>
                  {p === "claude" ? "Claude primero" : "Gemini primero"}
                </button>
              ))}
            </div>
          )}
          <span className="ag-costo" title="Costo de lista de esta sesión (tiempo del contenedor más tokens) y su presupuesto">
            {usdCorto(usdDeCentavos(costoCentavos))} de {usdCorto(usdDeCentavos(presupuesto))}
            {estado.gasto ? ` · mes ${Math.round(estado.gasto.porcentajeMes)} %` : ""}
          </span>
          {activa?.code_sesion_id && (
            <button type="button" className="cl-mini" aria-pressed={verCambios} onClick={() => setVerCambios((v) => !v)}>
              Archivos cambiados
            </button>
          )}
          {activa && (
            <button type="button" className="cl-mini" disabled={trabajando} onClick={archivar}>
              Archivar
            </button>
          )}
        </div>
        {resultadoPreparar && (
          <ul className="ag-lista-nota" role="status">
            {[...resultadoPreparar.pasos, ...resultadoPreparar.avisos].map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ul>
        )}

        {charla}

        {caja}
      </section>

      {cambios}
    </div>
  );
}
