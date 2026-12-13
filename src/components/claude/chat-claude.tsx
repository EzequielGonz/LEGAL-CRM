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
import { tomarBorrador } from "@/lib/cerebro/traspaso";
import { clasesBoton } from "@/components/premium/boton";
import { useCallback, useEffect, useMemo, useRef, useState, type ClipboardEvent, type DragEvent, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { ESFUERZOS, NOMBRE_ESFUERZO, type Esfuerzo } from "@/lib/claude/modelos";
import { usdCorto } from "@/lib/claude/precios";
import { MAX_ADJUNTOS, MAX_BYTES_ADJUNTOS, TEXTO_LIMITE_ADJUNTOS, TIPO_PDF, TIPO_TEXTO, TIPOS_IMAGEN, base64DeTexto, bytesDeBase64, formatoTamano, type AdjuntoMeta } from "@/lib/claude/adjuntos";
import { impedimentoOpenAI, LIMITE_OPENAI } from "@/lib/claude/openai";
import { MODO_POR_DEFECTO, leerModo, type AccionPropuesta, type Colaboracion, type ModoColaboracion, type PasoColaboracion } from "@/lib/claude/colaboracion";
import { EXTENSIONES_DOCUMENTO, claseDeDocumento, tablasDeMarkdown } from "@/lib/claude/documentos";
import { EquipoDelMensaje, SelectorModo } from "./colaboracion-claude";
import { descargarExcel, descargarWord, documentoATexto } from "./documentos-navegador";
import { ESTILOS, MAX_INSTRUCCIONES, NOMBRE_ESTILO, type EstiloRespuesta } from "@/lib/claude/estilos";
import { AVISO_COSTO_BUSQUEDA, type Cita } from "@/lib/claude/busqueda";
import { chatAMarkdown, nombreArchivoChat } from "@/lib/claude/exportar";
import { agruparChats, leerPlantillas, saludoPorHora, textoParaLeer, type Plantilla } from "@/lib/claude/grupos";
import { ID_GEMINI, PREGUNTAS_CON_CONEXIONES } from "@/lib/claude/conexiones";
import { leerEstadoClaude, type EstadoClaude } from "@/components/ia/preferencia-claude";
import { Markdown } from "./markdown";
import { UsoModelos } from "./uso-modelos";
import { Icono } from "./iconos";
import { InicioAbajo, InicioArriba, type Atajo, type EstadoDisponible } from "./inicio-claude";
import { ATAJOS_INICIO, PERFILES_CLAUDE, TEXTO_ESTADO_PESTANA, estadoPestana, fechaLarga, filtrarPorPerfil, leerPestanas, sumarPestana, type EntradaInicio, type EstadoPestana, type PerfilClaude, type PestanaGuardada } from "@/lib/claude/inicio";
import type { InicioClaude } from "@/lib/claude/inicio-servidor";
import { MARCAS } from "@/lib/marca";
import { AgenteClaude, type EstadoAgente, type Sesion as SesionAgente } from "./agente/agente-claude";
import { destinoDeEntrada } from "@/lib/claude/inicio";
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
  /** Claude y Gemini: quién hizo qué, la propuesta y las anotaciones propuestas (12/12). */
  colaboracion?: Colaboracion | null;
  pasosVivos?: PasoColaboracion[];
  propuestaViva?: string | null;
  accionesVivas?: AccionPropuesta[];
  motivoRuta?: string | null;
  adjuntos?: AdjuntoMeta[];
}

const PREF = "claude-chat:pref";
const PREF_AGENTE = "claude-agente-preferencia";
const PREF_MODELO_AGENTE = "claude-agente-modelo";
const PLANTILLAS = "claude-chat:plantillas";
const PESTANAS = "claude:pestanas";
const PERFIL = "claude:perfil";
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
  ["Ctrl + N", "Nuevo chat (si el navegador lo deja; si no, Ctrl + Mayús + O)"],
  ["Ctrl + Mayús + O", "Nuevo chat"],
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

const claveDe = (p: { tipo: string; id: string }) => `${p.tipo}:${p.id}`;

const INICIO_VACIO: InicioClaude = { entradas: [], avisoOpenAI: "OpenAI sin configurar.", bitacoraDisponible: false, aviso: null, usos: [] };

