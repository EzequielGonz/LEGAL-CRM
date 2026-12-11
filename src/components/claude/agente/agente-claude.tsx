"use client";
/**
 * Modo «Agente» de la pantalla Claude (11/12, ORDENES 19 y 20). Pedido del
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
import { usdDeCentavos, type PreferenciaIA } from "@/lib/claude/agente/reglas";

interface EstadoAgente {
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

interface Sesion {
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

function GrupoPasos({ pasos, abierto }: { pasos: PasoBase[]; abierto: boolean }) {
  const comandos = pasos.filter((p) => p.tipo === "comando").length;
  const ediciones = pasos.filter((p) => p.tipo === "edicion").length;
  const otros = pasos.length - comandos - ediciones;
  const partes = [comandos && `${comandos} comando${comandos === 1 ? "" : "s"}`, ediciones && `${ediciones} edición${ediciones === 1 ? "" : "es"}`, otros && `${otros} paso${otros === 1 ? "" : "s"} más`].filter(Boolean);
  return (
    <details className="ag-pasos" open={abierto}>
      <summary>
        <span className="ag-pasos-titulo">Lo que hizo</span>
        <span className="ag-pasos-resumen">{partes.join(" · ") || "pasos"}</span>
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
  const resuelta = paso.estado !== "pendiente";
  return (
    <section className="ag-confirmar" aria-labelledby={idTitulo} role="group">
      <p className="ag-confirmar-etiqueta">{CATEGORIA[paso.categoria] ?? "Confirmación"} · espera tu botón</p>
      <p id={idTitulo} className="ag-confirmar-titulo">
        {paso.titulo}
      </p>
      {paso.detalle && <pre className="ag-codigo">{paso.detalle}</pre>}
      <p className="cl-nota">{paso.motivo}</p>
      {resuelta ? (
        <p role="status" className="cl-nota">
          {paso.estado === "denegada" ? "Respondiste que no: no se hizo." : "Lo permitiste."}
        </p>
      ) : (
        <div className="ag-confirmar-botones">
          <button type="button" className="cl-boton cl-boton-fuerte" disabled={ocupado} onClick={() => alResponder(true)}>
            Permitir
          </button>
          <button type="button" className="cl-boton" disabled={ocupado} onClick={() => alResponder(false)}>
            No
          </button>
        </div>
      )}
    </section>
  );
}

export function AgenteClaude({
  alUsarChatSimple,
  alSaberSiEstaListo,
  selectorModo,
  sesionPedida = null,
  alAbrirChat,
}: {
  alUsarChatSimple: () => void;
  /** Pantalla única (11/12): avisa si el agente puede trabajar; si no, la pantalla cae sola al chat. */
  alSaberSiEstaListo?: (listo: boolean) => void;
  /** Selector «Agente / Chat»: va adentro de la caja. */
  selectorModo?: ReactNode;
  /** Sesión elegida en la lista del chat: se abre al entrar. */
  sesionPedida?: string | null;
  /** Abre un chat de la lista de la izquierda (lo muestra el chat). */
  alAbrirChat?: (c: { id: string; titulo: string }) => void;
}) {
  const [estado, setEstado] = useState<EstadoAgente | null>(null);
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
  const canal = useRef<AbortController | null>(null);
  const finCharla = useRef<HTMLDivElement | null>(null);
  const idCaja = useId();

  const cargarEstado = useCallback(async () => {
    try {
      const r = await fetch("/api/claude/agente/estado", { cache: "no-store" });
      setEstado(await r.json());
    } catch {
      setError("No pude consultar el estado del agente. Probá recargar.");
    }
  }, []);

  const cargarSesiones = useCallback(async () => {
    const r = await fetch("/api/claude/agente/sesiones", { cache: "no-store" }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (Array.isArray(d?.sesiones)) setSesiones(d.sesiones);
  }, []);

  useEffect(() => {
    setPreferencia(leerLocal(PREF_MODO) === "gemini" ? "gemini" : "claude");
    void cargarEstado();
    void cargarSesiones();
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
        const r = await fetch("/api/claude/agente/sesiones", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ texto: t, preferencia }) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d?.error ?? "No pude abrir la sesión.");
        setTexto("");
        setAviso(d.aviso ?? null);
        setActiva(d.sesion);
        setSesiones((prev) => [d.sesion, ...prev]);
        void conectar(d.sesion.id);
      } else {
        const r = await fetch(`/api/claude/agente/sesiones/${activa.id}/mensaje`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ texto: t, preferencia }) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d?.error ?? "No pude mandar el mensaje.");
        setTexto("");
        if (!trabajando) void conectar(activa.id);
      }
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

  // ---- Pantalla única (11/12): una sola pantalla Claude, sin pestañas. ----
  // Le avisa a la pantalla si el agente puede trabajar. Si no puede, la pantalla cae al chat y dice por qué.
  const listo = Boolean(estado && estado.hayClave && estado.migracion && estado.hayTokenGithub && estado.preparado);
  useEffect(() => {
    if (estado) alSaberSiEstaListo?.(listo);
  }, [estado, listo, alSaberSiEstaListo]);

  // Sesión elegida en la lista del chat: se abre una sola vez, cuando la lista ya cargó.
  const pedidaAbierta = useRef<string | null>(null);
  useEffect(() => {
    if (!listo || !sesionPedida || pedidaAbierta.current === sesionPedida) return;
    const s = sesiones.find((x) => x.id === sesionPedida);
    if (!s) return;
    pedidaAbierta.current = sesionPedida;
    void abrirSesion(s);
  }, [listo, sesionPedida, sesiones, abrirSesion]);

  // Los chats también se ven en la lista de la izquierda; al tocar uno lo abre el chat.
  const [chats, setChats] = useState<{ id: string; titulo: string }[]>([]);
  useEffect(() => {
    let vivo = true;
    void fetch("/api/claude/chats", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (vivo && Array.isArray(d?.chats)) setChats(d.chats.map((c: any) => ({ id: String(c.id), titulo: String(c.titulo || "Chat") })));
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, []);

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
  const pendientes = pasos.filter((p): p is PasoConfirmacion => p.tipo === "confirmacion" && (p as PasoConfirmacion).estado === "pendiente").length;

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
          <button type="button" className="cl-boton" onClick={alUsarChatSimple}>
            Usar el Chat simple
          </button>
        </section>
      </div>
    );
  }

  const presupuesto = activa?.presupuesto_centavos ?? Math.round(estado.presupuestoSesionUsd * 100);

  return (
    <div className={`cl ag${verCambios ? " ag-ver-cambios" : ""}${activa?.code_sesion_id ? " ag-con-cambios" : ""}`}>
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
        {alAbrirChat && chats.length > 0 && (
          <section aria-label="Chats">
            <h2 className="cl-grupo">Chats</h2>
            <ul className="ag-sesiones">
              {chats.map((c) => (
                <li key={c.id}>
                  <button type="button" className="ag-sesion" onClick={() => alAbrirChat(c)}>
                    <span className="ag-sesion-titulo">{c.titulo}</span>
                    <span className="ag-sesion-dato">Chat</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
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

        <div className="cl-charla ag-charla" role="log" aria-live="polite" aria-relevant="additions" aria-busy={trabajando}>
          {!activa && pasos.length === 0 && (
            <div className="cl-vacio">
              <p className="cl-vacio-titulo">¿Qué hacemos?</p>
              <p className="cl-nota">Lee y edita el código, corre los controles, consulta el panel y prepara cambios en los datos. Antes de lo delicado (publicar, la base, mensajes, campañas, borrar o gastar) te pide confirmación con un botón.</p>
              <ul className="cl-sugerencias">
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
            if (b.tipo === "grupo") return <GrupoPasos key={`g-${b.id}`} pasos={b.pasos} abierto={trabajando && i === bloques.length - 1} />;
            const p = b.paso;
            if (p.tipo === "usuario")
              return (
                <div key={p.id} className="cl-msj cl-msj-usuario">
                  <div className="cl-burbuja">{p.detalle}</div>
                </div>
              );
            if (p.tipo === "mensaje")
              return (
                <div key={p.id} className="cl-msj cl-msj-claude">
                  <Markdown texto={p.detalle ?? ""} />
                </div>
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
            <p className="cl-nota ag-trabajando" role="status">
              <span className="ag-punto" aria-hidden="true" /> {pendientes > 0 ? `Espera tu confirmación (${pendientes}).` : "Trabajando…"}
            </p>
          )}
          {aviso && <p className="cl-nota cl-aviso">{aviso}</p>}
          {error && (
            <p role="alert" className="cl-nota cl-error">
              {error}
            </p>
          )}
          <div ref={finCharla} />
        </div>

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
            className="ag-texto"
            rows={2}
            value={texto}
            placeholder={activa ? "Seguí la charla o pedile otra cosa…" : "Contale qué querés hacer: código, datos del panel, campañas, documentos…"}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void enviar();
              }
            }}
          />
          <div className="ag-caja-botones">
            {selectorModo}
            {trabajando && activa && (
              <button type="button" className="cl-boton cl-boton-parar" onClick={frenar}>
                Frenar
              </button>
            )}
            <button type="submit" className="cl-boton cl-boton-fuerte" disabled={enviando || !texto.trim()}>
              {enviando ? "Mandando…" : activa ? "Mandar" : "Empezar"}
            </button>
          </div>
        </form>
      </section>

      {activa?.code_sesion_id && (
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
      )}
    </div>
  );
}
