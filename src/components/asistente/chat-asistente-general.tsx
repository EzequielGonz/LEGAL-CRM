"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icono } from "@/components/ui/icono-seccion";
import { TarjetaPropuesta, type Propuesta } from "@/components/asistente/asistente-panel";
import { BocetoCampanas } from "@/components/asistente/boceto-campanas";
import { MAX_ARCHIVOS, MAX_FILAS_ARCHIVO, repetidosEntreArchivos, resumirHoja, type ResumenArchivo } from "@/lib/asistente/general";
import { TextoVivo } from "@/components/jarvis/jv-resultado";
import { OrbeVivo } from "@/components/jarvis/jv-orbe-vivo";
import { JvConfirmar } from "@/components/jarvis/jv-confirmar";
import { CharlasAnteriores, type CharlaResumen } from "@/components/asistente/charlas-anteriores";
import { ResultadosJarvis } from "@/components/asistente/resultados-jarvis";
import { MAX_ADJUNTOS_BINARIOS, bytesDeBase64, excedeTopeBinarios } from "@/lib/jarvis/adjuntos";
import { LimitesVigentes } from "@/components/jarvis/limites-vigentes";
import { lecturaDePedido, limitesDe, type PedidoPendiente } from "@/lib/jarvis/pedido-cliente";
import { tomarPedido } from "@/lib/portada/pedido";
import { MAX_MENSAJE_JARVIS, avisoTextoLargo, cajaTrasEnviar, sumarSugerencia } from "@/lib/jarvis/largo";
import type { BorradorVista } from "@/components/jarvis/jv-borrador";
import type { TarjetaJarvis } from "@/lib/jarvis/tablero";
import { InterruptorClaude } from "@/components/ia/interruptor-claude";
import { motorParaEnviar } from "@/components/ia/preferencia-claude";
import { InterruptorBarato } from "@/components/ia/interruptor-barato";
import { baratoParaEnviar } from "@/components/ia/preferencia-barato";
import type { AmbitoIA } from "@/lib/ia/eleccion";

/**
 * Chat de Jarvis con «Los cuatro perfiles» (05/12; nació el 15/11 como el
 * chat del asistente general, que se retiró: ahora habla con el mismo Jarvis
 * por la ruta /api/asistente/general). Desde el pedido de la responsable
 * («demasiado complicado; que sea sencillo pero funcional») ya no es un
 * diálogo al costado: se usa en su pantalla propia (/asistente), con accesos
 * directos grandes arriba, y embebido en el Laboratorio del bot con el perfil
 * elegido. Además de imágenes y PDF, acepta planillas (Excel o CSV): se leen
 * en el navegador, al asistente le llega solo un resumen enmascarado y las
 * filas se guardan aparte para importarlas recién al confirmar.
 */

type EstadoArchivo = "leyendo" | "subiendo" | "revisar" | "listo" | "error";
const ETIQUETA: Record<EstadoArchivo, string> = { leyendo: "Leyendo…", subiendo: "Subiendo…", revisar: "Para revisar", listo: "Listo", error: "Error" };
const TONO: Record<EstadoArchivo, string> = {
  leyendo: "bg-slate-100 text-slate-700",
  subiendo: "bg-slate-100 text-slate-700",
  revisar: "bg-amber-100 text-amber-900",
  listo: "bg-emerald-100 text-emerald-900",
  error: "bg-red-100 text-red-800",
};

interface Planilla {
  clave: string;
  nombre: string;
  estado: EstadoArchivo;
  nota?: string;
  resumen?: ResumenArchivo;
}

interface Adjunto {
  mime: string;
  datos: string;
  vista: string | null;
  nombre: string;
}

interface Mensaje {
  rol: "usuario" | "asistente";
  texto: string;
  propuestas?: Propuesta[];
  enlaces?: { href: string; texto: string }[];
  /** 06/12: borradores para copiar y tarjetas con datos que deja Jarvis (antes no se mostraban). */
  borradores?: BorradorVista[];
  tarjetas?: TarjetaJarvis[];
  error?: boolean;
  /** 25/12: con qué seguir un pedido que quedó a medias, y los límites que se respetan. */
  pendiente?: PedidoPendiente;
  restricciones?: string[];
}

/** Acceso directo: llena el chat y lo envía, lo deja escrito para completar o abre el selector de archivos. */
export interface AccesoAsistente {
  titulo: string;
  descripcion: string;
  accion: "enviar" | "rellenar" | "archivos";
  texto: string;
}

export interface ContextoChat {
  tipo: "laboratorio";
  perfil: string;
}

const esPlanilla = (f: File) => /\.(csv|xlsx|xls)$/i.test(f.name);

function leerComoDataUrl(f: Blob): Promise<string> {
  return new Promise((ok, mal) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => mal(r.error);
    r.readAsDataURL(f);
  });
}

async function imagenReducida(f: File): Promise<string> {
  const bmp = await createImageBitmap(f);
  const escala = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * escala);
  c.height = Math.round(bmp.height * escala);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.8);
}