export function ChatClaude({ hayClave, inicio = INICIO_VACIO }: { hayClave: boolean; inicio?: InicioClaude }) {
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
  const [modo, setModo] = useState<ModoColaboracion>(MODO_POR_DEFECTO);
  const [accionOcupada, setAccionOcupada] = useState<string | null>(null);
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
  const [perfil, setPerfil] = useState<PerfilClaude>(null);
  const tocado = useRef(false);
  useEffect(() => {
    const borrador = tomarBorrador("Claude");
    if (!borrador) return;
    tocado.current = true;
    setVista("chat");
    setPerfil(borrador.perfil);
    setTexto(borrador.texto);
    entrada.current?.focus();
  }, []);
  const pendienteAdjuntar = useRef(false);
  // Inicio y pestañas (12/12).
  const [pestanas, setPestanas] = useState<PestanaGuardada[]>([]);
  const [estadosPestana, setEstadosPestana] = useState<Record<string, EstadoPestana>>({});
  const [actividadAgente, setActividadAgente] = useState({ trabajando: false, pendientes: 0 });
  const [conexionesAbiertas, setConexionesAbiertas] = useState(false);
  const [fecha, setFecha] = useState("");
  const [esCelu, setEsCelu] = useState(false);
  const [pedidoAgente, setPedidoAgente] = useState<{ texto: string; enviar: boolean; n: number } | null>(null);
  const lado = useRef<HTMLElement | null>(null);

  // Modelos, preferencias guardadas y plantillas.
  useEffect(() => {
    setVoz(esSoporteVoz());
    setHora(new Date().getHours());
    setFecha(fechaLarga(new Date()));
    try {
      const pf = localStorage.getItem(PERFIL);
      // El perfil del borrador (incluido General) tiene prioridad sobre la última visita.
      if (!tocado.current && PERFILES_CLAUDE.some((x) => x.slug === pf)) setPerfil(pf as PerfilClaude);
      setPestanas(leerPestanas(JSON.parse(localStorage.getItem(PESTANAS) ?? "[]")));
    } catch {
      /* nada guardado */
    }
    void leerEstadoClaude().then((e) => {
      setEstado(e);
      let guardado: { modelo?: string; esfuerzo?: string; pensarMas?: boolean; plegado?: boolean; conexiones?: boolean; modo?: string } = {};
      try {
        guardado = JSON.parse(localStorage.getItem(PREF) ?? "{}") ?? {};
        setPlantillas(leerPlantillas(JSON.parse(localStorage.getItem(PLANTILLAS) ?? "[]")));
      } catch {
        /* nada guardado */
      }
      const todos = [...e.modelos, ...(e.gemini ? [e.gemini] : [])];
      const m = todos.find((x) => x.id === guardado.modelo)?.id ?? e.predeterminado ?? todos[0]?.id ?? "";
      setConexiones(guardado.conexiones !== false);
      setModo(leerModo(guardado.modo));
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
      localStorage.setItem(PREF, JSON.stringify({ modelo, esfuerzo, pensarMas, plegado: lateralPlegado, conexiones, modo }));
    } catch {
      /* modo privado */
    }
  }, [modelo, esfuerzo, pensarMas, lateralPlegado, conexiones, modo]);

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
      const mod = e.ctrlKey || e.metaKey;
      // En esta pantalla Ctrl+K busca chats (como claude.ai): se atiende antes que la paleta global del panel.
      if (mod && e.key.toLowerCase() === "k") {
        e.preventDefault();
        e.stopImmediatePropagation();
        abrirBuscador();
      } else if (mod && !e.altKey && ((e.key.toLowerCase() === "n" && !e.shiftKey) || (e.key.toLowerCase() === "o" && e.shiftKey))) {
        e.preventDefault();
        e.stopImmediatePropagation();
        chatNuevo();
      } else if (e.key === "?" && !enCampo) {
        e.preventDefault();
        setAyuda((v) => !v);
      } else if (e.key === "Escape") {
        if (ayuda) setAyuda(false);
        else if (conexionesAbiertas) setConexionesAbiertas(false);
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
    window.addEventListener("keydown", al, { capture: true });
    return () => window.removeEventListener("keydown", al, { capture: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ayuda, menuChat, menuSesion, menuCab, plantillasAbiertas, panelAbierto, conexionesAbiertas, generando, agente, esCelu]);

  // Celular: la barra izquierda es un cajón.
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 899px)");
    const al = () => setEsCelu(mq.matches);
    al();
    mq.addEventListener("change", al);
    return () => mq.removeEventListener("change", al);
  }, []);
  useEffect(() => {
    if (!esCelu) setPanelAbierto(false);
  }, [esCelu]);
  // Al abrir el cajón, el foco entra; al cerrarlo, vuelve al botón que lo abrió.
  const cajonAbierto = panelAbierto && esCelu;
  const habiaCajon = useRef(false);
  useEffect(() => {
    if (cajonAbierto) {
      habiaCajon.current = true;
      if (!lado.current?.contains(document.activeElement)) lado.current?.querySelector<HTMLElement>("button, a, input")?.focus();
    } else if (habiaCajon.current) {
      habiaCajon.current = false;
      if (!document.activeElement || document.activeElement === document.body || lado.current?.contains(document.activeElement)) botonPanel.current?.focus();
    }
  }, [cajonAbierto]);
  function atraparFoco(e: ReactKeyboardEvent<HTMLElement>) {
    if (!cajonAbierto || e.key !== "Tab") return;
    const f = Array.from(e.currentTarget.querySelectorAll<HTMLElement>("a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex='0']")).filter((x) => x.offsetParent !== null);
    if (!f.length) return;
    const primero = f[0];
    const ultimo = f[f.length - 1];
    if (e.shiftKey && document.activeElement === primero) {
      e.preventDefault();
      ultimo.focus();
    } else if (!e.shiftKey && document.activeElement === ultimo) {
      e.preventDefault();
      primero.focus();
    }
  }

  function abrirBuscador() {
    setLateralPlegado(false);
    if (esCelu) setPanelAbierto(true);
    window.setTimeout(() => buscador.current?.focus(), 30);
  }

  // Perfil y pestañas quedan guardados en el navegador.
  useEffect(() => {
    try {
      if (perfil) localStorage.setItem(PERFIL, perfil);
      else localStorage.removeItem(PERFIL);
    } catch {
      /* modo privado */
    }
  }, [perfil]);
  useEffect(() => {
    try {
      localStorage.setItem(PESTANAS, JSON.stringify(pestanas));
    } catch {
      /* modo privado */
    }
  }, [pestanas]);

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
  const tiposAceptados = [...(aceptaImagenes ? TIPOS_IMAGEN : []), ...(aceptaPdf ? [TIPO_PDF] : []), ...EXTENSIONES_DOCUMENTO].join(",");
  const bytesAdjuntos = adjuntos.reduce((n, a) => n + a.bytes, 0);
  const quien = useMemo(() => decidirQuienTrabaja(agente), [agente]);
  const agenteListo = quien.trabaja === "agente";
  const idSesion = sesionInfo?.id ?? sesionAbierta?.id ?? null;
  const enAgente = vista === "agente" && !!agente && (agenteListo || !!idSesion);
  const items = useMemo(() => unirConversaciones(chats, sesiones, busqueda), [chats, sesiones, busqueda]);
  const grupos = useMemo(() => agruparChats(items), [items]);
  const chatPorId = useMemo(() => new Map(chats.map((c) => [c.id, c])), [chats]);
  const sesionPorId = useMemo(() => new Map(sesiones.map((x) => [x.id, x])), [sesiones]);

  // Pestañas de arriba: cada chat o sesión que abrís queda a mano, con su estado.
  const claveActiva = enAgente ? (idSesion ? `agente:${idSesion}` : null) : chatId ? `chat:${chatId}` : null;
  const estadoActivo = estadoPestana(enAgente ? actividadAgente : { trabajando: generando, pendientes: 0 });
  useEffect(() => {
    if (!claveActiva) return;
    setEstadosPestana((m) => (m[claveActiva] === estadoActivo ? m : { ...m, [claveActiva]: estadoActivo }));
  }, [claveActiva, estadoActivo]);
  const tituloSesion = sesionInfo?.titulo || sesionAbierta?.titulo || "";
  useEffect(() => {
    if (enAgente && idSesion) setPestanas((l) => sumarPestana(l, { tipo: "agente", id: idSesion, titulo: tituloSesion }));
    else if (!enAgente && chatId) setPestanas((l) => sumarPestana(l, { tipo: "chat", id: chatId, titulo: tituloChat }));
  }, [enAgente, idSesion, tituloSesion, chatId, tituloChat]);

  function abrirPestana(x: PestanaGuardada) {
    if (claveDe(x) === claveActiva) return;
    if (x.tipo === "chat") void abrirChat(chatPorId.get(x.id) ?? { id: x.id, titulo: x.titulo, modelo: null, esfuerzo: null, archivado_at: null, updated_at: "" });
    else abrirSesionAgente(sesionPorId.get(x.id) ?? sesionMinima(x.id, x.titulo));
  }
  function cerrarPestana(x: PestanaGuardada) {
    setPestanas((l) => l.filter((y) => claveDe(y) !== claveDe(x)));
    if (claveDe(x) === claveActiva) chatNuevo();
  }
  function sesionMinima(id: string, titulo: string): SesionAgente {
    return { id, titulo, code_sesion_id: null, rama: null, estado_code: null, preferencia, presupuesto_centavos: 0, costo_centavos: 0, updated_at: "" };
  }

  // Inicio: atajos y «Seguí donde lo dejaste».
  const entradasVisibles = useMemo(() => filtrarPorPerfil(inicio.entradas, perfil), [inicio.entradas, perfil]);
  const perfilNombre = perfil ? (PERFILES_CLAUDE.find((x) => x.slug === perfil)?.nombre ?? null) : null;

  function rellenarCaja(t: string) {
    if (enAgente) setPedidoAgente((prev) => ({ texto: t, enviar: false, n: (prev?.n ?? 0) + 1 }));
    else {
      setTexto(t);
      window.setTimeout(() => entrada.current?.focus(), 0);
    }
  }
  /** «Qué pasó hoy» y «Qué falta»: consulta de solo lectura en el chat, con las conexiones al panel. */
  function consultarPanel(t: string) {
    tocado.current = true;
    setVista("chat");
    setSesionAbierta(null);
    setSesionInfo(null);
    if (bloqueado) {
      setTexto(t);
      window.setTimeout(() => entrada.current?.focus(), 0);
      return;
    }
    setChatId(null);
    setMensajes([]);
    void ejecutar({ accion: "enviar", texto: t, conexiones: true, nuevo: true });
  }
  function abrirEntrada(e: EntradaInicio) {
    const d = destinoDeEntrada(e);
    if (d.tipo === "chat") void abrirChat(chatPorId.get(d.id) ?? { id: d.id, titulo: e.queHizo.slice(0, 60), modelo: null, esfuerzo: null, archivado_at: null, updated_at: "" });
    else if (d.tipo === "sesion") abrirSesionAgente(sesionPorId.get(d.id) ?? sesionMinima(d.id, e.queHizo.slice(0, 60)));
    else if (d.tipo === "ruta") window.location.assign(d.href);
    else rellenarCaja(d.texto);
  }
  function alAtajo(a: Atajo) {
    if (a === "nuevo") return chatNuevo();
    if (a === "retomar") {
      const e = entradasVisibles[0];
      return e ? abrirEntrada(e) : rellenarCaja(ATAJOS_INICIO.retomar);
    }
    consultarPanel(ATAJOS_INICIO[a]);
  }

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
    if (!r || !r.ok) {
      setPestanas((l) => l.filter((y) => !(y.tipo === "chat" && y.id === c.id)));
      return setError(d?.error ?? "No pude abrir el chat.");
    }
    if (d.chat) {
      reiniciarAjustes(d.chat);
      if (typeof d.chat.titulo === "string" && d.chat.titulo) setTituloChat(d.chat.titulo);
    }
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
        colaboracion: m.colaboracion ?? null,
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
      // Word, Excel, CSV y texto: se convierten a texto acá y viajan como texto plano.
      if (claseDeDocumento(f.name)) {
        if (adjuntos.length + nuevos.length >= MAX_ADJUNTOS) {
          setAvisoAdjuntos(`Máximo ${MAX_ADJUNTOS} archivos por mensaje.`);
          break;
        }
        try {
          const texto = await documentoATexto(f);
          const datos = base64DeTexto(texto ?? "");
          const bytes = bytesDeBase64(datos);
          if (total + bytes > MAX_BYTES_ADJUNTOS) {
            setAvisoAdjuntos(`«${f.name}» no entra: el total pasaría los ${formatoTamano(MAX_BYTES_ADJUNTOS)}. ${TEXTO_LIMITE_ADJUNTOS}`);
            continue;
          }
          total += bytes;
          nuevos.push({ nombre: f.name, tipo: TIPO_TEXTO, datos, bytes });
        } catch (e) {
          setAvisoAdjuntos((e as Error).message);
        }
        continue;
      }
      const esImg = (TIPOS_IMAGEN as readonly string[]).includes(f.type);
      const esPdf = f.type === TIPO_PDF;
      if (!(esImg && aceptaImagenes) && !(esPdf && aceptaPdf)) {
        setAvisoAdjuntos(`«${f.name}» no se puede adjuntar: ${esImg ? "este modelo no lee imágenes" : esPdf ? "este modelo no lee PDF" : "solo imágenes, PDF, Word (.docx), Excel (.xlsx), CSV y texto"}.`);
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
  async function ejecutar(a: { accion: "enviar" | "regenerar" | "editar"; texto: string; adjuntos?: AdjuntoLocal[]; mensajeId?: string; conexiones?: boolean; nuevo?: boolean; incluirOpenAI?: boolean }) {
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
    const idChat = a.nuevo ? null : chatId;
    let chatDelPedido = idChat;
    try {
      const r = await fetch("/api/claude/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          chatId: idChat,
          accion: a.accion,
          mensajeId: a.mensajeId,
          texto: a.texto,
          ...(a.adjuntos ? { adjuntos: a.adjuntos.map(({ nombre, tipo, datos }) => ({ nombre, tipo, datos })) } : {}),
          modelo,
          esfuerzo: esfuerzo || null,
          pensarMas,
          busquedaWeb: busquedaWeb && !esGeminiSel,
          conexiones: a.conexiones ?? conexiones,
          modo,
          ...(a.incluirOpenAI === true ? { incluirOpenAI: true } : {}),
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
          } else if (ev.tipo === "ruta") cambiar((m) => ({ ...m, motivoRuta: ev.motivo || null, modelo: ev.responde === "gemini" ? ID_GEMINI : m.modelo }));
          else if (ev.tipo === "colabora") cambiar((m) => ({ ...m, pasosVivos: [...(m.pasosVivos ?? []), { quien: ev.quien, que: ev.que }] }));
          else if (ev.tipo === "propuesta") cambiar((m) => ({ ...m, propuestaViva: ev.texto }));
          else if (ev.tipo === "accion") cambiar((m) => ({ ...m, accionesVivas: [...(m.accionesVivas ?? []), ev.accion] }));
          else if (ev.tipo === "reinicio") cambiar((m) => ({ ...m, texto: m.texto.slice(0, ev.largoTexto ?? 0), pensamiento: (m.pensamiento ?? "").slice(0, ev.largoPensamiento ?? 0), aviso: ev.aviso ?? m.aviso }));
          else if (ev.tipo === "pensando") cambiar((m) => ({ ...m, pensamiento: (m.pensamiento ?? "") + ev.texto }));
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
              colaboracion: ev.colaboracion ?? null,
              modelo: ev.modelo ?? m.modelo,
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

  function enviar(incluirOpenAI = false) {
    const limpio = texto.trim();
    if ((!limpio && adjuntos.length === 0) || generando || bloqueado) return;
    const lista = adjuntos;
    setTexto("");
    setAdjuntos([]);
    setAvisoAdjuntos(null);
    if (entrada.current) entrada.current.style.height = "auto";
    void ejecutar({ accion: "enviar", texto: limpio, adjuntos: lista, incluirOpenAI });
  }

  function reenviarEdicion(m: Mensaje) {
    const limpio = textoEdicion.trim();
    if (!limpio) return;
    setEditandoId(null);
    void ejecutar({ accion: "editar", texto: limpio, mensajeId: m.idServidor ?? m.id });
  }

  function bajarWord(m: Mensaje) {
    const html = document.querySelector(`[data-md="${CSS.escape(m.id)}"]`)?.innerHTML ?? "";
    descargarWord(tituloChat || "respuesta", html || m.texto.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\n/g, "<br>"));
  }

  /** Confirma o descarta una anotación que propuso Claude (nada se anota sin este botón). */
  async function decidirAccion(m: Mensaje, a: AccionPropuesta, decision: "confirmar" | "descartar") {
    if (!chatId || !m.idServidor) return;
    setAccionOcupada(a.id);
    try {
      const r = await fetch("/api/claude/accion", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ chatId, mensajeId: m.idServidor, accionId: a.id, decision }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d?.error ?? "No se pudo guardar.");
      const estadoNuevo: AccionPropuesta["estado"] = decision === "confirmar" ? "hecha" : "descartada";
      setMensajes((ms) =>
        ms.map((x) => {
          if (x.id !== m.id) return x;
          const c = x.colaboracion ?? { modo, pasos: x.pasosVivos ?? [], propuesta: x.propuestaViva ?? null, geminiUsd: 0, acciones: x.accionesVivas ?? [] };
          return { ...x, colaboracion: { ...c, acciones: c.acciones.map((y) => (y.id === a.id ? { ...y, estado: estadoNuevo } : y)) } };
        })
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setAccionOcupada(null);
    }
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
              <Icono nombre="mas" tamano={18} />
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
              <Icono nombre="mas" tamano={18} />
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

  const disponible: EstadoDisponible | null =
    !estado && !agenteConsultado
      ? null
      : !hayClave || (estado && !estado.hayClave)
        ? { tipo: "error", texto: "Falta la clave de Claude en Vercel (la cargan los dueños). Podés ver los chats guardados." }
        : p?.bloquea
          ? { tipo: "error", texto: `Claude está en pausa: ${p.motivo}` }
          : estado?.aviso
            ? { tipo: "aviso", texto: estado.aviso }
            : { tipo: "ok", texto: agenteListo ? "Claude está disponible. El agente hace los cambios y te pide permiso antes de lo delicado." : "Claude está disponible." };
  const usos = inicio.usos.map((u) => (u.id === "claude" && p?.medido ? { ...u, mesUsd: p.mesUsd, topeUsd: p.mensualUsd } : u));
  const inicioArriba = <InicioArriba fecha={fecha} saludo={saludo} disponible={disponible} />;
  const inicioAbajo = (
    <InicioAbajo entradas={entradasVisibles} disponible={inicio.bitacoraDisponible} aviso={inicio.aviso} perfilNombre={perfilNombre} ocupado={generando} alAtajo={alAtajo} alEntrada={abrirEntrada} />
  );
  const vacioChat = !chatId && mensajes.length === 0;
  const enInicio = enAgente ? !idSesion : vacioChat;
  const conexionesLista: { nombre: string; ok: boolean | null; texto: string }[] = [
    { nombre: "Claude", ok: hayClave && estado?.hayClave !== false, texto: hayClave && estado?.hayClave !== false ? "Conectado" : "Falta la clave" },
    { nombre: "Gemini", ok: estado ? !!estado.gemini : null, texto: !estado ? "Consultando" : estado.gemini ? "Conectado" : "Sin configurar" },
    { nombre: "OpenAI", ok: inicio.avisoOpenAI === null, texto: inicio.avisoOpenAI ?? "Opcional en Pensar juntos" },
    { nombre: "GitHub", ok: agente ? agente.hayTokenGithub : null, texto: !agente ? "Consultando" : agente.hayTokenGithub ? "Conectado" : "Falta el token" },
    { nombre: "Supabase", ok: inicio.bitacoraDisponible, texto: inicio.bitacoraDisponible ? "Conectado" : "Bitácora sin leer" },
  ];

  const mostrarOpenAI = !esGeminiSel && modo === "juntos";
  const bloqueoOpenAI = mostrarOpenAI && (
    inicio.avisoOpenAI ??
    (estado && !estado.gemini ? "Para sumar OpenAI hace falta Gemini." : null) ??
    (texto.trim() || adjuntos.length ? impedimentoOpenAI(texto.trim(), adjuntos.length > 0) : null)
  );

  const cajaChat = (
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
                <Icono nombre="cerrar" tamano={16} />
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
        placeholder={bloqueado ? "Claude no está disponible ahora" : vacioChat ? "Pedile algo a Claude…" : "Respondé o pedile otra cosa…"}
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
          <input
            ref={archivoInput}
            type="file"
            className="sr-only"
            tabIndex={-1}
            multiple
            accept={tiposAceptados}
            onChange={(e) => {
              void agregarArchivos(Array.from(e.target.files ?? []));
              e.target.value = "";
            }}
          />
          <button type="button" className="cl-herr cl-herr-icono" disabled={bloqueado || !aceptaArchivos || generando} aria-label="Adjuntar imágenes o PDF" title={aceptaArchivos ? TEXTO_LIMITE_ADJUNTOS : "Este modelo no recibe archivos"} onClick={() => archivoInput.current?.click()}>
            <Icono nombre="adjuntar" tamano={18} />
          </button>
          {modeloActual?.pensamiento ? (
            <button type="button" className="cl-herr" aria-pressed={pensarMas} title="Más razonamiento antes de responder: tarda más y gasta más tokens" onClick={() => setPensarMas((v) => !v)}>
              Pensar más
            </button>
          ) : null}
          <button type="button" className="cl-herr" aria-pressed={busquedaWeb && !esGeminiSel} disabled={esGeminiSel} aria-describedby="cl-costo-web" title={esGeminiSel ? "La búsqueda web es de Claude" : AVISO_COSTO_BUSQUEDA} onClick={() => setBusquedaWeb((v) => !v)}>
            Web
          </button>
          <button type="button" className="cl-herr" aria-pressed={conexiones} title="Que el chat pueda consultar el panel, el Cerebro y el mapa del código (solo lectura, sin datos personales)" onClick={() => setConexiones((v) => !v)}>
            Panel
          </button>
          {voz.dictado ? (
            <button type="button" className="cl-herr cl-herr-icono" aria-pressed={dictando} aria-label={dictando ? "Parar el dictado" : "Dictar por voz"} title={dictando ? "Parar el dictado" : "Dictar por voz"} disabled={bloqueado} onClick={dictar}>
              <Icono nombre={dictando ? "parar" : "microfono"} tamano={18} />
            </button>
          ) : null}
        </span>
        <span className="cl-der">
          {!esGeminiSel ? <SelectorModo modo={modo} onCambio={setModo} disabled={generando} /> : null}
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
            <button type="button" className="cl-enviar pm-boton pm-boton--peligro" aria-label="Detener la respuesta" title="Detener la respuesta" onClick={() => corte.current?.abort()}>
              <Icono nombre="parar" tamano={18} />
            </button>
          ) : (
            <button type="submit" className="cl-enviar pm-boton pm-boton--primario" aria-label="Enviar" title="Enviar (Enter)" disabled={bloqueado || (!texto.trim() && adjuntos.length === 0)}>
              <Icono nombre="enviar" tamano={18} />
            </button>
          )}
        </span>
      </div>
      {mostrarOpenAI ? (
        <div className="cl-openai">
          <p id="cl-aviso-openai" className="cl-nota" role="status">
            {bloqueoOpenAI || (
              <>Si Gemini propone, OpenAI recibe solo este texto (hasta {LIMITE_OPENAI} caracteres). No incluyas nombres ni datos privados. Costo extra de OpenAI estimado en menos de USD 0,01 por envío, sin tope mensual del panel.</>
            )}
          </p>
          {inicio.avisoOpenAI === null ? (
            <button type="button" className="cl-boton" disabled={generando || bloqueado || !texto.trim() || !!bloqueoOpenAI} aria-describedby="cl-aviso-openai" onClick={() => enviar(true)}>
              Enviar con OpenAI
            </button>
          ) : null}
        </div>
      ) : null}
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
          {modeloActual.nombre}: USD {String(modeloActual.precioEntradaMillon).replace(".", ",")} por millón de tokens de entrada y USD {String(modeloActual.precioSalidaMillon).replace(".", ",")} de salida{modeloActual.precioEstimado ? " (estimado)" : ""}
          {lineaCharla ? `. ${lineaCharla}` : "."}
        </p>
      ) : lineaCharla ? (
        <p className="cl-nota cl-precio">{lineaCharla}</p>
      ) : null}
    </form>
  );

  return (
    <div className={`cl ${lateralPlegado ? "cl-plegado" : ""}`} onDragEnter={(e) => alArrastrar(e, true)} onDragLeave={(e) => alArrastrar(e, false)} onDragOver={(e) => e.preventDefault()} onDrop={alSoltar}>
      <aside
        id="cl-lado"
        ref={lado}
        className={`cl-lado ${panelAbierto ? "cl-lado-abierto" : ""}`}
        aria-label="Barra de Claude"
        role={cajonAbierto ? "dialog" : undefined}
        aria-modal={cajonAbierto ? true : undefined}
        onKeyDown={atraparFoco}
      >
        <div className="cl-lado-cab">
          <a className="cl-volver" href="/perfiles" title="Volver al panel">
            <Icono nombre="volver" tamano={18} />
            <span>Panel</span>
          </a>
          <span className="cl-marca">Claude</span>
          <button type="button" className="cl-icono-boton cl-solo-escritorio" aria-label="Ocultar la barra" title="Ocultar la barra" onClick={() => setLateralPlegado(true)}>
            <Icono nombre="lateral" />
          </button>
          <button type="button" className="cl-icono-boton cl-solo-celu" aria-label="Cerrar la barra" onClick={() => setPanelAbierto(false)}>
            <Icono nombre="cerrar" />
          </button>
        </div>

        <div className="cl-lado-scroll">
          <button type="button" className="cl-nuevo pm-boton pm-boton--secundario" onClick={chatNuevo} disabled={generando}>
            <Icono nombre="nuevo" />
            <span>Nuevo chat</span>
            <kbd className="cl-kbd" aria-label="atajo Control más N">Ctrl N</kbd>
          </button>

          <nav className="cl-nav" aria-label="Secciones de Claude">
            <ul>
              <li>
                <button type="button" className="cl-nav-item" aria-current={enInicio ? "page" : undefined} onClick={chatNuevo} disabled={generando}>
                  <Icono nombre="inicio" />
                  <span>Inicio</span>
                </button>
              </li>
              <li>
                <button type="button" className="cl-nav-item" onClick={abrirBuscador} aria-controls="cl-buscar">
                  <Icono nombre="chats" />
                  <span>Chats</span>
                  <kbd className="cl-kbd" aria-label="atajo Control más K">Ctrl K</kbd>
                </button>
              </li>
              <li>
                <button
                  type="button"
                  className="cl-nav-item"
                  aria-current={enAgente && idSesion ? "page" : undefined}
                  disabled={!agente || generando}
                  title={!agente ? "Consultando el agente…" : agenteListo ? "Conversación nueva con el agente: hace los cambios y te pide permiso" : "El agente todavía no está listo: abre cómo prepararlo"}
                  onClick={() => {
                    if (agenteListo) {
                      chatNuevo();
                      tocado.current = true;
                      setVista("agente");
                    } else {
                      setPrepararAbierto(true);
                      setPanelAbierto(false);
                    }
                  }}
                >
                  <Icono nombre="agente" />
                  <span>Agente</span>
                  {agente && !agenteListo ? <span className="cl-nav-nota">sin preparar</span> : null}
                </button>
              </li>
              <li>
                <a className="cl-nav-item" href="/cerebro">
                  <Icono nombre="cerebro" />
                  <span>Cerebro</span>
                </a>
              </li>
              <li>
                <button type="button" className="cl-nav-item" aria-expanded={conexionesAbiertas} aria-controls="cl-conexiones" onClick={() => setConexionesAbiertas((v) => !v)}>
                  <Icono nombre="conexiones" />
                  <span>Conexiones</span>
                  <span className="cl-nav-flecha" aria-hidden="true" />
                </button>
                {conexionesAbiertas ? (
                  <ul id="cl-conexiones" className="cl-conexiones">
                    {conexionesLista.map((c) => (
                      <li key={c.nombre} className={`cl-conexion cl-conexion-${c.ok === null ? "espera" : c.ok ? "ok" : "falta"}`}>
                        <span className="cl-conexion-nombre">{c.nombre}</span>
                        <span className="cl-conexion-estado">
                          {c.ok ? <Icono nombre="listo" tamano={14} /> : null}
                          {c.texto}
                        </span>
                      </li>
                    ))}
                    <li className="cl-conexion">
                      <span className="cl-conexion-nombre">Vercel</span>
                      <span className="cl-conexion-estado">Donde corre el panel</span>
                    </li>
                  </ul>
                ) : null}
              </li>
            </ul>
          </nav>

          <section className="cl-perfiles" aria-labelledby="cl-perfiles-t">
            <h2 id="cl-perfiles-t" className="cl-seccion-titulo">
              Perfil
            </h2>
            <ul>
              {PERFILES_CLAUDE.map((x) => (
                <li key={x.nombre}>
                  <button type="button" className="cl-perfil" aria-pressed={perfil === x.slug} onClick={() => setPerfil(x.slug)} title={x.slug ? `Filtra «Seguí donde lo dejaste» y las sesiones nuevas del agente quedan de ${x.nombre}` : "Todo el panel"}>
                    <span className="cl-perfil-chip" aria-hidden="true" style={x.slug ? { backgroundColor: MARCAS[x.slug].acento } : undefined} />
                    <span>{x.nombre}</span>
                    {perfil === x.slug ? <Icono nombre="listo" tamano={16} /> : null}
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section className="cl-chats" aria-labelledby="cl-chats-t">
            <h2 id="cl-chats-t" className="cl-seccion-titulo">
              Chats y sesiones
            </h2>
            <div className="cl-buscar">
              <label className="sr-only" htmlFor="cl-buscar">
                Buscar en tus conversaciones
              </label>
              <Icono nombre="buscar" tamano={16} />
              <input ref={buscador} id="cl-buscar" type="search" className="cl-input" placeholder="Buscar" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
            </div>
            <div className="cl-filtro" role="group" aria-label="Qué conversaciones ver">
              <button type="button" className="cl-filtro-boton" aria-pressed={!verArchivados} onClick={() => setVerArchivados(false)}>
                Activos
              </button>
              <button type="button" className="cl-filtro-boton" aria-pressed={verArchivados} onClick={() => setVerArchivados(true)}>
                Archivados
              </button>
            </div>
            {avisoLista ? <p className="cl-nota cl-aviso">{avisoLista}</p> : null}
            <div className="cl-grupos">
              {items.length === 0 && !avisoLista ? <p className="cl-nota">{busqueda ? "No encontré conversaciones con eso." : verArchivados ? "No hay conversaciones archivadas." : "Todavía no hay conversaciones."}</p> : null}
              {(verArchivados ? [{ nombre: "Archivados", chats: items }] : grupos).map((g) =>
                g.chats.length ? (
                  <section key={g.nombre} aria-label={g.nombre}>
                    <h3 className="cl-grupo">{g.nombre}</h3>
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
          </section>
        </div>

        <UsoModelos usos={usos} />
      </aside>
      {cajonAbierto ? <button type="button" className="cl-velo" tabIndex={-1} aria-hidden="true" onClick={() => setPanelAbierto(false)} /> : null}

      <section className="cl-centro" aria-labelledby="cl-titulo" inert={cajonAbierto ? true : undefined}>
        <header className="cl-cab">
          <button ref={botonPanel} type="button" className="cl-icono-boton cl-solo-celu" aria-expanded={panelAbierto} aria-controls="cl-lado" aria-label="Abrir la barra: chats, perfiles y uso" onClick={() => setPanelAbierto(true)}>
            <Icono nombre="menu" />
          </button>
          {lateralPlegado ? (
            <button type="button" className="cl-icono-boton cl-solo-escritorio" aria-label="Mostrar la barra" title="Mostrar la barra" onClick={() => setLateralPlegado(false)}>
              <Icono nombre="lateral" />
            </button>
          ) : null}
          <h1 id="cl-titulo" className="sr-only">
            Claude · {tituloActual}
          </h1>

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
          ) : pestanas.length ? (
            <>
              <nav className="cl-tabs cl-solo-escritorio" aria-label="Conversaciones abiertas">
                <ul>
                  {pestanas.map((x) => {
                    const k = claveDe(x);
                    const activa = k === claveActiva;
                    const est = activa ? estadoActivo : (estadosPestana[k] ?? null);
                    const titulo = x.titulo || (x.tipo === "chat" ? "Chat" : "Sesión del agente");
                    return (
                      <li key={k} className={`cl-tab${activa ? " cl-tab-activa" : ""}`}>
                        <button type="button" className="cl-tab-abrir" aria-current={activa ? "page" : undefined} title={`${titulo}${est ? ` · ${TEXTO_ESTADO_PESTANA[est]}` : ""}`} onClick={() => abrirPestana(x)}>
                          {est ? <span className={`cl-tab-estado cl-tab-${est}`} aria-hidden="true" /> : null}
                          {x.tipo === "agente" ? <Icono nombre="agente" tamano={16} /> : null}
                          <span className="cl-tab-texto">{titulo}</span>
                          {est && est !== "listo" ? <span className="cl-tab-palabra">{TEXTO_ESTADO_PESTANA[est]}</span> : <span className="sr-only">{est ? `, ${TEXTO_ESTADO_PESTANA[est]}` : ""}</span>}
                        </button>
                        <button type="button" className="cl-tab-cerrar" aria-label={`Cerrar la pestaña «${titulo}»`} title="Cerrar la pestaña" onClick={() => cerrarPestana(x)}>
                          <Icono nombre="cerrar" tamano={14} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </nav>
              <div className="cl-tabs-celu cl-solo-celu">
                <label htmlFor="cl-tabs-celu" className="sr-only">
                  Conversación abierta
                </label>
                <select
                  id="cl-tabs-celu"
                  className="cl-select"
                  value={claveActiva ?? ""}
                  onChange={(e) => {
                    const x = pestanas.find((y) => claveDe(y) === e.target.value);
                    if (x) abrirPestana(x);
                    else chatNuevo();
                  }}
                >
                  <option value="">Inicio</option>
                  {pestanas.map((x) => {
                    const k = claveDe(x);
                    const est = k === claveActiva ? estadoActivo : estadosPestana[k];
                    return (
                      <option key={k} value={k}>
                        {x.titulo || (x.tipo === "chat" ? "Chat" : "Sesión del agente")}
                        {est && est !== "listo" ? ` · ${TEXTO_ESTADO_PESTANA[est]}` : ""}
                      </option>
                    );
                  })}
                </select>
              </div>
            </>
          ) : (
            <p className="cl-cab-titulo">{enInicio ? "Inicio" : tituloActual}</p>
          )}

          <div className="cl-cab-der">
            {chatId && !enAgente && !editandoTitulo ? (
              <button
                type="button"
                className={clasesBoton("icono")}
                aria-label="Cambiar el nombre del chat"
                title="Cambiar el nombre"
                onClick={() => {
                  setNombreNuevo(tituloActual);
                  setEditandoTitulo(true);
                }}
              >
                <Icono nombre="editar" />
              </button>
            ) : null}
            <div className="cl-menu-wrap">
              <button ref={botonMas} type="button" className={clasesBoton("icono")} aria-haspopup="menu" aria-expanded={menuCab} aria-label="Más opciones" title="Más opciones" onClick={() => setMenuCab((v) => !v)}>
                <Icono nombre="mas" />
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
                    <Icono nombre="externo" tamano={16} />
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
                : quien.sePuedePreparar
                  ? "Se hace una sola vez: crea en Anthropic el entorno, guarda el token de GitHub en un lugar seguro, sube las skills del proyecto y arma el agente. Las claves no pasan por la pantalla."
                  : (lineaSinAgente(quien) ?? "El agente todavía no se puede preparar.")}
            </p>
            {agenteListo || quien.sePuedePreparar ? (
              <>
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
                  <button type="button" className={clasesBoton("secundario")} aria-busy={preparando} disabled={preparando} onClick={() => void prepararAgente()}>
                    {preparando ? "Preparando…" : agenteListo ? "Actualizar agente" : "Preparar agente"}
                  </button>
                  <button type="button" className={clasesBoton("fantasma")} onClick={() => setPrepararAbierto(false)}>
                    Cerrar
                  </button>
                </div>
              </>
            ) : (
              <div className="cl-ajustes-fila">
                <button type="button" className={clasesBoton("fantasma")} onClick={() => setPrepararAbierto(false)}>
                  Cerrar
                </button>
              </div>
            )}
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

        {!agenteConsultado && vista === "chat" && vacioChat ? (
          // Un instante al abrir: se consulta si el agente está listo, para no mostrar la charla y saltar al agente.
          <div className="cl-inicio">
            {inicioArriba}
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
                selectorModelo: selectorModelo("cl-modelo-agente"),
                herramientas: !idSesion ? (
                  <button
                    type="button"
                    className="cl-herr cl-herr-icono"
                    aria-label="Adjuntar (pasa a charla: el agente no recibe archivos)"
                    title="Adjuntar: pasa a charla, el agente no recibe archivos"
                    onClick={() => {
                      pendienteAdjuntar.current = true;
                      setVista("chat");
                    }}
                  >
                    <Icono nombre="adjuntar" tamano={18} />
                  </button>
                ) : null,
                alSesion: alSesionAgente,
                alCambiarLista: () => void cargarSesiones(verArchivados),
                inicioArriba,
                inicioAbajo,
                pedido: pedidoAgente,
                perfil,
                alActividad: setActividadAgente,
              }}
            />
          </>
        ) : vacioChat ? (
          <div className="cl-inicio">
            {inicioArriba}
            {ajustesAbiertos ? ajustesChat() : null}
            {error ? (
              <p className="cl-nota cl-error" role="alert">
                {error}
              </p>
            ) : null}
            {cajaChat}
            {inicioAbajo}
          </div>
        ) : (
          <>
            {ajustesAbiertos ? ajustesChat() : null}
            <div className="cl-charla-wrap">
              <div ref={charla} className="cl-charla" onScroll={alScroll} role="log" aria-live="polite" aria-busy={generando}>
                {mensajes.map((m) => (m.rol === "usuario" ? mensajeUsuario(m) : mensajeClaude(m)))}
                {error ? (
                  <p className="cl-nota cl-error" role="alert">
                    {error}
                  </p>
                ) : null}
                <div ref={fin} />
              </div>
              {!alFinal && mensajes.length > 0 ? (
                <button type="button" className="cl-ir-final" aria-label="Ir al final de la charla" title="Ir al final" onClick={() => fin.current?.scrollIntoView({ block: "end", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })}>
                  <Icono nombre="flecha-abajo" tamano={18} />
                </button>
              ) : null}
            </div>
            <div className="cl-pie">{cajaChat}</div>
          </>
        )}
      </section>

      {arrastrando ? (
        <div className="cl-capa-soltar" aria-hidden="true">
          Soltá para adjuntar
        </div>
      ) : null}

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
            <button type="button" className={clasesBoton("primario")} autoFocus onClick={() => setAyuda(false)}>
              Cerrar
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );

  function ajustesChat() {
    return (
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
          <button type="button" className={clasesBoton("primario")} onClick={() => void guardarAjustes()}>
            {chatId ? "Guardar" : "Listo"}
          </button>
          <button type="button" className={clasesBoton("fantasma")} onClick={() => setAjustesAbiertos(false)}>
            Cerrar
          </button>
        </div>
      </section>
    );
  }

  function mensajeUsuario(m: Mensaje) {
    return (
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
              <button type="submit" className={clasesBoton("primario")} disabled={!textoEdicion.trim()}>
                Guardar y reenviar
              </button>
              <button type="button" className={clasesBoton("fantasma")} onClick={() => setEditandoId(null)}>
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
              <button type="button" className="cl-accion" aria-label={copiado === m.id ? "Copiado" : "Copiar tu mensaje"} title={copiado === m.id ? "Copiado" : "Copiar"} onClick={() => copiar(m)}>
                <Icono nombre={copiado === m.id ? "listo" : "copiar"} tamano={18} />
              </button>
              {m.id === ultimoUsuarioId && !generando && !m.id.startsWith("local-") ? (
                <button
                  type="button"
                  className="cl-accion"
                  aria-label="Editar y reenviar"
                  title="Editar y reenviar"
                  onClick={() => {
                    setEditandoId(m.id);
                    setTextoEdicion(m.texto);
                  }}
                >
                  <Icono nombre="editar" tamano={18} />
                </button>
              ) : null}
            </div>
          </div>
        )}
      </div>
    );
  }

  function mensajeClaude(m: Mensaje) {
    const escribiendo = m.estado === "escribiendo";
    return (
      <article key={m.id} className={`cl-msj cl-msj-claude${m.id === ultimoClaudeId ? " cl-msj-ultimo" : ""}`}>
        <p className="sr-only">Claude:</p>
        {m.pensamiento ? (
          <details className="cl-pensar" open={escribiendo && !m.texto}>
            <summary className={escribiendo && !m.texto ? "cl-pensando" : undefined}>{escribiendo && !m.texto ? "Pensando…" : "Lo que pensó"}</summary>
            <div className="cl-pensar-texto">{m.pensamiento}</div>
          </details>
        ) : escribiendo && !m.texto ? (
          <p className="cl-nota cl-pensando" role="status">
            {m.buscando ? "Buscando en la web…" : m.consultando ? "Consultando el panel…" : "Escribiendo…"}
          </p>
        ) : null}
        <EquipoDelMensaje
          colaboracion={m.colaboracion ?? (m.accionesVivas?.length ? { modo, pasos: m.pasosVivos ?? [], propuesta: m.propuestaViva ?? null, geminiUsd: 0, acciones: m.accionesVivas } : null)}
          pasosEnVivo={m.pasosVivos}
          propuestaEnVivo={m.propuestaViva}
          motivo={m.motivoRuta}
          trabajando={escribiendo && !m.texto}
          accionOcupada={accionOcupada}
          onAccion={m.idServidor && !escribiendo ? (a, d) => void decidirAccion(m, a, d) : undefined}
        />
        {m.herramientas?.length ? (
          <ul className={`cl-consulto ${m.consultando ? "cl-consultando" : ""}`} aria-label="Consultas que hizo en el panel">
            <li className="cl-consulto-rotulo">Consultó</li>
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
        {m.texto ? (
          <div data-md={m.id}>
            <Markdown texto={m.texto} />
          </div>
        ) : null}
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
        {!escribiendo ? (
          <div className="cl-msj-pie">
            <span className="cl-acciones">
              {m.texto ? (
                <button type="button" className="cl-accion" aria-label={copiado === m.id ? "Copiado" : "Copiar la respuesta"} title={copiado === m.id ? "Copiado" : "Copiar"} onClick={() => copiar(m)}>
                  <Icono nombre={copiado === m.id ? "listo" : "copiar"} tamano={18} />
                </button>
              ) : null}
              {m.texto && !escribiendo ? (
                <button type="button" className="cl-accion cl-accion-texto" aria-label="Descargar la respuesta en Word" title="Descargar en Word" onClick={() => bajarWord(m)}>
                  Word
                </button>
              ) : null}
              {m.texto && tablasDeMarkdown(m.texto).length ? (
                <button type="button" className="cl-accion cl-accion-texto" aria-label="Descargar las tablas en Excel" title="Descargar tabla en Excel" onClick={() => void descargarExcel(tituloChat || "respuesta", m.texto)}>
                  Excel
                </button>
              ) : null}
              {m.texto && voz.lectura ? (
                <button type="button" className="cl-accion" aria-pressed={leyendo === m.id} aria-label={leyendo === m.id ? "Parar la lectura" : "Leer en voz alta"} title={leyendo === m.id ? "Parar la lectura" : "Leer en voz alta"} onClick={() => leerEnVoz(m)}>
                  <Icono nombre={leyendo === m.id ? "parar" : "voz"} tamano={18} />
                </button>
              ) : null}
              {m.id === ultimoClaudeId && !generando && chatId ? (
                <button type="button" className="cl-accion" aria-label="Volver a generar la respuesta" title="Volver a generar" onClick={() => void ejecutar({ accion: "regenerar", texto: "" })}>
                  <Icono nombre="otra-vez" tamano={18} />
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
      </article>
    );
  }
}
