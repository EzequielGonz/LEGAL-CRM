"use client";
/**
 * Pantalla Claude (11/12, ORDENES 19): un chat como claude.ai en el tema oscuro del panel.
 * Pantalla única (11/12, pedido del dueño: «simplificalo en uno solo… así literal como esta
 * aplicación»): una sola lista con los chats y las sesiones del agente, una sola caja y el
 * selector de modelo adentro, que decide quién trabaja. Por defecto trabaja el agente
 * (ejecuta y pide confirmación); si no está listo responde el chat y lo dice en una línea.
 * Lateral plegable con chats agrupados (nunca se borra: se archiva), conversación en columna
 * central con respuestas en streaming y Markdown, y una caja con adjuntos, «Pensar más»,
 * búsqueda web opcional, dictado por voz, modelo (de la API de modelos) y esfuerzo.
 * Celular primero: una columna y la lista en un cajón.
 */
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type ClipboardEvent, type DragEvent, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { ESFUERZOS, NOMBRE_ESFUERZO, type Esfuerzo } from "@/lib/claude/modelos";
import { usdCorto } from "@/lib/claude/precios";
import { MAX_ADJUNTOS, MAX_BYTES_ADJUNTOS, TEXTO_LIMITE_ADJUNTOS, TIPO_PDF, TIPOS_IMAGEN, bytesDeBase64, formatoTamano, type AdjuntoMeta } from "@/lib/claude/adjuntos";
import { ESTILOS, MAX_INSTRUCCIONES, NOMBRE_ESTILO, type EstiloRespuesta } from "@/lib/claude/estilos";
import { AVISO_COSTO_BUSQUEDA, type Cita } from "@/lib/claude/busqueda";
import { chatAMarkdown, nombreArchivoChat } from "@/lib/claude/exportar";
import { agruparChats, leerPlantillas, saludoPorHora, textoParaLeer, type Plantilla } from "@/lib/claude/grupos";
import { ID_GEMINI } from "@/lib/claude/conexiones";
import { armarSeguir, disponibilidad, fechaLarga, type FilaBitacoraMin, type ItemSeguir } from "@/lib/claude/inicio";
import { leerEstadoClaude, type EstadoClaude } from "@/components/ia/preferencia-claude";
import { Markdown } from "./markdown";
import { UsoClaude } from "./uso-claude";
import { InicioAbajo, InicioArriba } from "./inicio-claude";
import { PestanasClaude, type EstadoPestana, type Pestana } from "./pestanas-claude";
import { MenuLateral, ProyectosLateral, type VistaLateral } from "./lateral-claude";
import { AgenteClaude, type EstadoAgente, type Sesion as SesionAgente } from "./agente/agente-claude";
import { decidirQuienTrabaja, leerValorModelo, lineaSinAgente, unirConversaciones, VALOR_AGENTE } from "@/lib/claude/conversaciones";
import type { PreferenciaIA } from "@/lib/claude/agente/reglas";

interface Chat {
  id: string;
  titulo: string;
  modelo: string | null;
  esfuerzo: Esfuerzo | null;
  instrucciones?: string | null;
  estilo?: EstiloRespuesta;
  fijado_at?: string | null;
  busqueda_web?: boolean;
  archivado_at: string | null;
  updated_at: string;
}
interface AdjuntoLocal {
  nombre: string;
  tipo: string;
  datos: string;
  bytes: number;
}
interface Mensaje {
  id: string;
  /** Id real en la base (el local se cambia por este cuando el servidor lo informa). */
  idServidor?: string;
  rol: "usuario" | "claude";
  texto: string;
  pensamiento?: string;
  estado: "ok" | "cortado" | "error" | "escribiendo";
  modelo?: string | null;
  aviso?: string | null;
  costoUsd?: number;
  tokensEntrada?: number;
  tokensSalida?: number;
  busquedas?: number;
  buscando?: boolean;
  citas?: Cita[];
  herramientas?: string[];
  consultando?: boolean;
  adjuntos?: AdjuntoMeta[];
}

const PREF = "claude-chat:pref";
const PREF_AGENTE = "claude-agente-preferencia";
const PREF_MODELO_AGENTE = "claude-agente-modelo";
const PLANTILLAS = "claude-chat:plantillas";
const LADO_MAX_IMAGEN = 1568;
const SUGERENCIAS: Plantilla[] = [
  { nombre: "Redactar una respuesta a un cliente", texto: "Redactá una respuesta cordial y clara para un cliente que pregunta por el estado de su consulta. Tono profesional, en voseo, sin promesas de resultado." },
  { nombre: "Resumir un PDF", texto: "Resumí el PDF adjunto en una página: puntos clave, fechas, montos y qué falta definir." },
  { nombre: "Ideas de contenido", texto: "Dame 10 ideas de contenido para redes sociales de esta semana, con gancho para los primeros segundos y un pedido de acción al final." },
  { nombre: "Revisar un texto legal", texto: "Revisá el siguiente texto legal: marcá ambigüedades, cláusulas riesgosas y propuestas de redacción más clara.\n\n" },
];
const ATAJOS: [string, string][] = [
  ["Enter", "Enviar el mensaje"],
  ["Mayús + Enter", "Nueva línea"],
  ["Ctrl + K", "Buscar entre tus conversaciones"],
  ["Ctrl + N", "Chat nuevo (en una ventana de aplicación; el navegador la reserva: ahí, Ctrl + Mayús + O)"],
  ["/", "Plantillas guardadas (al empezar el mensaje)"],
  ["?", "Mostrar u ocultar esta ayuda"],
  ["Esc", "Cerrar menús y cuadros"],
];

let _n = 0;
const idLocal = () => `local-${Date.now()}-${++_n}`;

function leerArchivoBase64(f: Blob): Promise<string> {
  return new Promise((ok, mal) => {
    const lector = new FileReader();
    lector.onload = () => ok(String(lector.result ?? "").split(",")[1] ?? "");
    lector.onerror = () => mal(new Error("No pude leer el archivo."));
    lector.readAsDataURL(f);
  });
}

/** Achica las imágenes grandes en el navegador (lado máximo y JPEG) para que entren en el tope. */
async function prepararArchivo(f: File): Promise<AdjuntoLocal> {
  const tipo = f.type;
  const esImagenAchicable = (TIPOS_IMAGEN as readonly string[]).includes(tipo) && tipo !== "image/gif";
  if (esImagenAchicable && typeof createImageBitmap === "function") {
    try {
      const img = await createImageBitmap(f);
      const escala = Math.min(1, LADO_MAX_IMAGEN / Math.max(img.width, img.height));
      if (escala < 1 || f.size > 800 * 1024) {
        const lienzo = document.createElement("canvas");
        lienzo.width = Math.max(1, Math.round(img.width * escala));
        lienzo.height = Math.max(1, Math.round(img.height * escala));
        const c = lienzo.getContext("2d");
        if (c) {
          c.fillStyle = "#ffffff";
          c.fillRect(0, 0, lienzo.width, lienzo.height);
          c.drawImage(img, 0, 0, lienzo.width, lienzo.height);
          const blob: Blob | null = await new Promise((r) => lienzo.toBlob(r, "image/jpeg", 0.85));
          img.close?.();
          if (blob && blob.size < f.size) {
            const datos = await leerArchivoBase64(blob);
            return { nombre: f.name.replace(/\.[^.]+$/, "") + ".jpg", tipo: "image/jpeg", datos, bytes: bytesDeBase64(datos) };
          }
        }
      }
      img.close?.();
    } catch {
      /* si no se puede achicar, va como está */
    }
  }
  const datos = await leerArchivoBase64(f);
  return { nombre: f.name, tipo, datos, bytes: bytesDeBase64(datos) };
}

/** Menús «⋯» con teclado (patrón de menú de ARIA): al abrir, el foco va a la primera opción; flechas, Inicio y Fin. */
function enfocarPrimeraOpcion(el: HTMLDivElement | null) {
  el?.querySelector<HTMLElement>('[role="menuitem"]:not(:disabled)')?.focus();
}
function teclasDeMenu(e: ReactKeyboardEvent<HTMLDivElement>) {
  const opciones = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)'));
  if (!opciones.length) return;
  const i = opciones.indexOf(document.activeElement as HTMLElement);
  let j: number | null = null;
  if (e.key === "ArrowDown") j = (i + 1) % opciones.length;
  else if (e.key === "ArrowUp") j = (i - 1 + opciones.length) % opciones.length;
  else if (e.key === "Home") j = 0;
  else if (e.key === "End") j = opciones.length - 1;
  if (j === null) return;
  e.preventDefault();
  opciones[j].focus();
}

function nombreModelo(estado: EstadoClaude | null, id: string | null | undefined) {
  return estado?.modelos.find((m) => m.id === id)?.nombre ?? null;
}

function metaDeLocal(a: AdjuntoLocal[]): AdjuntoMeta[] {
  return a.map((x) => ({ nombre: x.nombre, tipo: x.tipo, bytes: x.bytes }));
}

function esSoporteVoz(): { dictado: boolean; lectura: boolean } {
  if (typeof window === "undefined") return { dictado: false, lectura: false };
  const w = window as any;
  return { dictado: !!(w.SpeechRecognition || w.webkitSpeechRecognition), lectura: "speechSynthesis" in window };
}