export function ChatAsistenteGeneral({
  accesos = [],
  contexto = null,
  titulo = "Jarvis",
  bajada = "Los cuatro perfiles · nada cambia sin tu confirmación",
  vacio,
  placeholder = "Ej.: con estas planillas armá una campaña por perfil",
  alto = "h-[min(70vh,44rem)]",
  alCambiarPropuesta,
  variante = "clasica",
  pedidoInicial = "",
  ocultarAccesos = false,
  interruptorClaude,
}: {
  /**
   * 11/12 (ORDENES 19): muestra el interruptor «Usar Claude» de ese ámbito y lo respeta al pedir.
   * Sin esta prop todo sigue con Gemini (así el Cerebro y el Laboratorio no cambian hasta enchufarlo).
   */
  interruptorClaude?: AmbitoIA;
  /** Vuelta 6: en /asistente los accesos van como botones neumórficos al costado (llegan por el evento «jarvis:acceso»). */
  ocultarAccesos?: boolean;
  /** Texto precargado (por ejemplo desde «Pedile a Jarvis» en Resumen o Cerebro). No se envía solo. */
  pedidoInicial?: string;
  accesos?: AccesoAsistente[];
  contexto?: ContextoChat | null;
  titulo?: string;
  bajada?: string;
  vacio?: string;
  placeholder?: string;
  alto?: string;
  alCambiarPropuesta?: () => void;
  /** «jarvis»: mismo aspecto que el Jarvis lateral (burbujas, «¿Lo hago?», chips). Los accesos pasan a ser chips. */
  variante?: "clasica" | "jarvis";
}) {
  const jv = variante === "jarvis";
  // 06/12: la pantalla real (Jarvis, Cerebro o Laboratorio) va con cada pedido.
  const ruta = usePathname() ?? "/asistente";
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  /** Vuelta 6: la última respuesta recién llegada se escribe en vivo (solo en la variante Jarvis). */
  const [nuevo, setNuevo] = useState<number | null>(null);
  const [texto, setTexto] = useState(pedidoInicial);
  const [pensando, setPensando] = useState(false);
  const [adjuntos, setAdjuntos] = useState<Adjunto[]>([]);
  const [planillas, setPlanillas] = useState<Planilla[]>([]);
  const [aviso, setAviso] = useState<string | null>(null);
  /** El pedido vino del inicio: se muestra la caja, con el cursor puesto, y se avisa que falta mandarlo. */
  const [llego, setLlego] = useState(false);
  // 25/12: el botón que abre Jarvis no manda un pedido cortado; si no entra entero, llega este aviso.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("pedido_largo") === "1") setAviso("El pedido no entra entero en un mensaje y no se cortó. Quedó copiado: pegalo acá y mandalo en partes.");
    // 26/12: lo escrito en el inicio queda en la caja para revisarlo y mandarlo.
    const delInicio = ruta === "/asistente" ? tomarPedido() : "";
    if (delInicio && !pedidoInicial) {
      setTexto(delInicio);
      setLlego(true);
    }
    // Solo al abrir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Teléfonos de cada planilla para contar repetidos entre archivos. Nunca salen del navegador.
  const telefonos = useRef(new Map<string, Set<string>>());
  const archivo = useRef<HTMLInputElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  const entrada = useRef<HTMLTextAreaElement>(null);
  const ids = useId();
  useEffect(() => {
    const caja = entrada.current;
    if (!llego || !caja) return;
    caja.style.maxHeight = "45dvh";
    caja.style.height = `${caja.scrollHeight + 2}px`; // entero, sin renglones cortados
    caja.focus({ preventScroll: true });
    const mostrar = () => caja.scrollIntoView({ block: "center" });
    mostrar();
    // Lo de arriba (la semana) termina de cargar después y la empuja: se vuelve a centrar hasta que la persona toque algo.
    const crece = new ResizeObserver(mostrar);
    crece.observe(document.body);
    const soltar = () => crece.disconnect();
    const eventos = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
    eventos.forEach((e) => window.addEventListener(e, soltar, { once: true, passive: true }));
    return () => {
      soltar();
      eventos.forEach((e) => window.removeEventListener(e, soltar));
    };
  }, [llego]);
  // Planes de campañas que quedaron sin confirmar, a medio hacer o con un paso que falló
  // (por ejemplo, si se cerró la pestaña o la sesión a mitad): se pueden retomar acá.
  const [pendientes, setPendientes] = useState<Propuesta[]>([]);
  useEffect(() => {
    if (contexto) return;
    let vigente = true;
    fetch("/api/asistente/general/planes")
      .then((r) => (r.ok ? r.json() : { planes: [] }))
      .then((d) => {
        if (!vigente) return;
        // Solo los que no están ya en esta charla.
        setPendientes(((d?.planes ?? []) as Propuesta[]).filter((p) => !mensajesRef.current.some((m) => (m.propuestas ?? []).some((x) => x.id === p.id))));
      })
      .catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, [contexto]);
  const mensajesRef = useRef<Mensaje[]>([]);
  mensajesRef.current = mensajes;

  // 20/11: charlas guardadas (pedido de la Bandeja). Cada charla se guarda sola
  // después de cada respuesta y se puede retomar desde «Charlas anteriores».
  // Solo se suma esto: lo demás del chat funciona igual.
  const perfilCharla = contexto?.perfil ?? null;
  const consultaPerfil = perfilCharla ? `?perfil=${encodeURIComponent(perfilCharla)}` : "";
  const [charlaId, setCharlaId] = useState<string | null>(null);
  const charlaIdRef = useRef<string | null>(null);
  // Cambia al empezar o abrir otra charla: un guardado viejo no escribe en la nueva.
  const generacion = useRef(0);
  const colaGuardado = useRef<Promise<void>>(Promise.resolve());
  const [charlas, setCharlas] = useState<CharlaResumen[]>([]);
  const [cargandoCharlas, setCargandoCharlas] = useState(true);
  const [errorCharlas, setErrorCharlas] = useState<string | null>(null);
  const [verCharlas, setVerCharlas] = useState(false);
  const [abriendoCharla, setAbriendoCharla] = useState<string | null>(null);
  const [avisoGuardado, setAvisoGuardado] = useState<string | null>(null);
  const botonCharlas = useRef<HTMLButtonElement>(null);

  function cambiarCharla(id: string | null) {
    generacion.current += 1;
    charlaIdRef.current = id;
    setCharlaId(id);
    setAvisoGuardado(null);
  }

  async function cargarCharlas() {
    setCargandoCharlas(true);
    try {
      const r = await fetch(`/api/asistente/charlas${consultaPerfil}`);
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d?.error);
      setCharlas((d?.charlas ?? []) as CharlaResumen[]);
      setErrorCharlas(null);
    } catch {
      setErrorCharlas("No se pudieron traer las charlas anteriores.");
    } finally {
      setCargandoCharlas(false);
    }
  }

  // Lista al abrir y al cambiar de perfil en el Laboratorio (si cambia el perfil, charla nueva: no se mezclan).
  const perfilAnterior = useRef(perfilCharla);
  useEffect(() => {
    if (perfilAnterior.current !== perfilCharla) {
      perfilAnterior.current = perfilCharla;
      cambiarCharla(null);
      setMensajes([]);
      setVerCharlas(false);
    }
    void cargarCharlas();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [perfilCharla]);

  /** Guarda en la charla actual (o crea una) los mensajes nuevos. Nunca frena el chat. */
  function guardarEnCharla(nuevos: Mensaje[]) {
    const gen = generacion.current;
    const perfilEnvio = perfilCharla;
    const cuerpo = nuevos.filter((m) => !m.error).map((m) => ({ rol: m.rol, texto: m.texto, propuestas: m.propuestas ?? [], enlaces: m.enlaces ?? [] }));
    if (!cuerpo.length) return;
    colaGuardado.current = colaGuardado.current.then(async () => {
      if (gen !== generacion.current) return;
      const id = charlaIdRef.current;
      try {
        const r = await fetch(id ? `/api/asistente/charlas/${id}` : "/api/asistente/charlas", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...(perfilEnvio ? { perfil: perfilEnvio } : {}), mensajes: cuerpo }),
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d?.error);
        if (gen !== generacion.current) return;
        if (!id && d?.id) {
          charlaIdRef.current = d.id;
          setCharlaId(d.id);
          void cargarCharlas();
        }
        setAvisoGuardado(null);
      } catch {
        if (gen === generacion.current) setAvisoGuardado("No se pudo guardar esta charla. Podés seguir igual.");
      }
    });
  }

  async function abrirCharla(id: string) {
    if (id === charlaIdRef.current && mensajes.length > 0) {
      setVerCharlas(false);
      return;
    }
    setAbriendoCharla(id);
    try {
      const r = await fetch(`/api/asistente/charlas/${id}${consultaPerfil}`);
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d?.error ?? "No se pudo abrir la charla.");
      cambiarCharla(id);
      setMensajes(((d?.mensajes ?? []) as Mensaje[]).map((m) => ({ rol: m.rol, texto: m.texto, propuestas: m.propuestas ?? [], enlaces: m.enlaces ?? [] })));
      setPlanillas([]);
      setAdjuntos([]);
      telefonos.current.clear();
      setVerCharlas(false);
      window.setTimeout(() => entrada.current?.focus(), 0);
    } catch (e) {
      setErrorCharlas((e as Error).message || "No se pudo abrir la charla.");
    } finally {
      setAbriendoCharla(null);
    }
  }

  async function quitarCharla(id: string) {
    const r = await fetch(`/api/asistente/charlas/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...(perfilCharla ? { perfil: perfilCharla } : {}), archivar: true }),
    }).catch(() => null);
    if (!r?.ok) {
      setErrorCharlas("No se pudo quitar la charla de la lista.");
      return;
    }
    setCharlas((cs) => cs.filter((c) => c.id !== id));
    // Si era la abierta, lo que sigas escribiendo se guarda como charla nueva.
    if (id === charlaIdRef.current) cambiarCharla(null);
  }

  function cerrarCharlas() {
    setVerCharlas(false);
    window.setTimeout(() => botonCharlas.current?.focus(), 0);
  }
  useEffect(() => {
    lista.current?.scrollTo({ top: lista.current.scrollHeight, behavior: "smooth" });
  }, [mensajes, pensando]);

  const actualizarPlanilla = (clave: string, cambio: Partial<Planilla>) => setPlanillas((ps) => ps.map((p) => (p.clave === clave ? { ...p, ...cambio } : p)));

  async function subirFilas(archivoNombre: string, hoja: string | null, filas: Record<string, unknown>[]): Promise<string> {
    const res = await fetch("/api/asistente/general/archivos", { method: "POST" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.id) throw new Error(data?.error ?? "No se pudo preparar la subida.");
    const { createClient } = await import("@/lib/supabase/client");
    const cuerpo = new Blob([JSON.stringify({ archivo: archivoNombre, hoja, filas })], { type: "application/json" });
    const { error } = await createClient().storage.from("bases-originales").uploadToSignedUrl(data.path, data.token, cuerpo, { contentType: "application/json" });
    if (error) throw new Error("No se pudo subir la planilla. Probá de nuevo.");
    return data.id as string;
  }

  async function leerPlanilla(f: File) {
    const base = `${f.name}-${Date.now()}`;
    setPlanillas((ps) => [...ps, { clave: base, nombre: f.name, estado: "leyendo" }]);
    try {
      const { leerTodasLasHojas } = await import("@/lib/bases/parse-file");
      const hojas = await leerTodasLasHojas(f);
      const conDatos = hojas.filter((h) => h.filas.length > 0);
      if (!conDatos.length) {
        actualizarPlanilla(base, { estado: "error", nota: "No tiene filas con datos." });
        return;
      }
      const resumenHojas = hojas.map((h) => ({ nombre: h.nombre ?? "CSV", filas: h.filas.length }));
      // Cada hoja con datos es una planilla aparte (un Excel puede traer una hoja por perfil).
      setPlanillas((ps) => ps.filter((p) => p.clave !== base));
      for (const [i, h] of conDatos.entries()) {
        const clave = `${base}-${i}`;
        const nombre = h.nombre && hojas.length > 1 ? `${f.name} › ${h.nombre}` : f.name;
        setPlanillas((ps) => [...ps, { clave, nombre, estado: "leyendo" }]);
        if (h.filas.length > MAX_FILAS_ARCHIVO) {
          actualizarPlanilla(clave, { estado: "error", nota: `Tiene ${h.filas.length.toLocaleString("es-AR")} filas: el máximo es ${MAX_FILAS_ARCHIVO.toLocaleString("es-AR")}. Dividila en archivos más chicos.` });
          continue;
        }
        const { resumen, telefonos: tels } = resumirHoja(f.name, h.nombre, resumenHojas, h.filas);
        actualizarPlanilla(clave, { estado: "subiendo" });
        const id = await subirFilas(f.name, h.nombre, h.filas);
        telefonos.current.set(id, tels);
        const sinTelefono = !resumen.columna_telefono;
        actualizarPlanilla(clave, {
          estado: sinTelefono ? "revisar" : "listo",
          nota: sinTelefono ? "No se reconoce una columna de teléfono: así no se puede importar." : `${resumen.filas.toLocaleString("es-AR")} filas${resumen.partes > 1 ? ` · se divide en ${resumen.partes} bases` : ""}`,
          resumen: { ...resumen, id, repetidos_con_otros: [] },
        });
      }
    } catch (e) {
      setPlanillas((ps) => ps.map((p) => (p.clave.startsWith(base) && p.estado !== "listo" && p.estado !== "revisar" ? { ...p, estado: "error", nota: (e as Error).message || "No se pudo leer." } : p)));
    }
  }

  async function adjuntar(files: FileList | null) {
    if (!files) return;
    setAviso(null);
    // 06/12: tope conjunto de 3 MB entre imágenes y PDF (lo que pasa no llega entero al servidor) y de 3 archivos, con aviso.
    let actuales = adjuntos;
    for (const f of Array.from(files)) {
      if (esPlanilla(f)) {
        if (planillas.length >= MAX_ARCHIVOS) {
          setAviso(`Podés adjuntar hasta ${MAX_ARCHIVOS} planillas por charla.`);
          continue;
        }
        void leerPlanilla(f);
        continue;
      }
      if (!f.type.startsWith("image/") && f.type !== "application/pdf") {
        setAviso(`«${f.name}» no es una imagen, un PDF ni una planilla (Excel o CSV).`);
        continue;
      }
      if (actuales.length >= MAX_ADJUNTOS_BINARIOS) {
        setAviso(`Podés adjuntar hasta ${MAX_ADJUNTOS_BINARIOS} imágenes o PDF por mensaje.`);
        continue;
      }
      const ya = actuales.reduce((n, a) => n + bytesDeBase64(a.datos), 0);
      try {
        if (f.type === "application/pdf") {
          const exceso = excedeTopeBinarios(f.name, ya, f.size);
          if (exceso) {
            setAviso(exceso);
            continue;
          }
        }
        const url = f.type === "application/pdf" ? await leerComoDataUrl(f) : await imagenReducida(f);
        const datos = url.split(",")[1] ?? "";
        const exceso = excedeTopeBinarios(f.name, ya, bytesDeBase64(datos));
        if (exceso) {
          setAviso(exceso);
          continue;
        }
        actuales = [...actuales, f.type === "application/pdf" ? { mime: "application/pdf", datos, vista: null, nombre: f.name } : { mime: "image/jpeg", datos, vista: url, nombre: f.name }];
      } catch {
        setAviso(`No se pudo leer «${f.name}».`);
      }
    }
    setAdjuntos(actuales);
    if (archivo.current) archivo.current.value = "";
  }

  /** Resúmenes listos, con los repetidos entre planillas calculados acá. */
  function resumenesListos(): ResumenArchivo[] {
    const listas = planillas.filter((p) => p.resumen && (p.estado === "listo" || p.estado === "revisar")).map((p) => p.resumen!);
    const cruces = repetidosEntreArchivos(listas.map((r) => ({ nombre: r.nombre, telefonos: telefonos.current.get(r.id) ?? new Set<string>() })));
    return listas.map((r, i) => ({ ...r, repetidos_con_otros: cruces[i] }));
  }

  const leyendo = planillas.some((p) => p.estado === "leyendo" || p.estado === "subiendo");

  const avisoLargo = avisoTextoLargo(texto, MAX_MENSAJE_JARVIS);

  async function enviar(contenido: string, seguir?: PedidoPendiente["seguir"]) {
    {
      const limpio = contenido.trim();
      if ((!limpio && adjuntos.length === 0) || pensando || leyendo) return;
      if (avisoTextoLargo(limpio, MAX_MENSAJE_JARVIS)) return;
      const enviados = adjuntos;
      const historial: Mensaje[] = [...mensajes.map((m) => (seguir && m.pendiente ? { ...m, pendiente: undefined } : m)), { rol: "usuario", texto: limpio || "Mirá lo que te adjunto." }];
      setAdjuntos([]);
      setMensajes(historial);
      setTexto((t) => cajaTrasEnviar(t, contenido));
      setLlego(false);
      if (entrada.current) entrada.current.style.height = entrada.current.style.maxHeight = "";
      setPensando(true);
      try {
        const res = await fetch("/api/asistente/general", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mensajes: historial.filter((m) => !m.error).map((m) => ({ rol: m.rol, texto: m.texto })),
            imagenes: enviados.map((i) => ({ mime: i.mime, datos: i.datos })),
            archivos: resumenesListos(),
            ruta,
            restricciones: limitesDe(mensajes),
            ...(seguir ? { seguir } : {}),
            ...(contexto ? { contexto } : {}),
            motor: (interruptorClaude && motorParaEnviar(interruptorClaude)) || { usar: "gemini" },
            ...(interruptorClaude === "jarvis" ? baratoParaEnviar() : {}),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data?.error ?? "No pude responder.");
        const descartados = Number(data?.adjuntosDescartados) || 0;
        const respuesta: Mensaje = {
          rol: "asistente",
          texto: descartados > 0 ? `${data.texto}\n\n(${descartados === 1 ? "Un adjunto no llegó" : `${descartados} adjuntos no llegaron`}: entre imágenes y PDF el máximo es 3 MB por mensaje. Mandalos en otro mensaje.)` : data.texto,
          propuestas: data.propuestas ?? [],
          enlaces: data.enlaces ?? [],
          borradores: data.borradores ?? [],
          tarjetas: data.tarjetas ?? [],
          ...lecturaDePedido(data, limpio),
        };
        setMensajes((m) => {
          setNuevo(m.length);
          return [...m, respuesta];
        });
        guardarEnCharla([historial[historial.length - 1], respuesta]);
      } catch (e) {
        setMensajes((m) => [...m, { rol: "asistente", texto: (e as Error).message, error: true }]);
      } finally {
        setPensando(false);
      }
    }
  }

  const actualizarPropuesta = (i: number, p: Propuesta) => {
    setMensajes((ms) => ms.map((m, k) => (k === i ? { ...m, propuestas: (m.propuestas ?? []).map((x) => (x.id === p.id ? p : x)) } : m)));
    alCambiarPropuesta?.();
  };

  function usarAcceso(a: AccesoAsistente) {
    if (a.accion === "enviar") return void enviar(a.texto);
    setTexto((t) => sumarSugerencia(t, a.texto, accesos.map((x) => x.texto)));
    if (a.accion === "archivos") archivo.current?.click();
    else window.setTimeout(() => entrada.current?.focus(), 0);
  }
  // Vuelta 6: los botones neumórficos de /asistente piden un acceso por su título.
  const usarAccesoRef = useRef(usarAcceso);
  usarAccesoRef.current = usarAcceso;
  useEffect(() => {
    if (!jv) return;
    const alAcceso = (e: Event) => {
      const titulo = (e as CustomEvent<string>).detail;
      const a = accesos.find((x) => x.titulo === titulo);
      if (a) usarAccesoRef.current(a);
    };
    window.addEventListener("jarvis:acceso", alAcceso);
    return () => window.removeEventListener("jarvis:acceso", alAcceso);
  }, [jv, accesos]);

  return (
    <div className="flex flex-col gap-4">
      {!jv && accesos.length > 0 && (
        <ul aria-label="Accesos directos" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {accesos.map((a) => (
            <li key={a.titulo}>
              <button
                type="button"
                onClick={() => usarAcceso(a)}
                disabled={pensando}
                className="flex h-full min-h-[44px] w-full flex-col items-start gap-1 rounded-2xl border border-slate-200 bg-white p-4 text-left text-slate-900 shadow-sm hover:border-slate-400 disabled:opacity-60"
              >
                <span className="text-base font-semibold">{a.titulo}</span>
                <span className="text-sm text-slate-600">{a.descripcion}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <section aria-labelledby={`${ids}-titulo`} data-asistente="" className={jv ? `jv-panel flex ${alto} flex-col` : `flex ${alto} flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-sm`}>
            <header className={jv ? "jv-cabeza" : "flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3"}>
              <div className={jv ? "jv-cabeza-texto flex min-w-0 items-center gap-2.5" : "flex min-w-0 items-center gap-2.5"}>
                {jv ? (
                  <span className="jv-chat-orbe" aria-hidden="true">
                    <OrbeVivo tamano={44} />
                  </span>
                ) : (
                  <span aria-hidden="true" className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gold-500/15 text-gold-700">
                    <Icono nombre="asistente" className="h-5 w-5" />
                  </span>
                )}
                <div className="min-w-0">
                  <h2 id={`${ids}-titulo`} className={jv ? "jv-nombre" : "text-sm font-semibold text-slate-950"}>
                    {titulo}
                  </h2>
                  <p title={bajada} className={jv ? "jv-sub" : "truncate text-xs text-slate-600"}>{bajada}</p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
              {(charlas.length > 0 || charlaId) && (
                <button
                  ref={botonCharlas}
                  type="button"
                  onClick={() => {
                    if (verCharlas) return cerrarCharlas();
                    setVerCharlas(true);
                    void cargarCharlas();
                  }}
                  aria-expanded={verCharlas}
                  className={jv ? "jv-boton jv-boton-chico" : "tactil rounded-lg px-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100"}
                >
                  {verCharlas ? "Volver a la charla" : "Charlas anteriores"}
                </button>
              )}
              {(mensajes.length > 0 || planillas.length > 0) && (
                <button
                  type="button"
                  onClick={() => {
                    setMensajes([]);
                    setPlanillas([]);
                    setAdjuntos([]);
                    telefonos.current.clear();
                    cambiarCharla(null);
                    setVerCharlas(false);
                  }}
                  className={jv ? "jv-boton jv-boton-chico" : "tactil rounded-lg px-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100"}
                >
                  Nueva charla
                </button>
              )}
              </div>
            </header>

            {verCharlas && (
              <div className={jv ? "jv-cuerpo" : "flex-1 overflow-y-auto bg-slate-50 px-4 py-4"}>
                <CharlasAnteriores modo="completa" charlas={charlas} actual={charlaId} cargando={cargandoCharlas} error={errorCharlas} abriendo={abriendoCharla} alAbrir={abrirCharla} alQuitar={quitarCharla} alVolver={cerrarCharlas} />
              </div>
            )}
            <div ref={lista} role="log" aria-live="polite" aria-label={`Conversación con el ${titulo.toLowerCase()}`} tabIndex={0} hidden={verCharlas} className={jv ? "jv-cuerpo" : "flex-1 space-y-4 overflow-y-auto bg-slate-50 px-4 py-4"}>
              {pendientes.length > 0 && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-3">
                  <p className="text-sm font-semibold text-amber-950">Quedaron campañas por revisar o a medio hacer</p>
                  <p className="mt-0.5 text-sm text-amber-900">Las armaste antes con Jarvis. Revisalas: podés confirmarlas, seguir donde quedaron o descartarlas.</p>
                  <BocetoCampanas propuestas={pendientes} alCambiar={(np) => setPendientes((ps) => ps.map((x) => (x.id === np.id ? np : x)))} />
                </div>
              )}
              {mensajes.length === 0 && (
                <p className={jv ? "jv-inicio-texto" : "text-sm text-slate-700"}>
                  {vacio ??
                    "Escribime lo que necesites de los cuatro perfiles. Podés adjuntar planillas (Excel o CSV), por ejemplo una por perfil: te digo a qué perfil va cada una, cuántas personas hay para contactar y te armo un boceto de campaña para revisar. De cada planilla veo solo un resumen, con los teléfonos ocultos."}
                </p>
              )}
              {mensajes.length === 0 && (
                <CharlasAnteriores modo="recientes" charlas={charlas} actual={charlaId} cargando={cargandoCharlas} error={errorCharlas} abriendo={abriendoCharla} alAbrir={abrirCharla} alVerTodas={() => setVerCharlas(true)} />
              )}
              {mensajes.map((m, i) => {
                const planes = (m.propuestas ?? []).filter((p) => p.tipo === "plan_campanas");
                const otras = (m.propuestas ?? []).filter((p) => p.tipo !== "plan_campanas");
                return (
                  <div key={i} className={jv ? (m.rol === "usuario" ? "jv-fila jv-fila-yo" : "jv-fila") : m.rol === "usuario" ? "flex justify-end" : ""}>
                    <div className={jv ? (m.rol === "usuario" ? "jv-burbuja jv-burbuja-yo" : m.error ? "jv-burbuja jv-burbuja-error" : "jv-burbuja") : m.rol === "usuario" ? "max-w-[85%] rounded-2xl rounded-br-md bg-slate-900 px-3.5 py-2 text-sm text-white" : "max-w-full"}>
                      {jv && m.rol !== "usuario" && !m.error ? (
                        <TextoVivo texto={m.texto} animar={nuevo === i} />
                      ) : (
                        <p className={jv ? "jv-burbuja-texto" : `whitespace-pre-wrap text-sm ${m.rol === "usuario" ? "" : m.error ? "text-red-700" : "text-slate-800"}`}>{m.texto}</p>
                      )}
                      <ResultadosJarvis tarjetas={m.tarjetas} borradores={m.borradores} variante={jv ? "jarvis" : "clasica"} />
                      {planes.length > 0 && <BocetoCampanas propuestas={planes} alCambiar={(np) => actualizarPropuesta(i, np)} />}
                      {otras.map((p) =>
                        jv ? <JvConfirmar key={p.id} p={p} alCambiar={(np) => actualizarPropuesta(i, np)} /> : <TarjetaPropuesta key={p.id} p={p} alCambiar={(np) => actualizarPropuesta(i, np)} />
                      )}
                      {m.pendiente && (
                        <div className={jv ? "jv-fila-botones" : "mt-2 flex flex-wrap gap-2"}>
                          <button type="button" disabled={pensando} onClick={() => enviar(m.pendiente!.texto, m.pendiente!.seguir)} className={jv ? "jv-boton" : "inline-flex min-h-[44px] items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 hover:border-slate-300"}>
                            Seguir con este pedido
                          </button>
                        </div>
                      )}
                      {(m.enlaces ?? []).length > 0 && (
                        <div className={jv ? "jv-fila-botones" : "mt-2 flex flex-wrap gap-2"}>
                          {m.enlaces!.map((e) => (
                            <Link prefetch={false} key={e.href} href={e.href} className={jv ? "jv-boton" : "inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 hover:border-slate-300"}>
                              {e.texto} <Icono nombre="flecha" className="h-3.5 w-3.5" />
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
              {pensando && (
                <p role="status" className={jv ? "jv-pensando" : "text-sm text-slate-600"}>
                  {jv && (
                    <span className="jv-puntos" aria-hidden="true">
                      <i />
                      <i />
                      <i />
                    </span>
                  )}
                  Pensando…
                </p>
              )}
            </div>

            <form
              className={jv ? "jv-pie" : "border-t border-slate-100 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"}
              onSubmit={(e) => {
                e.preventDefault();
                enviar(texto);
              }}
            >
              {interruptorClaude ? <InterruptorClaude ambito={interruptorClaude} compacto className="mb-2" ayuda="Responde Claude con las mismas herramientas de Jarvis; su gasto va al tope de Claude." /> : null}
              {interruptorClaude === "jarvis" ? <InterruptorBarato compacto className="mb-2" /> : null}
              {jv && !ocultarAccesos && accesos.length > 0 && (
                <div className="jv-sugerencias" role="group" aria-label="Sugerencias rápidas">
                  {accesos.map((a) => (
                    <button key={a.titulo} type="button" className="jv-chip" disabled={pensando} title={a.descripcion} onClick={() => usarAcceso(a)}>
                      {a.titulo}
                    </button>
                  ))}
                </div>
              )}
              {planillas.length > 0 && (
                <ul aria-label="Planillas adjuntas" className="mb-2 flex flex-wrap gap-2">
                  {planillas.map((p) => (
                    <li key={p.clave} className="flex max-w-full items-center gap-2 rounded-lg border border-slate-200 bg-white py-1 pl-2.5 pr-1 text-xs text-slate-800">
                      <span className="min-w-0">
                        <span className="block max-w-[14rem] truncate font-medium" title={p.nombre}>
                          {p.nombre}
                        </span>
                        {p.nota && <span className="block max-w-[14rem] truncate text-slate-600" title={p.nota}>{p.nota}</span>}
                      </span>
                      <span className={`rounded-full px-2 py-0.5 font-medium ${TONO[p.estado]}`}>{ETIQUETA[p.estado]}</span>
                      {p.estado !== "leyendo" && p.estado !== "subiendo" && (
                        <button
                          type="button"
                          onClick={() => {
                            if (p.resumen) telefonos.current.delete(p.resumen.id);
                            setPlanillas((ps) => ps.filter((x) => x.clave !== p.clave));
                          }}
                          className="tactil grid place-items-center rounded-lg text-slate-600 hover:bg-slate-100"
                          aria-label={`Quitar ${p.nombre} de la charla`}
                        >
                          <Icono nombre="cerrar" className="h-4 w-4" />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {adjuntos.length > 0 && (
                <ul aria-label="Imágenes y PDF adjuntos" className="mb-2 flex flex-wrap gap-2">
                  {adjuntos.map((a, k) => (
                    <li key={k} className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white py-1 pl-1 pr-1 text-xs text-slate-800">
                      {a.vista ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={a.vista} alt="" className="h-10 w-10 rounded-md object-cover" />
                      ) : (
                        <span aria-hidden="true" className="grid h-10 w-10 place-items-center rounded-md bg-slate-100 font-semibold text-slate-700">
                          PDF
                        </span>
                      )}
                      <span title={a.nombre} className="max-w-[10rem] truncate">{a.nombre}</span>
                      <button type="button" onClick={() => setAdjuntos((x) => x.filter((_, j) => j !== k))} className="tactil grid place-items-center rounded-lg text-slate-600 hover:bg-slate-100" aria-label={`Quitar ${a.nombre}`}>
                        <Icono nombre="cerrar" className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {aviso && (
                <p role="alert" className="mb-2 text-sm text-red-700">
                  {aviso}
                </p>
              )}
              {llego && texto.trim() && (
                <p role="status" className={jv ? "jv-nota-chica" : "mb-2 text-sm text-slate-700"}>
                  Tu pedido del inicio todavía no se mandó. Revisalo y tocá Enviar.
                </p>
              )}
              <LimitesVigentes limites={limitesDe(mensajes)} className={jv ? "jv-nota-chica" : "mb-2 text-xs text-slate-600"} />
              {avisoLargo && (
                <p id={`${ids}-largo`} role="status" className="mb-2 text-sm text-red-700">
                  {avisoLargo}
                </p>
              )}
              {avisoGuardado && (
                <p role="status" className="mb-2 text-xs text-slate-600">
                  {avisoGuardado}
                </p>
              )}
              <p role="status" aria-live="polite" className="sr-only">
                {leyendo ? "Leyendo y subiendo planillas…" : ""}
              </p>
              <div className={jv ? "jv-form" : "flex items-end gap-2 rounded-xl border border-slate-300 bg-white p-2 focus-within:border-slate-900"}>
                <input
                  ref={archivo}
                  type="file"
                  accept="image/*,application/pdf,.csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  multiple
                  tabIndex={-1}
                  aria-hidden="true"
                  className="hidden"
                  onChange={(e) => adjuntar(e.target.files)}
                />
                <button type="button" onClick={() => archivo.current?.click()} className={jv ? "jv-boton jv-boton-redondo" : "tactil grid shrink-0 place-items-center rounded-lg text-slate-700 hover:bg-slate-100"} aria-label="Adjuntar planillas, imágenes o PDF" title="Adjuntar planillas (Excel o CSV), imágenes o PDF">
                  <span aria-hidden="true" className="text-xl leading-none">
                    +
                  </span>
                </button>
                <label htmlFor={`${ids}-texto`} className="sr-only">
                  Tu pedido para el asistente
                </label>
                <textarea
                  id={`${ids}-texto`}
                  ref={entrada}
                  rows={2}
                  value={texto}
                  onChange={(e) => setTexto(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      enviar(texto);
                    }
                  }}
                  placeholder={placeholder}
                  aria-invalid={!!avisoLargo}
                  aria-describedby={avisoLargo ? `${ids}-largo` : undefined}
                  className={jv ? "jv-texto" : "sin-anillo max-h-40 min-h-[2.75rem] flex-1 resize-none border-0 bg-transparent p-1 text-sm text-slate-900 shadow-none focus:ring-0"}
                />
                <button type="submit" disabled={pensando || leyendo || !!avisoLargo || (!texto.trim() && adjuntos.length === 0)} className={jv ? "jv-boton jv-boton-redondo jv-boton-acento" : "btn-gold-sm tactil"} aria-label={leyendo ? "Esperá a que terminen de subir las planillas" : "Enviar"}>
                  <Icono nombre="enviar" className="h-4 w-4" />
                </button>
              </div>
            </form>
      </section>
    </div>
  );
}