export function ChatClaude({ hayClave }: { hayClave: boolean }) {
  const [estado, setEstado] = useState<EstadoClaude | null>(null);
  const [chats, setChats] = useState<Chat[]>([]);
  const [verArchivados, setVerArchivados] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const [avisoLista, setAvisoLista] = useState<string | null>(null);
  const [chatId, setChatId] = useState<string | null>(null);
  const [tituloChat, setTituloChat] = useState("");
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [texto, setTexto] = useState("");
  const [modelo, setModelo] = useState<string>("");
  const [esfuerzo, setEsfuerzo] = useState<Esfuerzo | "">("");
  const [pensarMas, setPensarMas] = useState(false);
  const [busquedaWeb, setBusquedaWeb] = useState(false);
  const [conexiones, setConexiones] = useState(true);
  const [instrucciones, setInstrucciones] = useState("");
  const [estilo, setEstilo] = useState<EstiloRespuesta>("normal");
  const [ajustesAbiertos, setAjustesAbiertos] = useState(false);
  const [adjuntos, setAdjuntos] = useState<AdjuntoLocal[]>([]);
  const [avisoAdjuntos, setAvisoAdjuntos] = useState<string | null>(null);
  const [arrastrando, setArrastrando] = useState(false);
  const [generando, setGenerando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [panelAbierto, setPanelAbierto] = useState(false);
  const [lateralPlegado, setLateralPlegado] = useState(false);
  const [menuChat, setMenuChat] = useState<string | null>(null);
  const [menuCab, setMenuCab] = useState(false);
  const [renombrando, setRenombrando] = useState<string | null>(null);
  const [nombreNuevo, setNombreNuevo] = useState("");
  const [editandoTitulo, setEditandoTitulo] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [textoEdicion, setTextoEdicion] = useState("");
  const [copiado, setCopiado] = useState<string | null>(null);
  const [leyendo, setLeyendo] = useState<string | null>(null);
  const [dictando, setDictando] = useState(false);
  const [voz, setVoz] = useState({ dictado: false, lectura: false });
  const [ayuda, setAyuda] = useState(false);
  const [plantillasAbiertas, setPlantillasAbiertas] = useState(false);
  const [plantillas, setPlantillas] = useState<Plantilla[]>([]);
  const [alFinal, setAlFinal] = useState(true);
  const [hora, setHora] = useState<number | null>(null);
  // Inicio, pestañas y barra izquierda (12/12, cerebro/diseno-claude-inicio.md).
  const [ahora, setAhora] = useState<Date | null>(null);
  const [bitacora, setBitacora] = useState<FilaBitacoraMin[]>([]);
  const [cargandoSeguir, setCargandoSeguir] = useState(true);
  const [avisoSeguir, setAvisoSeguir] = useState<string | null>(null);
  const [filtroLista, setFiltroLista] = useState<"todo" | "chat" | "agente">("todo");
  const [abiertas, setAbiertas] = useState<{ clave: string; tipo: "chat" | "agente"; id: string; titulo: string }[]>([]);
  const [estadosPestana, setEstadosPestana] = useState<Record<string, EstadoPestana>>({});
  const [estadoVivoAgente, setEstadoVivoAgente] = useState<EstadoPestana>("listo");
  const corte = useRef<AbortController | null>(null);
  const charla = useRef<HTMLDivElement | null>(null);
  const fin = useRef<HTMLDivElement | null>(null);
  const entrada = useRef<HTMLTextAreaElement | null>(null);
  const botonPanel = useRef<HTMLButtonElement | null>(null);
  const buscador = useRef<HTMLInputElement | null>(null);
  const botonMas = useRef<HTMLButtonElement | null>(null);
  const archivoInput = useRef<HTMLInputElement | null>(null);
  const reconocimiento = useRef<any>(null);
  const contadorArrastre = useRef(0);
  // Pantalla única: el agente y sus sesiones en la misma lista y la misma caja.
  const [agente, setAgente] = useState<EstadoAgente | null>(null);
  const [agenteConsultado, setAgenteConsultado] = useState(false);
  const [sesiones, setSesiones] = useState<SesionAgente[]>([]);
  const [vista, setVista] = useState<"chat" | "agente">("chat");
  const [sesionAbierta, setSesionAbierta] = useState<SesionAgente | null>(null);
  const [sesionInfo, setSesionInfo] = useState<SesionAgente | null>(null);
  const [preferencia, setPreferencia] = useState<PreferenciaIA>("claude");
  const [verCambios, setVerCambios] = useState(false);
  const [menuSesion, setMenuSesion] = useState<string | null>(null);
  const [prepararAbierto, setPrepararAbierto] = useState(false);
  const [modeloAgente, setModeloAgente] = useState("");
  const [preparando, setPreparando] = useState(false);
  const [resultadoPreparar, setResultadoPreparar] = useState<string[] | null>(null);
  const tocado = useRef(false);
  const pendienteAdjuntar = useRef(false);
  const nuevoRef = useRef<() => void>(() => undefined);

  // Modelos, preferencias guardadas y plantillas.
  useEffect(() => {
    setVoz(esSoporteVoz());
    const ya = new Date();
    setHora(ya.getHours());
    setAhora(ya);
    void leerEstadoClaude().then((e) => {
      setEstado(e);
      let guardado: { modelo?: string; esfuerzo?: string; pensarMas?: boolean; plegado?: boolean; conexiones?: boolean } = {};
      try {
        guardado = JSON.parse(localStorage.getItem(PREF) ?? "{}") ?? {};
        setPlantillas(leerPlantillas(JSON.parse(localStorage.getItem(PLANTILLAS) ?? "[]")));
      } catch {
        /* nada guardado */
      }
      const todos = [...e.modelos, ...(e.gemini ? [e.gemini] : [])];
      const m = todos.find((x) => x.id === guardado.modelo)?.id ?? e.predeterminado ?? todos[0]?.id ?? "";
      setConexiones(guardado.conexiones !== false);
      setModelo(m);
      setPensarMas(guardado.pensarMas === true);
      setLateralPlegado(guardado.plegado === true);
      setEsfuerzo((ESFUERZOS as readonly string[]).includes(guardado.esfuerzo ?? "") ? (guardado.esfuerzo as Esfuerzo) : "");
      let modeloAg: string | null = null;
      try {
        modeloAg = localStorage.getItem(PREF_MODELO_AGENTE);
      } catch {
        /* modo privado */
      }
      setModeloAgente(e.modelos.find((x) => x.id === modeloAg)?.id ?? e.predeterminadoAgente ?? e.modelos[0]?.id ?? "");
    });
  }, []);

  // El agente: si está listo, una conversación nueva la trabaja él.
  const cargarAgente = useCallback(async () => {
    const r = await fetch("/api/claude/agente/estado", { cache: "no-store" }).catch(() => null);
    const d = r && r.ok ? ((await r.json().catch(() => null)) as EstadoAgente | null) : null;
    setAgente(d);
    setAgenteConsultado(true);
    return d;
  }, []);
  const cargarSesiones = useCallback(async (archivadas: boolean) => {
    const r = await fetch(`/api/claude/agente/sesiones${archivadas ? "?archivadas=1" : ""}`, { cache: "no-store" }).catch(() => null);
    const d = r && r.ok ? await r.json().catch(() => ({})) : {};
    setSesiones(Array.isArray(d?.sesiones) ? d.sesiones : []);
  }, []);
  useEffect(() => {
    try {
      setPreferencia(localStorage.getItem(PREF_AGENTE) === "gemini" ? "gemini" : "claude");
    } catch {
      /* modo privado */
    }
    void cargarAgente().then((e) => {
      if (decidirQuienTrabaja(e).trabaja === "agente" && !tocado.current) setVista("agente");
    });
  }, [cargarAgente]);
  useEffect(() => {
    void cargarSesiones(verArchivados);
  }, [verArchivados, cargarSesiones]);

  useEffect(() => {
    if (!modelo) return;
    try {
      localStorage.setItem(PREF, JSON.stringify({ modelo, esfuerzo, pensarMas, plegado: lateralPlegado, conexiones }));
    } catch {
      /* modo privado */
    }
  }, [modelo, esfuerzo, pensarMas, lateralPlegado, conexiones]);

  const cargarChats = useCallback(async (archivados: boolean, q: string) => {
    const qs = new URLSearchParams();
    if (archivados) qs.set("archivados", "1");
    if (q.trim()) qs.set("q", q.trim());
    const r = await fetch(`/api/claude/chats${qs.size ? `?${qs}` : ""}`, { cache: "no-store" }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (!r || !r.ok) {
      setAvisoLista(d?.error ?? "No pude leer los chats.");
      return;
    }
    setAvisoLista(d?.aviso ?? null);
    setChats(Array.isArray(d?.chats) ? d.chats : []);
  }, []);

  // La búsqueda espera un instante a que termines de escribir.
  useEffect(() => {
    const t = window.setTimeout(() => void cargarChats(verArchivados, busqueda), busqueda ? 250 : 0);
    return () => window.clearTimeout(t);
  }, [verArchivados, busqueda, cargarChats]);

  // Seguir el final solo si ya estabas abajo.
  useEffect(() => {
    if (alFinal) fin.current?.scrollIntoView({ block: "end" });
  }, [mensajes, alFinal]);

  function alScroll() {
    const el = charla.current;
    if (!el) return;
    setAlFinal(el.scrollHeight - el.scrollTop - el.clientHeight < 140);
  }

  // Atajos globales: Ctrl/Cmd+K busca chats, «?» abre la ayuda y Escape cierra lo abierto.
  useEffect(() => {
    const al = (e: KeyboardEvent) => {
      const enCampo = (e.target as HTMLElement | null)?.closest("input, textarea, select, [contenteditable='true']");
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setLateralPlegado(false);
        setPanelAbierto(true);
        window.setTimeout(() => buscador.current?.focus(), 30);
      } else if ((e.ctrlKey || e.metaKey) && !e.altKey && ((e.shiftKey && e.key.toLowerCase() === "o") || (!e.shiftKey && e.key.toLowerCase() === "n"))) {
        // Chat nuevo. Los navegadores reservan Ctrl+N en una pestaña: ahí vale Ctrl+Mayús+O.
        e.preventDefault();
        nuevoRef.current();
      } else if (e.key === "?" && !enCampo) {
        e.preventDefault();
        setAyuda((v) => !v);
      } else if (e.key === "Escape") {
        if (ayuda) setAyuda(false);
        else if (menuChat || menuSesion || menuCab || plantillasAbiertas) {
          if (menuCab) botonMas.current?.focus();
          setMenuChat(null);
          setMenuSesion(null);
          setMenuCab(false);
          setPlantillasAbiertas(false);
        } else if (panelAbierto) {
          setPanelAbierto(false);
          botonPanel.current?.focus();
        }
      }
    };
    window.addEventListener("keydown", al);
    return () => window.removeEventListener("keydown", al);
  }, [ayuda, menuChat, menuSesion, menuCab, plantillasAbiertas, panelAbierto]);

  useEffect(
    () => () => {
      reconocimiento.current?.stop?.();
      if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    },
    []
  );

  const todosModelos = useMemo(() => [...(estado?.modelos ?? []), ...(estado?.gemini ? [estado.gemini] : [])], [estado]);
  const modeloActual = todosModelos.find((m) => m.id === modelo) ?? null;
  const esGeminiSel = modelo === ID_GEMINI;
  const esfuerzosModelo = modeloActual?.esfuerzos ?? [];
  const bloqueado = esGeminiSel ? !estado?.gemini : !hayClave || !estado?.hayClave || !!estado?.presupuesto?.bloquea || !modeloActual;
  const aceptaImagenes = !!modeloActual?.imagenes;
  const aceptaPdf = !!modeloActual?.pdf;
  const aceptaArchivos = aceptaImagenes || aceptaPdf;
  const tiposAceptados = [...(aceptaImagenes ? TIPOS_IMAGEN : []), ...(aceptaPdf ? [TIPO_PDF] : [])].join(",");
  const bytesAdjuntos = adjuntos.reduce((n, a) => n + a.bytes, 0);
  const quien = useMemo(() => decidirQuienTrabaja(agente), [agente]);
  const agenteListo = quien.trabaja === "agente";
  const idSesion = sesionInfo?.id ?? sesionAbierta?.id ?? null;
  const enAgente = vista === "agente" && !!agente && (agenteListo || !!idSesion);
  const itemsTodos = useMemo(() => unirConversaciones(chats, sesiones, busqueda), [chats, sesiones, busqueda]);
  const items = useMemo(() => (filtroLista === "todo" ? itemsTodos : itemsTodos.filter((x) => x.tipo === filtroLista)), [itemsTodos, filtroLista]);
  const grupos = useMemo(() => agruparChats(items), [items]);
  const chatPorId = useMemo(() => new Map(chats.map((c) => [c.id, c])), [chats]);
  const sesionPorId = useMemo(() => new Map(sesiones.map((x) => [x.id, x])), [sesiones]);

  // ---- Inicio: lo que se ve sin conversación abierta (12/12) ----
  const claveActiva = enAgente ? (idSesion ? `agente:${idSesion}` : null) : chatId ? `chat:${chatId}` : null;
  const enInicio = agenteConsultado && !claveActiva && mensajes.length === 0;
  const tituloPestana = enAgente ? sesionInfo?.titulo || sesionAbierta?.titulo || "Sesión del agente" : tituloChat || chats.find((c) => c.id === chatId)?.titulo || "Chat";

  // Cada conversación que se abre (o se empieza) queda como pestaña; el título se mantiene al día.
  useEffect(() => {
    if (!claveActiva) return;
    const tipo: "agente" | "chat" = claveActiva.startsWith("agente:") ? "agente" : "chat";
    const id = claveActiva.slice(tipo === "agente" ? 7 : 5);
    setAbiertas((l) => {
      const i = l.findIndex((x) => x.clave === claveActiva);
      if (i < 0) return [...l, { clave: claveActiva, tipo, id, titulo: tituloPestana }].slice(-8);
      if (l[i].titulo === tituloPestana) return l;
      return l.map((x, k) => (k === i ? { ...x, titulo: tituloPestana } : x));
    });
  }, [claveActiva, tituloPestana]);

  // Estado de la pestaña activa: la charla trabaja mientras genera; el agente informa el suyo.
  useEffect(() => {
    if (!claveActiva) return;
    const est: EstadoPestana = enAgente ? estadoVivoAgente : generando ? "trabajando" : "listo";
    setEstadosPestana((p) => (p[claveActiva] === est ? p : { ...p, [claveActiva]: est }));
  }, [claveActiva, enAgente, estadoVivoAgente, generando]);

  // «Seguí donde lo dejaste»: la bitácora común del Cerebro, al abrir y cada vez que se vuelve al inicio.
  useEffect(() => {
    if (!enInicio) return;
    const ctl = new AbortController();
    setAhora(new Date());
    fetch("/api/claude/seguir", { cache: "no-store", signal: ctl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: { disponible?: boolean; aviso?: string | null; entradas?: FilaBitacoraMin[] }) => {
        setBitacora(Array.isArray(d.entradas) ? d.entradas : []);
        setAvisoSeguir(d.disponible === false ? "La bitácora del Cerebro no está disponible ahora: se muestran los chats y las sesiones." : null);
      })
      .catch((err) => {
        if ((err as Error).name !== "AbortError") setAvisoSeguir("No pude leer la bitácora del Cerebro ahora: se muestran los chats y las sesiones.");
      })
      .finally(() => setCargandoSeguir(false));
    return () => ctl.abort();
  }, [enInicio]);

  const seguir = useMemo(() => armarSeguir({ bitacora, chats, sesiones }), [bitacora, chats, sesiones]);
  const pestanas: Pestana[] = abiertas.map((x) => ({ clave: x.clave, tipo: x.tipo, titulo: x.titulo, estado: estadosPestana[x.clave] ?? "listo" }));

  function elegirPestana(clave: string | null) {
    if (generando) return;
    if (clave === null) return chatNuevo();
    const a = abiertas.find((x) => x.clave === clave);
    if (!a) return;
    if (a.tipo === "chat") {
      const c = chatPorId.get(a.id);
      void abrirChat(c ?? { id: a.id, titulo: a.titulo, modelo: null, esfuerzo: null, archivado_at: null, updated_at: "" });
    } else {
      const s = sesionPorId.get(a.id);
      if (s) abrirSesionAgente(s);
      else setAbiertas((l) => l.filter((x) => x.clave !== clave));
    }
  }
  function cerrarPestana(clave: string) {
    if (clave === claveActiva) {
      if (generando) return;
      chatNuevo();
    }
    setAbiertas((l) => l.filter((x) => x.clave !== clave));
  }
  function elegirVistaLateral(v: VistaLateral) {
    if (v === "inicio") {
      setFiltroLista("todo");
      chatNuevo();
      return;
    }
    const f = v === "chats" ? "chat" : "agente";
    setVerArchivados(false);
    setFiltroLista((actual) => (actual === f ? "todo" : f));
  }
  /** Un atajo carga el pedido en la caja de la charla; «Nuevo chat» abre uno limpio. */
  function alAtajoChat(texto: string | null) {
    if (texto === null) return chatNuevo();
    setTexto(texto);
    window.setTimeout(() => {
      const el = entrada.current;
      if (!el) return;
      el.focus();
      el.style.height = "auto";
      el.style.height = `${Math.min(el.scrollHeight, 320)}px`;
    }, 0);
  }
  function abrirDeSeguir(it: ItemSeguir, usar: (t: string) => void) {
    if (it.tipo === "chat") {
      const c = chatPorId.get(it.id);
      if (c) void abrirChat(c);
    } else if (it.tipo === "agente") {
      const s = sesionPorId.get(it.id);
      if (s) abrirSesionAgente(s);
    } else if (it.pedido) usar(it.pedido);
  }
  const estadoDisp = disponibilidad({
    cargando: !agenteConsultado || !estado,
    trabaja: quien.trabaja,
    motivoAgente: quien.trabaja === "chat" ? quien.motivo : null,
    bloqueado: bloqueado && !agenteListo,
    motivoBloqueo: esGeminiSel ? "Gemini no está configurado" : !hayClave || (estado && !estado.hayClave) ? "falta la clave de Claude en Vercel" : estado?.presupuesto?.bloquea ? estado.presupuesto.motivo : !modeloActual ? "no hay modelos para elegir" : null,
  });
  const fechaHoy = ahora ? fechaLarga(ahora) : null;
  nuevoRef.current = chatNuevo;

  // «Adjuntar» desde la caja del agente: pasa a charla y abre el selector de archivos.
  useEffect(() => {
    if (vista === "chat" && pendienteAdjuntar.current) {
      pendienteAdjuntar.current = false;
      archivoInput.current?.click();
    }
  }, [vista]);

  function reiniciarAjustes(c?: Chat) {
    setInstrucciones(c?.instrucciones ?? "");
    setEstilo(c?.estilo ?? "normal");
    setBusquedaWeb(c?.busqueda_web === true);
  }

  async function abrirChat(c: Chat) {
    if (generando) return;
    tocado.current = true;
    setVista("chat");
    setSesionAbierta(null);
    setSesionInfo(null);
    setVerCambios(false);
    setPrepararAbierto(false);
    setPanelAbierto(false);
    setMenuChat(null);
    setError(null);
    setChatId(c.id);
    setTituloChat(c.titulo);
    setMensajes([]);
    setAdjuntos([]);
    setEditandoId(null);
    reiniciarAjustes(c);
    setAlFinal(true);
    const r = await fetch(`/api/claude/chats/${c.id}`, { cache: "no-store" }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (!r || !r.ok) return setError(d?.error ?? "No pude abrir el chat.");
    if (d.chat) reiniciarAjustes(d.chat);
    setMensajes(
      ((d.mensajes ?? []) as any[]).map((m) => ({
        id: m.id,
        idServidor: m.id,
        rol: m.rol,
        texto: m.texto,
        estado: m.estado,
        modelo: m.modelo,
        costoUsd: m.costo_usd,
        tokensEntrada: m.tokens_entrada,
        tokensSalida: m.tokens_salida,
        pensamiento: m.pensamiento ?? "",
        citas: m.citas ?? [],
        herramientas: m.herramientas ?? [],
        busquedas: m.busquedas ?? 0,
        adjuntos: m.adjuntos ?? [],
      }))
    );
    if (c.modelo && todosModelos.some((m) => m.id === c.modelo)) setModelo(c.modelo);
    if (c.esfuerzo) setEsfuerzo(c.esfuerzo);
  }

  function chatNuevo() {
    if (generando) return;
    setVista(agenteListo ? "agente" : "chat");
    setSesionAbierta(null);
    setSesionInfo(null);
    setVerCambios(false);
    setPrepararAbierto(false);
    setChatId(null);
    setTituloChat("");
    setMensajes([]);
    setAdjuntos([]);
    setEditandoId(null);
    setError(null);
    setPanelAbierto(false);
    reiniciarAjustes();
    window.setTimeout(() => entrada.current?.focus(), 0);
  }

  function abrirSesionAgente(x: SesionAgente) {
    if (generando) return;
    tocado.current = true;
    setPanelAbierto(false);
    setMenuSesion(null);
    setError(null);
    setChatId(null);
    setTituloChat("");
    setMensajes([]);
    setAdjuntos([]);
    setEditandoId(null);
    setAjustesAbiertos(false);
    setPrepararAbierto(false);
    setVerCambios(false);
    setPreferencia(x.preferencia);
    setSesionAbierta(x);
    setSesionInfo(x);
    setVista("agente");
  }

  const alSesionAgente = useCallback((x: SesionAgente | null) => {
    setSesionInfo(x);
    if (!x) return;
    setSesionAbierta((prev) => (prev?.id === x.id ? prev : x));
    setSesiones((l) => (l.some((y) => y.id === x.id) ? l.map((y) => (y.id === x.id ? x : y)) : [x, ...l]));
  }, []);

  async function archivarSesion(id: string) {
    setMenuSesion(null);
    setMenuCab(false);
    const r = await fetch(`/api/claude/agente/sesiones/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ archivar: true }) }).catch(() => null);
    if (!r?.ok) return setError("No pude archivar la conversación.");
    setSesiones((l) => l.filter((x) => x.id !== id));
    if (idSesion === id) chatNuevo();
  }

  /** El selector de modelo es la única forma de elegir quién trabaja: el agente o la charla. */
  function elegirModelo(v: string) {
    const e = leerValorModelo(v);
    tocado.current = true;
    if (e.tipo === "agente") {
      setPreferencia(e.preferencia);
      try {
        localStorage.setItem(PREF_AGENTE, e.preferencia);
      } catch {
        /* modo privado */
      }
      if (enAgente && idSesion) void fetch(`/api/claude/agente/sesiones/${idSesion}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ preferencia: e.preferencia }) }).catch(() => null);
      setVista("agente");
    } else {
      setModelo(e.modelo);
      if (enAgente && !idSesion) setVista("chat");
    }
  }

  async function prepararAgente() {
    setPreparando(true);
    setError(null);
    setResultadoPreparar(null);
    try {
      try {
        if (modeloAgente) localStorage.setItem(PREF_MODELO_AGENTE, modeloAgente);
      } catch {
        /* modo privado */
      }
      const r = await fetch("/api/claude/agente/preparar", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ modelo: modeloAgente || null }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok && !Array.isArray(d?.avisos)) throw new Error(d?.error ?? "No pude preparar el agente.");
      setResultadoPreparar([...(d.pasos ?? []), ...(d.avisos ?? [])]);
      const e = await cargarAgente();
      if (decidirQuienTrabaja(e).trabaja === "agente" && !chatId && mensajes.length === 0) setVista("agente");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPreparando(false);
    }
  }

  async function cambiarChat(id: string, cuerpo: Record<string, unknown>, mensajeError: string) {
    const r = await fetch(`/api/claude/chats/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(cuerpo) }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    if (!r || !r.ok) {
      setError(d?.error ?? mensajeError);
      return null;
    }
    return d.chat as Chat;
  }

  async function guardarNombre(id: string, titulo: string) {
    const t = titulo.trim();
    setRenombrando(null);
    setEditandoTitulo(false);
    if (!t) return;
    const c = await cambiarChat(id, { titulo: t }, "No pude cambiar el nombre.");
    if (!c) return;
    setChats((cs) => cs.map((x) => (x.id === id ? { ...x, titulo: c.titulo } : x)));
    if (id === chatId) setTituloChat(c.titulo);
  }

  async function archivar(id: string, accion: boolean) {
    setMenuChat(null);
    setMenuCab(false);
    const c = await cambiarChat(id, { archivar: accion }, "No pude guardar el cambio.");
    if (!c) return;
    setChats((cs) => cs.filter((x) => x.id !== id));
    if (accion && chatId === id) chatNuevo();
  }

  async function fijar(id: string, fijado: boolean) {
    setMenuChat(null);
    const c = await cambiarChat(id, { fijar: fijado }, "No pude fijar el chat.");
    if (c) void cargarChats(verArchivados, busqueda);
  }

  async function guardarAjustes() {
    if (!chatId) {
      setAjustesAbiertos(false);
      return;
    }
    const c = await cambiarChat(chatId, { instrucciones, estilo, busquedaWeb }, "No pude guardar las instrucciones.");
    if (c) setAjustesAbiertos(false);
  }

  function exportar() {
    setMenuCab(false);
    const md = chatAMarkdown(
      tituloChat || "Chat",
      mensajes.map((m) => ({ rol: m.rol, texto: m.texto, adjuntos: m.adjuntos })),
      nombreModelo(estado, modelo)
    );
    const url = URL.createObjectURL(new Blob([md], { type: "text/markdown;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = nombreArchivoChat(tituloChat || "chat");
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  // ---- Adjuntos: clip, arrastrar y pegar ----
  async function agregarArchivos(lista: File[]) {
    setAvisoAdjuntos(null);
    if (!lista.length) return;
    if (!aceptaArchivos) return setAvisoAdjuntos("Este modelo no recibe archivos. Elegí otro para adjuntar.");
    const nuevos: AdjuntoLocal[] = [];
    let total = bytesAdjuntos;
    for (const f of lista) {
      const esImg = (TIPOS_IMAGEN as readonly string[]).includes(f.type);
      const esPdf = f.type === TIPO_PDF;
      if (!(esImg && aceptaImagenes) && !(esPdf && aceptaPdf)) {
        setAvisoAdjuntos(`«${f.name}» no se puede adjuntar: ${esImg ? "este modelo no lee imágenes" : esPdf ? "este modelo no lee PDF" : "solo imágenes JPG, PNG, GIF, WebP y PDF"}.`);
        continue;
      }
      if (adjuntos.length + nuevos.length >= MAX_ADJUNTOS) {
        setAvisoAdjuntos(`Máximo ${MAX_ADJUNTOS} archivos por mensaje.`);
        break;
      }
      try {
        const a = await prepararArchivo(f);
        if (total + a.bytes > MAX_BYTES_ADJUNTOS) {
          setAvisoAdjuntos(`«${f.name}» no entra: el total pasaría los ${formatoTamano(MAX_BYTES_ADJUNTOS)} (hay ${formatoTamano(total)}). ${TEXTO_LIMITE_ADJUNTOS}`);
          continue;
        }
        total += a.bytes;
        nuevos.push(a);
      } catch (e) {
        setAvisoAdjuntos((e as Error).message);
      }
    }
    if (nuevos.length) setAdjuntos((a) => [...a, ...nuevos]);
  }

  function alPegar(e: ClipboardEvent<HTMLTextAreaElement>) {
    const archivos = Array.from(e.clipboardData?.files ?? []);
    if (archivos.length) {
      e.preventDefault();
      void agregarArchivos(archivos);
    }
  }
  function alArrastrar(e: DragEvent<HTMLElement>, entra: boolean) {
    if (!Array.from(e.dataTransfer?.types ?? []).includes("Files")) return;
    e.preventDefault();
    contadorArrastre.current = Math.max(0, contadorArrastre.current + (entra ? 1 : -1));
    setArrastrando(contadorArrastre.current > 0);
  }
  function alSoltar(e: DragEvent<HTMLElement>) {
    e.preventDefault();
    contadorArrastre.current = 0;
    setArrastrando(false);
    if (enAgente) {
      // El agente no recibe archivos: una conversación nueva pasa a charla.
      if (idSesion) return setError("El agente no recibe archivos: para adjuntarlos, empezá una conversación nueva de charla.");
      setVista("chat");
    }
    void agregarArchivos(Array.from(e.dataTransfer?.files ?? []));
  }

  // ---- Voz del navegador (sin costo) ----
  function dictar() {
    if (dictando) {
      reconocimiento.current?.stop?.();
      return;
    }
    const w = window as any;
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = "es-AR";
    rec.interimResults = false;
    rec.continuous = true;
    rec.onresult = (ev: any) => {
      let dicho = "";
      for (let i = ev.resultIndex; i < ev.results.length; i++) if (ev.results[i].isFinal) dicho += ev.results[i][0].transcript;
      if (dicho) setTexto((t) => `${t}${t && !/\s$/.test(t) ? " " : ""}${dicho.trim()}`);
    };
    rec.onend = () => setDictando(false);
    rec.onerror = () => setDictando(false);
    reconocimiento.current = rec;
    setDictando(true);
    rec.start();
  }

  function leerEnVoz(m: Mensaje) {
    const s = window.speechSynthesis;
    if (!s) return;
    if (leyendo === m.id) {
      s.cancel();
      setLeyendo(null);
      return;
    }
    s.cancel();
    const u = new SpeechSynthesisUtterance(textoParaLeer(m.texto));
    u.lang = "es-AR";
    u.onend = () => setLeyendo(null);
    u.onerror = () => setLeyendo(null);
    setLeyendo(m.id);
    s.speak(u);
  }

  function guardarPlantilla() {
    const t = texto.trim();
    if (!t) return;
    const nombre = t.split("\n")[0].slice(0, 40) || "Plantilla";
    const lista = [{ nombre, texto: t }, ...plantillas.filter((p) => p.texto !== t)].slice(0, 30);
    setPlantillas(lista);
    try {
      localStorage.setItem(PLANTILLAS, JSON.stringify(lista));
    } catch {
      /* modo privado */
    }
    setPlantillasAbiertas(false);
  }

  function usarPlantilla(p: Plantilla) {
    setTexto(p.texto);
    setPlantillasAbiertas(false);
    window.setTimeout(() => entrada.current?.focus(), 0);
  }

  // ---- Enviar, editar y volver a generar ----
  async function ejecutar(a: { accion: "enviar" | "regenerar" | "editar"; texto: string; adjuntos?: AdjuntoLocal[]; mensajeId?: string }) {
    if (generando || bloqueado) return;
    setError(null);
    setAlFinal(true);
    const idRespuesta = idLocal();
    const idUsuario = idLocal();
    const placeholder: Mensaje = { id: idRespuesta, rol: "claude", texto: "", pensamiento: "", estado: "escribiendo", modelo };
    const meta = metaDeLocal(a.adjuntos ?? []);
    setMensajes((ms) => {
      if (a.accion === "regenerar") {
        let i = ms.length;
        while (i > 0 && ms[i - 1].rol !== "usuario") i--;
        return [...ms.slice(0, i), placeholder];
      }
      if (a.accion === "editar") {
        const i = ms.findIndex((m) => (m.idServidor ?? m.id) === a.mensajeId);
        const previo = i >= 0 ? ms[i] : null;
        const base = i >= 0 ? ms.slice(0, i) : ms;
        return [...base, { id: idUsuario, rol: "usuario", texto: a.texto, estado: "ok", adjuntos: previo?.adjuntos ?? [] }, placeholder];
      }
      return [...ms, { id: idUsuario, rol: "usuario", texto: a.texto, estado: "ok", adjuntos: meta }, placeholder];
    });
    setGenerando(true);
    const ctrl = new AbortController();
    corte.current = ctrl;
    const cambiar = (f: (m: Mensaje) => Mensaje) => setMensajes((ms) => ms.map((m) => (m.id === idRespuesta ? f(m) : m)));
    let chatDelPedido = chatId;
    try {
      const r = await fetch("/api/claude/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          chatId,
          accion: a.accion,
          mensajeId: a.mensajeId,
          texto: a.texto,
          ...(a.adjuntos ? { adjuntos: a.adjuntos.map(({ nombre, tipo, datos }) => ({ nombre, tipo, datos })) } : {}),
          modelo,
          esfuerzo: esfuerzo || null,
          pensarMas,
          busquedaWeb: busquedaWeb && !esGeminiSel,
          conexiones,
          instrucciones: instrucciones.trim() || null,
          estilo,
        }),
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
            if (ev.mensajeUsuarioId) setMensajes((ms) => ms.map((m) => (m.id === idUsuario ? { ...m, idServidor: ev.mensajeUsuarioId } : m)));
            if (!chatDelPedido) {
              chatDelPedido = ev.chatId;
              setChatId(ev.chatId);
              setVerArchivados(false);
              setTituloChat(a.texto.slice(0, 60));
              void cargarChats(false, busqueda);
            }
            if (ev.aviso) cambiar((m) => ({ ...m, aviso: ev.aviso }));
          } else if (ev.tipo === "pensando") cambiar((m) => ({ ...m, pensamiento: (m.pensamiento ?? "") + ev.texto }));
          else if (ev.tipo === "herramienta") cambiar((m) => ({ ...m, consultando: true, herramientas: (m.herramientas ?? []).includes(ev.etiqueta) ? m.herramientas : [...(m.herramientas ?? []), ev.etiqueta] }));
          else if (ev.tipo === "buscando") cambiar((m) => ({ ...m, buscando: true, busquedas: (m.busquedas ?? 0) + 1 }));
          else if (ev.tipo === "texto") cambiar((m) => ({ ...m, texto: m.texto + ev.texto, buscando: false, consultando: false }));
          else if (ev.tipo === "titulo") {
            setTituloChat(ev.titulo);
            setChats((cs) => cs.map((c) => (c.id === ev.chatId ? { ...c, titulo: ev.titulo } : c)));
          } else if (ev.tipo === "fin")
            cambiar((m) => ({
              ...m,
              idServidor: ev.mensajeId ?? undefined,
              buscando: false,
              consultando: false,
              herramientas: ev.herramientas?.length ? ev.herramientas : m.herramientas,
              estado: ev.estado === "cortado" ? "cortado" : "ok",
              aviso: ev.aviso ?? m.aviso ?? null,
              costoUsd: ev.costoUsd,
              tokensEntrada: ev.tokensEntrada,
              tokensSalida: ev.tokensSalida,
              busquedas: ev.busquedas ?? m.busquedas,
              citas: ev.citas ?? [],
              texto: m.texto || ev.aviso || "",
            }));
          else if (ev.tipo === "error") cambiar((m) => ({ ...m, estado: "error", buscando: false, aviso: ev.mensaje }));
        }
      }
      void leerEstadoClaude(true).then(setEstado);
      void cargarChats(verArchivados, busqueda);
    } catch (e) {
      if ((e as Error).name === "AbortError") cambiar((m) => ({ ...m, estado: "cortado", buscando: false }));
      else cambiar((m) => ({ ...m, estado: "error", buscando: false, aviso: (e as Error).message }));
    } finally {
      setGenerando(false);
      corte.current = null;
      setMensajes((ms) => ms.map((m) => (m.id === idRespuesta && m.estado === "escribiendo" ? { ...m, estado: "cortado" } : m)));
    }
  }

  function enviar() {
    const limpio = texto.trim();
    if ((!limpio && adjuntos.length === 0) || generando || bloqueado) return;
    const lista = adjuntos;
    setTexto("");
    setAdjuntos([]);
    setAvisoAdjuntos(null);
    if (entrada.current) entrada.current.style.height = "auto";
    void ejecutar({ accion: "enviar", texto: limpio, adjuntos: lista });
  }

  function reenviarEdicion(m: Mensaje) {
    const limpio = textoEdicion.trim();
    if (!limpio) return;
    setEditandoId(null);
    void ejecutar({ accion: "editar", texto: limpio, mensajeId: m.idServidor ?? m.id });
  }

  function copiar(m: Mensaje) {
    void navigator.clipboard?.writeText(m.texto).then(() => {
      setCopiado(m.id);
      window.setTimeout(() => setCopiado(null), 1600);
    });
  }

  const p = estado?.presupuesto ?? null;
  const tituloActual = enAgente ? sesionInfo?.titulo || sesionAbierta?.titulo || "Conversación nueva" : tituloChat || chats.find((c) => c.id === chatId)?.titulo || (chatId ? "Chat" : "Conversación nueva");
  const nombreAgente = nombreModelo(estado, agente?.modelo) ?? agente?.modelo ?? null;
  const prefMostrada: PreferenciaIA = agente?.hayGemini ? preferencia : "claude";
  const lineaCharla = !agenteConsultado ? null : agenteListo ? (chatId ? null : "Charla: responde sin hacer cambios. Para que los haga, elegí «Agente» en el modelo.") : lineaSinAgente(quien);

  function selectorModelo(id: string) {
    const conAgente = !!agente && agenteListo && (enAgente || (!chatId && mensajes.length === 0));
    const conCharla = !enAgente || !idSesion;
    const cargando = !estado && !enAgente;
    return (
      <>
        <label htmlFor={id} className="sr-only">
          Modelo: quién responde
        </label>
        <select id={id} className="cl-select" value={enAgente ? VALOR_AGENTE[prefMostrada] : modelo} disabled={generando || cargando} onChange={(e) => elegirModelo(e.target.value)}>
          {cargando ? <option value="">Cargando modelos…</option> : null}
          {conAgente ? (
            <optgroup label="Agente: hace los cambios y te pide confirmación">
              <option value={VALOR_AGENTE.claude}>{`Agente${nombreAgente ? ` · ${nombreAgente}` : ""}${agente?.hayGemini ? " · Claude primero" : ""}`}</option>
              {agente?.hayGemini ? <option value={VALOR_AGENTE.gemini}>Agente · Gemini primero</option> : null}
            </optgroup>
          ) : null}
          {conCharla && !cargando ? (
            <optgroup label="Charla: responde sin hacer cambios">
              {estado && todosModelos.length === 0 ? <option value="">Sin modelos</option> : null}
              {todosModelos.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nombre}
                </option>
              ))}
            </optgroup>
          ) : null}
        </select>
      </>
    );
  }

  function itemSesion(x: SesionAgente) {
    const activaX = enAgente && idSesion === x.id;
    return (
      <li key={`agente-${x.id}`} className={`cl-item ${activaX ? "cl-item-activo" : ""}`}>
        <button type="button" className="cl-item-abrir" onClick={() => abrirSesionAgente(x)} aria-current={activaX ? "true" : undefined}>
          <span className="cl-item-texto">{x.titulo}</span>
          <span className="cl-item-etiqueta">
            Agente{x.estado_code === "publicada" ? " · publicado" : ""}
          </span>
        </button>
        {!verArchivados ? (
          <>
            <button type="button" className="cl-item-mas" aria-haspopup="menu" aria-expanded={menuSesion === x.id} aria-label={`Opciones de «${x.titulo}»`} onClick={() => setMenuSesion(menuSesion === x.id ? null : x.id)}>
              ···
            </button>
            {menuSesion === x.id ? (
              <div className="cl-menu" role="menu" aria-label={`Opciones de «${x.titulo}»`} ref={enfocarPrimeraOpcion} onKeyDown={teclasDeMenu}>
                <button type="button" role="menuitem" onClick={() => void archivarSesion(x.id)}>
                  Archivar
                </button>
              </div>
            ) : null}
          </>
        ) : null}
      </li>
    );
  }
  const ultimoUsuarioId = [...mensajes].reverse().find((m) => m.rol === "usuario")?.id;
  const ultimoClaudeId = [...mensajes].reverse().find((m) => m.rol === "claude")?.id;
  const saludo = hora === null ? "Hola" : saludoPorHora(hora);

  function itemChat(c: Chat) {
    return (
      <li key={c.id} className={`cl-item ${c.id === chatId ? "cl-item-activo" : ""}`}>
        {renombrando === c.id ? (
          <form
            className="cl-renombrar"
            onSubmit={(e) => {
              e.preventDefault();
              void guardarNombre(c.id, nombreNuevo);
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
            <button type="button" className="cl-item-mas" aria-haspopup="menu" aria-expanded={menuChat === c.id} aria-label={`Opciones de «${c.titulo}»`} onClick={() => setMenuChat(menuChat === c.id ? null : c.id)}>
              ···
            </button>
            {menuChat === c.id ? (
              <div className="cl-menu" role="menu" aria-label={`Opciones de «${c.titulo}»`} ref={enfocarPrimeraOpcion} onKeyDown={teclasDeMenu}>
                {!verArchivados ? (
                  <>
                    <button type="button" role="menuitem" onClick={() => void fijar(c.id, !c.fijado_at)}>
                      {c.fijado_at ? "Soltar" : "Fijar arriba"}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuChat(null);
                        setRenombrando(c.id);
                        setNombreNuevo(c.titulo);
                      }}
                    >
                      Renombrar
                    </button>
                  </>
                ) : null}
                <button type="button" role="menuitem" onClick={() => void archivar(c.id, !verArchivados)}>
                  {verArchivados ? "Restaurar" : "Archivar"}
                </button>
              </div>
            ) : null}
          </>
        )}
      </li>
    );
  }

  return (
    <div className={`cl ${lateralPlegado ? "cl-plegado" : ""}`} onDragEnter={(e) => alArrastrar(e, true)} onDragLeave={(e) => alArrastrar(e, false)} onDragOver={(e) => e.preventDefault()} onDrop={alSoltar}>
      <aside id="cl-chats" className={`cl-lado ${panelAbierto ? "cl-lado-abierto" : ""}`} aria-label="Barra de Claude">
        <div className="cl-lado-cab">
          <Link href="/perfiles" prefetch={false} className="cl-lat-volver">
            ← Panel
          </Link>
          <span className="cl-lat-marca">
            <span className="cl-lat-chispa" aria-hidden="true">
              ✻
            </span>
            Claude
          </span>
          <button type="button" className="cl-boton cl-solo-celu" onClick={() => setPanelAbierto(false)} aria-label="Cerrar la barra de Claude">
            Cerrar
          </button>
        </div>
        <MenuLateral activa={filtroLista === "chat" ? "chats" : filtroLista === "agente" ? "agente" : enInicio ? "inicio" : null} alElegir={elegirVistaLateral} />
        <div className="cl-lat-acciones">
          <button type="button" className="cl-lat-accion cl-lat-accion-fuerte" onClick={chatNuevo}>
            <span>Chat nuevo</span>
            <kbd className="cl-lat-tecla">Ctrl N</kbd>
          </button>
          <div className="cl-buscar">
            <label className="sr-only" htmlFor="cl-buscar">
              Buscar en tus conversaciones
            </label>
            <input ref={buscador} id="cl-buscar" type="search" className="cl-input" placeholder="Buscar (Ctrl + K)" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
          </div>
        </div>
        <ProyectosLateral />
        <h2 className="cl-lat-titulo">{filtroLista === "chat" ? "Chats" : filtroLista === "agente" ? "Sesiones del agente" : "Conversaciones"}</h2>
        <div className="cl-pestanas" role="group" aria-label="Qué conversaciones ver">
          <button type="button" className="cl-pestana" aria-pressed={!verArchivados} onClick={() => setVerArchivados(false)}>
            Activos
          </button>
          <button type="button" className="cl-pestana" aria-pressed={verArchivados} onClick={() => setVerArchivados(true)}>
            Archivados
          </button>
        </div>
        {avisoLista ? <p className="cl-nota cl-aviso">{avisoLista}</p> : null}
        <div className="cl-grupos">
          {items.length === 0 && !avisoLista ? <p className="cl-nota">{busqueda ? "No encontré conversaciones con eso." : verArchivados ? "No hay conversaciones archivadas." : "Todavía no hay conversaciones."}</p> : null}
          {(verArchivados ? [{ nombre: "Archivados", chats: items }] : grupos).map((g) =>
            g.chats.length ? (
              <section key={g.nombre} aria-label={g.nombre}>
                <h2 className="cl-grupo">{g.nombre}</h2>
                <ul className="cl-lista">
                  {g.chats.map((it) => {
                    if (it.tipo === "agente") {
                      const x = sesionPorId.get(it.id);
                      return x ? itemSesion(x) : null;
                    }
                    const c = chatPorId.get(it.id);
                    return c ? itemChat(c) : null;
                  })}
                </ul>
              </section>
            ) : null
          )}
        </div>
        <UsoClaude presupuesto={p} />
      </aside>
      {panelAbierto ? <button type="button" className="cl-velo" aria-label="Cerrar la lista de conversaciones" onClick={() => setPanelAbierto(false)} /> : null}

      <section className={`cl-centro${enInicio ? " cl-es-inicio" : ""}`} aria-labelledby="cl-titulo">
        <PestanasClaude pestanas={pestanas} activa={claveActiva} alElegir={elegirPestana} alCerrar={cerrarPestana} />
        <header className="cl-cab">
          <button ref={botonPanel} type="button" className="cl-boton cl-solo-celu" aria-expanded={panelAbierto} aria-controls="cl-chats" onClick={() => setPanelAbierto(true)}>
            Conversaciones
          </button>
          <button type="button" className="cl-boton cl-solo-escritorio cl-icono" aria-pressed={lateralPlegado} aria-controls="cl-chats" aria-label={lateralPlegado ? "Mostrar la lista de conversaciones" : "Ocultar la lista de conversaciones"} onClick={() => setLateralPlegado((v) => !v)}>
            ☰
          </button>
          {editandoTitulo && chatId && !enAgente ? (
            <form
              className="cl-titulo-form"
              onSubmit={(e) => {
                e.preventDefault();
                void guardarNombre(chatId, nombreNuevo);
              }}
            >
              <label className="sr-only" htmlFor="cl-titulo-input">
                Nombre del chat
              </label>
              <input id="cl-titulo-input" className="cl-input" value={nombreNuevo} maxLength={80} autoFocus onChange={(e) => setNombreNuevo(e.target.value)} onBlur={() => void guardarNombre(chatId, nombreNuevo)} onKeyDown={(e) => e.key === "Escape" && setEditandoTitulo(false)} />
            </form>
          ) : (
            <h1 id="cl-titulo" className={`cl-titulo${enInicio ? " sr-only" : ""}`}>
              {chatId && !enAgente ? (
                <button
                  type="button"
                  className="cl-titulo-boton"
                  title="Cambiar el nombre"
                  onClick={() => {
                    setNombreNuevo(tituloActual);
                    setEditandoTitulo(true);
                  }}
                >
                  {tituloActual}
                </button>
              ) : (
                tituloActual
              )}
            </h1>
          )}
          <div className="cl-menu-wrap">
            <button ref={botonMas} type="button" className="cl-boton cl-icono" aria-haspopup="menu" aria-expanded={menuCab} aria-label="Más opciones" onClick={() => setMenuCab((v) => !v)}>
              ···
            </button>
            {menuCab ? (
              <div className="cl-menu cl-menu-der" role="menu" aria-label="Opciones de la conversación" ref={enfocarPrimeraOpcion} onKeyDown={teclasDeMenu}>
                {enAgente ? (
                  <>
                    {sesionInfo?.code_sesion_id ? (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuCab(false);
                          setVerCambios((v) => !v);
                        }}
                      >
                        {verCambios ? "Volver a la conversación" : "Archivos cambiados"}
                      </button>
                    ) : null}
                    {idSesion ? (
                      <button type="button" role="menuitem" onClick={() => void archivarSesion(idSesion)}>
                        Archivar
                      </button>
                    ) : null}
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuCab(false);
                        setAjustesAbiertos(true);
                      }}
                    >
                      Instrucciones y estilo
                    </button>
                    <button type="button" role="menuitem" disabled={mensajes.length === 0} onClick={exportar}>
                      Exportar a Markdown
                    </button>
                    {chatId ? (
                      <button type="button" role="menuitem" onClick={() => void archivar(chatId, true)}>
                        Archivar
                      </button>
                    ) : null}
                  </>
                )}
                {agente && (agenteListo || quien.sePuedePreparar) ? (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuCab(false);
                      setPrepararAbierto(true);
                    }}
                  >
                    {agenteListo ? "Actualizar agente" : "Preparar agente"}
                  </button>
                ) : null}
                <a role="menuitem" className="cl-menu-enlace" href="https://claude.ai/code" target="_blank" rel="noopener noreferrer" onClick={() => setMenuCab(false)}>
                  Abrir en claude.ai/code
                  <span aria-hidden="true"> ↗</span>
                  <span className="sr-only"> (se abre en una pestaña nueva)</span>
                </a>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuCab(false);
                    setAyuda(true);
                  }}
                >
                  Atajos del teclado
                </button>
              </div>
            ) : null}
          </div>
        </header>

        {prepararAbierto && agente ? (
          <section className="cl-ajustes" aria-labelledby="cl-preparar-t">
            <h2 id="cl-preparar-t" className="cl-ajustes-titulo">
              {agenteListo ? "Actualizar el agente" : "Preparar el agente"}
            </h2>
            <p className="cl-nota">
              {agenteListo
                ? "Sube las skills que cambiaron y crea una versión nueva del agente si hace falta."
                : "Se hace una sola vez: crea en Anthropic el entorno, guarda el token de GitHub en un lugar seguro, sube las skills del proyecto y arma el agente. Las claves no pasan por la pantalla."}
            </p>
            <div className="cl-ajustes-fila">
              <label htmlFor="cl-modelo-preparar" className="cl-nota">
                Modelo del agente
              </label>
              <select id="cl-modelo-preparar" className="cl-select" value={modeloAgente} onChange={(e) => setModeloAgente(e.target.value)}>
                {(estado?.modelos ?? []).map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nombre} · {usdCorto(m.precioEntradaMillon)} / {usdCorto(m.precioSalidaMillon)} por millón
                  </option>
                ))}
              </select>
            </div>
            <div className="cl-ajustes-fila">
              <button type="button" className="cl-boton cl-boton-fuerte" disabled={preparando} onClick={() => void prepararAgente()}>
                {preparando ? "Preparando…" : agenteListo ? "Actualizar agente" : "Preparar agente"}
              </button>
              <button type="button" className="cl-boton" onClick={() => setPrepararAbierto(false)}>
                Cerrar
              </button>
            </div>
            {resultadoPreparar?.length ? (
              <ul className="ag-lista-nota" role="status">
                {resultadoPreparar.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ul>
            ) : null}
            {agente.ultimoError ? <p className="cl-nota cl-error">Último error al preparar: {agente.ultimoError}</p> : null}
          </section>
        ) : null}

        {!agenteConsultado && vista === "chat" && !chatId && mensajes.length === 0 ? (
          // Un instante al abrir: se consulta si el agente está listo, para no mostrar la charla y saltar al agente.
          <div className="cl-charla-wrap">
            <p className="cl-nota cl-cargando" role="status">
              Preparando Claude…
            </p>
          </div>
        ) : enAgente && agente ? (
          <>
            {error ? (
              <p className="cl-banda cl-banda-error" role="alert">
                {error}
              </p>
            ) : null}
            <AgenteClaude
              embebido={{
                estado: agente,
                sesion: sesionAbierta,
                preferencia: prefMostrada,
                verCambios,
                saludo,
                inicioArriba: <InicioArriba fecha={fechaHoy} saludo={saludo} estado={estadoDisp} />,
                despuesCaja: (usar) => (
                  <InicioAbajo alAtajo={(_c, t) => (t === null ? chatNuevo() : usar(t))} seguir={seguir} cargando={cargandoSeguir} aviso={avisoSeguir} ahora={ahora} alAbrir={(it) => abrirDeSeguir(it, usar)} />
                ),
                alEstado: setEstadoVivoAgente,
                selectorModelo: selectorModelo("cl-modelo-agente"),
                herramientas: !idSesion ? (
                  <button
                    type="button"
                    className="cl-herr"
                    onClick={() => {
                      pendienteAdjuntar.current = true;
                      setVista("chat");
                    }}
                  >
                    Adjuntar<span className="sr-only"> (pasa a charla: el agente no recibe archivos)</span>
                  </button>
                ) : null,
                alSesion: alSesionAgente,
                alCambiarLista: () => void cargarSesiones(verArchivados),
              }}
            />
          </>
        ) : (
          <>
        {esGeminiSel ? null : !hayClave || (estado && !estado.hayClave) ? (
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

        {ajustesAbiertos ? (
          <section className="cl-ajustes" aria-label="Instrucciones del chat">
            <label htmlFor="cl-instr" className="cl-ajustes-titulo">
              Instrucciones para este chat
            </label>
            <textarea id="cl-instr" className="cl-instr" rows={4} maxLength={MAX_INSTRUCCIONES} value={instrucciones} placeholder="Por ejemplo: respondé en tono formal y citá siempre la fuente." onChange={(e) => setInstrucciones(e.target.value)} />
            <p className="cl-nota">
              {instrucciones.length} de {MAX_INSTRUCCIONES} caracteres. Claude las tiene presentes en todo el chat.
            </p>
            <div className="cl-ajustes-fila">
              <label htmlFor="cl-estilo" className="cl-nota">
                Estilo de respuesta
              </label>
              <select id="cl-estilo" className="cl-select" value={estilo} onChange={(e) => setEstilo(e.target.value as EstiloRespuesta)}>
                {ESTILOS.map((x) => (
                  <option key={x} value={x}>
                    {NOMBRE_ESTILO[x]}
                  </option>
                ))}
              </select>
            </div>
            <div className="cl-ajustes-fila">
              <button type="button" className="cl-boton cl-boton-fuerte" onClick={() => void guardarAjustes()}>
                {chatId ? "Guardar" : "Listo"}
              </button>
              <button type="button" className="cl-boton" onClick={() => setAjustesAbiertos(false)}>
                Cerrar
              </button>
            </div>
          </section>
        ) : null}

        <div className="cl-charla-wrap">
          <div ref={charla} className="cl-charla" onScroll={alScroll} aria-live="polite" aria-busy={generando}>
            {mensajes.length === 0 ? (
              <div className="cl-vacio cl-vacio-inicio">
                <InicioArriba fecha={fechaHoy} saludo={saludo} estado={estadoDisp} />
              </div>
            ) : null}
            {mensajes.map((m) =>
              m.rol === "usuario" ? (
                <div key={m.id} className="cl-msj cl-msj-usuario">
                  <p className="sr-only">Vos:</p>
                  {editandoId === m.id ? (
                    <form
                      className="cl-edicion"
                      onSubmit={(e) => {
                        e.preventDefault();
                        reenviarEdicion(m);
                      }}
                    >
                      <label className="sr-only" htmlFor="cl-edicion">
                        Editar tu mensaje
                      </label>
                      <textarea id="cl-edicion" className="cl-input cl-edicion-texto" rows={3} value={textoEdicion} autoFocus onChange={(e) => setTextoEdicion(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setEditandoId(null)} />
                      <div className="cl-ajustes-fila">
                        <button type="submit" className="cl-boton cl-boton-fuerte" disabled={!textoEdicion.trim()}>
                          Guardar y reenviar
                        </button>
                        <button type="button" className="cl-boton" onClick={() => setEditandoId(null)}>
                          Cancelar
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="cl-usuario-col">
                      {m.adjuntos?.length ? (
                        <ul className="cl-chips cl-chips-msj" aria-label="Adjuntos">
                          {m.adjuntos.map((x, i) => (
                            <li key={i} className="cl-chip">
                              {x.nombre} · {formatoTamano(x.bytes)}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                      {m.texto ? <div className="cl-burbuja">{m.texto}</div> : null}
                      <div className="cl-acciones">
                        <button type="button" className="cl-mini" onClick={() => copiar(m)}>
                          {copiado === m.id ? "Copiado" : "Copiar"}
                        </button>
                        {m.id === ultimoUsuarioId && !generando && !m.id.startsWith("local-") ? (
                          <button
                            type="button"
                            className="cl-mini"
                            onClick={() => {
                              setEditandoId(m.id);
                              setTextoEdicion(m.texto);
                            }}
                          >
                            Editar
                          </button>
                        ) : null}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <article key={m.id} className="cl-msj cl-msj-claude">
                  <span className="cl-avatar" aria-hidden="true">
                    ✻
                  </span>
                  <div className="cl-claude-col">
                    <p className="sr-only">Claude:</p>
                    {m.pensamiento ? (
                      <details className="cl-pensar" open={m.estado === "escribiendo" && !m.texto}>
                        <summary className={m.estado === "escribiendo" && !m.texto ? "cl-pensando" : undefined}>{m.estado === "escribiendo" && !m.texto ? "Pensando…" : "Lo que pensó"}</summary>
                        <div className="cl-pensar-texto">{m.pensamiento}</div>
                      </details>
                    ) : m.estado === "escribiendo" && !m.texto ? (
                      <p className="cl-nota cl-pensando" role="status">
                        {m.buscando ? "Buscando en la web…" : "Escribiendo…"}
                      </p>
                    ) : null}
                    {m.herramientas?.length ? (
                      <ul className={`cl-consulto ${m.consultando ? "cl-consultando" : ""}`} aria-label="Consultas que hizo en el panel">
                        <li className="cl-consulto-rotulo">Consultó:</li>
                        {m.herramientas.map((h) => (
                          <li key={h} className="cl-consulto-chip">
                            {h}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    {m.buscando && m.texto ? (
                      <p className="cl-nota cl-pensando" role="status">
                        Buscando en la web…
                      </p>
                    ) : null}
                    {m.texto ? <Markdown texto={m.texto} /> : null}
                    {m.citas?.length ? (
                      <div className="cl-fuentes">
                        <p className="cl-nota">Fuentes</p>
                        <ul>
                          {m.citas.map((c) => (
                            <li key={c.url}>
                              <a href={c.url} target="_blank" rel="noopener noreferrer">
                                {c.titulo || c.url}
                              </a>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                    {m.aviso ? <p className={`cl-nota ${m.estado === "error" ? "cl-error" : "cl-aviso"}`}>{m.aviso}</p> : null}
                    {m.estado !== "escribiendo" ? (
                      <div className="cl-msj-pie">
                        <span className="cl-acciones">
                          {m.texto ? (
                            <button type="button" className="cl-mini" onClick={() => copiar(m)}>
                              {copiado === m.id ? "Copiado" : "Copiar"}
                            </button>
                          ) : null}
                          {m.texto && voz.lectura ? (
                            <button type="button" className="cl-mini" aria-pressed={leyendo === m.id} onClick={() => leerEnVoz(m)}>
                              {leyendo === m.id ? "Parar lectura" : "Leer en voz alta"}
                            </button>
                          ) : null}
                          {m.id === ultimoClaudeId && !generando && chatId ? (
                            <button type="button" className="cl-mini" onClick={() => void ejecutar({ accion: "regenerar", texto: "" })}>
                              Volver a generar
                            </button>
                          ) : null}
                        </span>
                        {m.estado === "cortado" ? <span className="cl-nota">Detenida</span> : null}
                        <span className="cl-nota cl-costo">
                          {nombreModelo(estado, m.modelo) ?? ""}
                          {m.tokensEntrada || m.tokensSalida ? ` · ${(m.tokensEntrada ?? 0).toLocaleString("es-AR")} entrada, ${(m.tokensSalida ?? 0).toLocaleString("es-AR")} salida` : ""}
                          {m.busquedas ? ` · ${m.busquedas} ${m.busquedas === 1 ? "búsqueda" : "búsquedas"}` : ""}
                          {typeof m.costoUsd === "number" && m.costoUsd > 0 ? ` · ${usdCorto(m.costoUsd)}` : ""}
                        </span>
                      </div>
                    ) : null}
                  </div>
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
          {!alFinal && mensajes.length > 0 ? (
            <button type="button" className="cl-ir-final" aria-label="Ir al final de la charla" onClick={() => fin.current?.scrollIntoView({ block: "end", behavior: "smooth" })}>
              ↓
            </button>
          ) : null}
        </div>

        <form
          className="cl-caja"
          onSubmit={(e) => {
            e.preventDefault();
            enviar();
          }}
        >
          {arrastrando ? (
            <div className="cl-soltar" role="status">
              Soltá para adjuntar
            </div>
          ) : null}
          {adjuntos.length ? (
            <ul className="cl-chips" aria-label="Archivos para enviar">
              {adjuntos.map((x, i) => (
                <li key={`${x.nombre}-${i}`} className="cl-chip">
                  {x.nombre} · {formatoTamano(x.bytes)}
                  <button type="button" className="cl-chip-quitar" aria-label={`Quitar ${x.nombre}`} onClick={() => setAdjuntos((l) => l.filter((_, k) => k !== i))}>
                    ×
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {avisoAdjuntos ? (
            <p className="cl-nota cl-aviso" role="alert">
              {avisoAdjuntos}
            </p>
          ) : null}
          {plantillasAbiertas ? (
            <div className="cl-menu cl-menu-arriba" role="menu" aria-label="Plantillas">
              {[...plantillas, ...SUGERENCIAS].map((pl, i) => (
                <button key={`${pl.nombre}-${i}`} type="button" role="menuitem" onClick={() => usarPlantilla(pl)}>
                  {pl.nombre}
                </button>
              ))}
              <button type="button" role="menuitem" disabled={!texto.trim()} onClick={guardarPlantilla}>
                Guardar lo escrito como plantilla
              </button>
            </div>
          ) : null}
          <label htmlFor="cl-texto" className="sr-only">
            Mensaje para Claude
          </label>
          <textarea
            id="cl-texto"
            ref={entrada}
            className="cl-texto"
            rows={1}
            value={texto}
            placeholder={bloqueado ? "Claude no está disponible ahora" : "Escribile a Claude (con «/» abrís las plantillas)"}
            disabled={bloqueado}
            onPaste={alPegar}
            onChange={(e) => {
              setTexto(e.target.value);
              setPlantillasAbiertas(e.target.value === "/");
              e.target.style.height = "auto";
              e.target.style.height = `${Math.min(e.target.scrollHeight, 320)}px`;
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                enviar();
              }
            }}
          />
          <div className="cl-herramientas">
            <span className="cl-izq">
              <input ref={archivoInput} type="file" className="sr-only" tabIndex={-1} multiple accept={tiposAceptados} onChange={(e) => {
                void agregarArchivos(Array.from(e.target.files ?? []));
                e.target.value = "";
              }} />
              <button type="button" className="cl-herr" disabled={bloqueado || !aceptaArchivos || generando} aria-label="Adjuntar imágenes o PDF" title={aceptaArchivos ? TEXTO_LIMITE_ADJUNTOS : "Este modelo no recibe archivos"} onClick={() => archivoInput.current?.click()}>
                Adjuntar
              </button>
              {modeloActual?.pensamiento ? (
                <button type="button" className="cl-herr" aria-pressed={pensarMas} title="Más razonamiento antes de responder: tarda más y gasta más tokens" onClick={() => setPensarMas((v) => !v)}>
                  Pensar más
                </button>
              ) : null}
              <button type="button" className="cl-herr" aria-pressed={busquedaWeb && !esGeminiSel} disabled={esGeminiSel} aria-describedby="cl-costo-web" title={esGeminiSel ? "La búsqueda web es de Claude" : AVISO_COSTO_BUSQUEDA} onClick={() => setBusquedaWeb((v) => !v)}>
                Búsqueda web
              </button>
              <button type="button" className="cl-herr" aria-pressed={conexiones} title="Que el chat pueda consultar el panel, el Cerebro y el mapa del código (solo lectura, sin datos personales)" onClick={() => setConexiones((v) => !v)}>
                Conexiones
              </button>
              {voz.dictado ? (
                <button type="button" className="cl-herr" aria-pressed={dictando} disabled={bloqueado} onClick={dictar}>
                  {dictando ? "Parar dictado" : "Dictar"}
                </button>
              ) : null}
            </span>
            <span className="cl-der">
              {selectorModelo("cl-modelo")}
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
              {generando ? (
                <button type="button" className="cl-enviar cl-enviar-parar" aria-label="Detener la respuesta" onClick={() => corte.current?.abort()}>
                  ■
                </button>
              ) : (
                <button type="submit" className="cl-enviar" aria-label="Enviar" disabled={bloqueado || (!texto.trim() && adjuntos.length === 0)}>
                  ↑
                </button>
              )}
            </span>
          </div>
          {busquedaWeb && !esGeminiSel ? (
            <p id="cl-costo-web" className="cl-nota cl-aviso">
              Búsqueda web activada. {AVISO_COSTO_BUSQUEDA}
            </p>
          ) : (
            <span id="cl-costo-web" className="sr-only">
              {AVISO_COSTO_BUSQUEDA}
            </span>
          )}
          {esGeminiSel ? (
            <p className="cl-nota cl-precio">Gemini cuenta en el tope de Gemini del panel (USD 30 al mes), no en el de Claude.</p>
          ) : modeloActual ? (
            <p className="cl-nota cl-precio">
              {modeloActual.nombre}: USD {String(modeloActual.precioEntradaMillon).replace(".", ",")} por millón de tokens de entrada y USD {String(modeloActual.precioSalidaMillon).replace(".", ",")} de salida{modeloActual.precioEstimado ? " (estimado)" : ""}.
            </p>
          ) : null}
          {lineaCharla ? <p className="cl-nota cl-precio cl-linea-agente">{lineaCharla}</p> : null}
        </form>
        {enInicio ? <InicioAbajo alAtajo={(_c, t) => alAtajoChat(t)} seguir={seguir} cargando={cargandoSeguir} aviso={avisoSeguir} ahora={ahora} alAbrir={(it) => abrirDeSeguir(it, alAtajoChat)} /> : null}
          </>
        )}
      </section>

      {arrastrando ? <div className="cl-capa-soltar" aria-hidden="true">Soltá para adjuntar</div> : null}

      {ayuda ? (
        <div className="cl-modal-fondo" onClick={() => setAyuda(false)}>
          <div className="cl-modal" role="dialog" aria-modal="true" aria-labelledby="cl-ayuda-t" onClick={(e) => e.stopPropagation()}>
            <h2 id="cl-ayuda-t" className="cl-modal-titulo">
              Atajos del teclado
            </h2>
            <dl className="cl-atajos">
              {ATAJOS.map(([tecla, que]) => (
                <div key={tecla}>
                  <dt>
                    <kbd>{tecla}</kbd>
                  </dt>
                  <dd>{que}</dd>
                </div>
              ))}
            </dl>
            <button type="button" className="cl-boton cl-boton-fuerte" autoFocus onClick={() => setAyuda(false)}>
              Cerrar
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
