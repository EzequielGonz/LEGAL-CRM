"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { SlugPerfil } from "@/lib/marca";
import { enlaceEsperan } from "@/lib/cifras";
import { NOMBRE_PANTALLA, pantallaDeRuta, sugerenciasDe, todasLasAcciones } from "@/lib/jarvis/pantallas";
import { agregarHecho, hechosDeHoy, horaCorta, type HechoJarvis } from "@/lib/jarvis/historial";
import type { TableroJarvis } from "@/lib/jarvis/tablero";
import { textoResultado, type Propuesta } from "@/lib/asistente/eventos";
import { useDialogo } from "@/components/ui/use-dialogo";
import { Icono } from "@/components/ui/icono-seccion";
import { guardarCacheSesion, guardarCharla, guardarHechos, guardarParteCerrado, leerCacheSesion, leerCharla, leerHechos, type MensajeJarvis } from "@/components/jarvis/almacen";
import { JvConfirmar } from "@/components/jarvis/jv-confirmar";
import { JvBento } from "@/components/jarvis/jv-bento";
import { Lente, useSinRed } from "@/components/jarvis/lente";
import type { EstadoOrbe } from "@/components/jarvis/jv-orbe-vivo";
import { Cartel } from "@/components/jarvis/jv-cartel";
import { TarjetaResultado, TextoVivo } from "@/components/jarvis/jv-resultado";
import { callar, guardarVozActiva, hablar, leerVozActiva, OndaVoz, vozDisponible } from "@/components/jarvis/jv-voz";
import { BotonesNeumorficos } from "@/components/jarvis/jv-neumorfico";
import type { DatosParte } from "@/components/jarvis/jarvis";
import { cuerpoAdjuntos, prepararAdjunto, type AdjuntoListo } from "@/components/jarvis/jv-adjuntos";
import { ACEPTA_ADJUNTOS } from "@/lib/jarvis/adjuntos";
import { MAX_MENSAJE_JARVIS, avisoTextoLargo, cajaTrasEnviar } from "@/lib/jarvis/largo";
import { AYUDA_ALCANCE, ETIQUETA_ALCANCE, claveCharla } from "@/lib/jarvis/alcance";
import { JvBorrador } from "@/components/jarvis/jv-borrador";
import { ACEPTA_PARTES, idsDelEnvio, lecturaDePedido, leerRespuesta, limitesDe, SE_CORTO, type EnVivo } from "@/lib/jarvis/pedido-cliente";
import { LimitesVigentes } from "@/components/jarvis/limites-vigentes";
import { InterruptorClaude } from "@/components/ia/interruptor-claude";
import { motorParaEnviar } from "@/components/ia/preferencia-claude";
import { InterruptorBarato } from "@/components/ia/interruptor-barato";
import { objetoDeRuta, type ObjetoJarvis } from "@/lib/jarvis/contexto";
import type { LugarJarvis } from "@/lib/jarvis/lugar";
import { NOMBRE_OBJETO, NOMBRE_TIPO, esModal, rutaSinObjeto } from "@/lib/jarvis/visibilidad";
import { baratoParaEnviar } from "@/components/ia/preferencia-barato";

type Alcance = "perfil" | "todos";
/** Arreglos 06/12: el alcance se guarda por perfil, así elegir «Los cuatro» en uno no abre así los otros. */
const claveAlcance = (slug: SlugPerfil | null) => `jarvis:alcance:${slug}`;

function leerAlcanceGuardado(slug: SlugPerfil | null): Alcance {
  // Sin negocio en la pantalla, se miran los cuatro.
  if (!slug) return "todos";
  try {
    return window.sessionStorage.getItem(claveAlcance(slug)) === "todos" ? "todos" : "perfil";
  } catch {
    return "perfil";
  }
}

interface PropsHoja {
  /** null: la pantalla no es de un negocio. */
  slug: SlugPerfil | null;
  nombrePerfil: string;
  /** Hay una por negocio abierto; solo la activa se dibuja. */
  activa: boolean;
  lugar: LugarJarvis;
  enfocarAlMontar: boolean;
  /** El objeto que mandó el botón que abrió; si no, sale de la dirección. */
  objetoPedido: ObjetoJarvis | null;
  alVerFicha: () => void;
  ruta: string;
  pedido: { texto: string; n: number } | null;
  /** 25/12: avisa que el pedido ya está en la caja (acuse del traspaso). */
  alRecibirPedido: (texto: string) => void;
  datosParte: DatosParte | null;
  alCerrar: () => void;
  alLeerParte: () => void;
  alCambiarPendiente: (p: Propuesta) => void;
}

/** Lo que viaja a Jarvis. La charla guardada lleva solo los nombres de los adjuntos, nunca su contenido. */
function mensajeCompleto(escrito: string, adjuntos: AdjuntoListo[]): string {
  return [escrito.trim() || "Mirá lo que te adjunto.", adjuntos.length > 0 ? `(Adjuntos: ${adjuntos.map((a) => a.nombre).join(", ")})` : ""].filter(Boolean).join("\n");
}

/**
 * Cuánto falta bajar para ver el final de un mensaje. Angosto, lo que se desplaza es el cuerpo entero y la caja de
 * escribir queda pegada abajo, encima de la charla: cuenta hasta donde empieza la caja, no hasta el borde.
 */
function loQueFalta(e: HTMLElement): { zona: Element; falta: number } | null {
  const pie = e.closest(".jv-modo-principal")?.querySelector(".jv-modo-pie");
  const zona = [e.closest(".jv-modo-scroll"), e.closest(".jv-modo-cuerpo")].find((z) => z && z.scrollHeight > z.clientHeight + 1);
  if (!zona) return null;
  const hasta = Math.min(zona.getBoundingClientRect().bottom, pie?.getBoundingClientRect().top ?? Infinity);
  return { zona, falta: e.getBoundingClientRect().bottom + 12 - hasta };
}

function verFinal(e: HTMLElement | null, behavior: ScrollBehavior) {
  const r = e && loQueFalta(e);
  if (r && r.falta > 0) r.zona.scrollBy({ top: r.falta, behavior });
}

/** Web Speech API (sin servicios pagos): solo si el navegador la trae. */
type Reconocedor = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: any) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
};
function crearReconocedor(): Reconocedor | null {
  if (typeof window === "undefined") return null;
  const C = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
  return C ? (new C() as Reconocedor) : null;
}

/**
 * Modo Jarvis (vuelta 6): pantalla inmersiva de vidrio sobre el panel desenfocado. Arriba, el orbe vivo y el
 * estado; a la izquierda, el estado del día en bento de colores con gráficos y la charla (respuesta que se
 * escribe en vivo, tarjetas con gráficos y personas, dictado con onda y lectura en voz alta opcional); a la
 * derecha, acciones neumórficas, lo que espera tu OK en tarjetas de vidrio y lo que confirmaste hoy.
 * Todo lo que cambia algo pasa por «¿Lo hago?». Ctrl/Cmd+J abre y cierra; Esc cierra; el foco vuelve.
 */
export function JarvisHoja({ slug, nombrePerfil, activa, lugar, enfocarAlMontar, objetoPedido, alVerFicha, ruta, pedido, alRecibirPedido, datosParte, alCerrar, alLeerParte, alCambiarPendiente }: PropsHoja) {
  const [mensajes, setMensajes] = useState<MensajeJarvis[]>([]);
  const [nuevo, setNuevo] = useState<number | null>(null);
  const [escribiendo, setEscribiendo] = useState(false);
  const [texto, setTexto] = useState("");
  const [pensando, setPensando] = useState(false);
  /** Lo que va escribiendo mientras contesta (26/12). */
  const [enVivo, setEnVivo] = useState<EnVivo | null>(null);
  /** El último envío, entero y solo en memoria: «Detener» usa su turno y «Probar de nuevo» lo manda igual. */
  const enviado = useRef<{ turnoId?: string; charlaId?: string; limpio: string; cuerpo: string } | null>(null);
  const [deteniendo, setDeteniendo] = useState(false);
  const [avisoDetener, setAvisoDetener] = useState<string | null>(null);
  const [listo, setListo] = useState(false);
  const [vozOk, setVozOk] = useState(false);
  const [escuchando, setEscuchando] = useState(false);
  const [leerVoz, setLeerVoz] = useState(false);
  const [puedeLeer, setPuedeLeer] = useState(false);
  const [hablando, setHablando] = useState(false);
  const [todosHechos, setTodosHechos] = useState<HechoJarvis[]>([]);
  const [tablero, setTablero] = useState<TableroJarvis | null>(null);
  const [errorTablero, setErrorTablero] = useState(false);
  // 05/12 · Jarvis único: «Este perfil» o «Los cuatro perfiles» (el servidor lo vuelve a comprobar).
  const [alcance, setAlcance] = useState<Alcance>("perfil");
  const [adjuntos, setAdjuntos] = useState<AdjuntoListo[]>([]);
  const [leyendo, setLeyendo] = useState(false);
  const [avisoAdjunto, setAvisoAdjunto] = useState<string | null>(null);
  const [avisoAlcance, setAvisoAlcance] = useState<string | null>(null);
  const archivo = useRef<HTMLInputElement>(null);
  const ultimo = useRef<HTMLDivElement>(null);
  const entrada = useRef<HTMLTextAreaElement>(null);
  const reconocedor = useRef<Reconocedor | null>(null);
  /** Encima de la pantalla es un diálogo; al costado no bloquea nada. */
  const modal = esModal(lugar);
  const dialogoRef = useDialogo<HTMLDivElement>(modal && activa, alCerrar);
  // Al costado, ir a otra pantalla no cierra: se sigue trabajando con Jarvis al lado.
  const alIr = () => {
    if (modal) alCerrar();
  };
  // `claveCharla(slug!, …)`: sin negocio el alcance es siempre «todos», que no mira el perfil.
  const [sinObjeto, setSinObjeto] = useState<string | null>(null);
  const abierto = objetoPedido ?? objetoDeRuta(ruta);
  const objeto = abierto && abierto.id !== sinObjeto ? abierto : null;
  /** Lo que se le manda al servidor: con el objeto sacado, tampoco va adentro de la dirección. */
  const rutaEnviada = abierto && !objeto ? rutaSinObjeto(ruta, abierto.id) : ruta;

  // El nombre de lo abierto lo lee el servidor. Mientras llega, o si no se pudo, dice «esta campaña».
  const [nombreObjeto, setNombreObjeto] = useState<{ id: string; nombre: string } | null>(null);
  const [tipoObjeto, idObjeto] = [objeto?.tipo, objeto?.id];
  useEffect(() => {
    if (!activa || !tipoObjeto || !idObjeto) return;
    const corte = new AbortController();
    const q = new URLSearchParams({ tipo: tipoObjeto, id: idObjeto, ...(slug ? { perfil: slug } : {}) });
    fetch(`/api/jarvis/mirando?${q}`, { cache: "no-store", signal: corte.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => typeof d?.nombre === "string" && setNombreObjeto({ id: idObjeto, nombre: d.nombre }))
      .catch(() => {});
    return () => corte.abort();
  }, [activa, tipoObjeto, idObjeto, slug]);
  const mirando = objeto ? (nombreObjeto?.id === objeto.id ? `${NOMBRE_TIPO[objeto.tipo]} ${nombreObjeto.nombre}` : NOMBRE_OBJETO[objeto.tipo]) : null;

  const sinRed = useSinRed();
  const { pantalla } = pantallaDeRuta(ruta);
  const sugerencias = sugerenciasDe(pantalla, nombrePerfil);
  const acciones = todasLasAcciones(pantalla);
  const hrefChats = !slug ? "/conversaciones" : slug === "juridico" ? "/inbox" : `/panel/${slug}/chats`;
  const hechos = useMemo(() => hechosDeHoy(todosHechos, new Date()), [todosHechos]);
  const parte = datosParte?.parte ?? null;
  const pendientes = datosParte?.pendientes ?? [];

  const estadoOrbe: EstadoOrbe = escuchando ? "escuchando" : enVivo?.texto ? "hablando" : pensando ? "pensando" : hablando || escribiendo ? "hablando" : "reposo";
  const quien = alcance === "todos" ? ETIQUETA_ALCANCE.todos.toLowerCase() : nombrePerfil;
  const textoEstado = sinRed ? "Sin conexión" : escuchando ? "Te escucho…" : enVivo?.texto ? "Escribiendo…" : pensando ? "Pensando…" : hablando ? "Hablando…" : pendientes.length > 0 ? `${pendientes.length === 1 ? "Una cosa espera" : `${pendientes.length} cosas esperan`} tu OK` : `Listo · ${quien}`;

  useEffect(() => {
    // 06/12: la charla se guarda por perfil y alcance: lo de «Los cuatro perfiles» no vuelve en «Este perfil».
    const alcanceGuardado = leerAlcanceGuardado(slug);
    setMensajes(leerCharla(claveCharla(slug!, alcanceGuardado)));
    setTodosHechos(leerHechos(slug ?? "todos"));
    setVozOk(crearReconocedor() !== null);
    setPuedeLeer(vozDisponible());
    setLeerVoz(leerVozActiva());
    setAlcance(alcanceGuardado);
    setListo(true);
    if (parte) {
      if (slug) guardarParteCerrado(slug, parte.dia);
      alLeerParte();
    }
    if (enfocarAlMontar) window.setTimeout(() => entrada.current?.focus(), 80);
    return () => callar();
    // Solo al abrir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  // Al volver a este negocio se relee la charla: la de «Los cuatro» la comparten.
  const estuvoActiva = useRef(activa);
  useEffect(() => {
    if (activa && !estuvoActiva.current) setMensajes(leerCharla(claveCharla(slug!, alcance)));
    estuvoActiva.current = activa;
  }, [activa, slug, alcance]);

  // Tablero de la semana (gráficos): 2 minutos en la sesión.
  useEffect(() => {
    if (!slug) return;
    let vivo = true;
    const clave = `tablero:${slug}`;
    const guardado = leerCacheSesion(clave, Date.now(), 2 * 60_000) as TableroJarvis | null;
    if (guardado) {
      setTablero(guardado);
      return;
    }
    fetch(`/api/jarvis/tablero?perfil=${slug}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("tablero"))))
      .then((d: TableroJarvis) => {
        if (!vivo) return;
        guardarCacheSesion(clave, d, Date.now());
        setTablero(d);
      })
      .catch(() => vivo && setErrorTablero(true));
    return () => {
      vivo = false;
    };
  }, [slug]);

  useEffect(() => {
    if (listo) guardarCharla(claveCharla(slug!, alcance), mensajes);
  }, [mensajes, listo, slug, alcance]);

  useEffect(() => {
    if (pedido?.texto) {
      setTexto(pedido.texto);
      window.setTimeout(() => entrada.current?.focus(), 60);
    }
  }, [pedido]);
  // 25/12: el acuse del traspaso sale recién cuando el pedido se ve en la caja.
  useEffect(() => {
    if (pedido?.texto && texto === pedido.texto) alRecibirPedido(texto);
  }, [pedido, texto, alRecibirPedido]);

  // Acompaña lo que se escribe y la respuesta. Si la persona sube a leer, no se la baja hasta que vuelva al final.
  const acompanar = useRef(true);
  useEffect(() => {
    if ((mensajes.length === 0 && !pensando) || !acompanar.current) return;
    verFinal(ultimo.current, window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");
  }, [mensajes, pensando]);
  const altura = useRef(0);
  const alDesplazar = (e: React.UIEvent<HTMLDivElement>) => {
    const { scrollTop } = e.currentTarget;
    if ((ultimo.current ? loQueFalta(ultimo.current)?.falta ?? 0 : 0) < 80) acompanar.current = true;
    else if (scrollTop < altura.current) acompanar.current = false;
    altura.current = scrollTop;
  };
  useEffect(() => {
    if (enVivo && acompanar.current) verFinal(ultimo.current, "auto");
  }, [enVivo]);

  const anotar = useCallback(
    (p: Propuesta) => {
      if (p.estado !== "ejecutada" && p.estado !== "error") return;
      const h: HechoJarvis = { id: p.id, titulo: p.titulo, detalle: textoResultado(p) ?? "", estado: p.estado, hora: new Date().toISOString() };
      setTodosHechos((l) => {
        const nueva = agregarHecho(l, h);
        guardarHechos(slug ?? "todos", nueva);
        return nueva;
      });
    },
    [slug]
  );
  const cambiarPendiente = (p: Propuesta) => {
    anotar(p);
    alCambiarPendiente(p);
  };

  const enviar = useCallback(
    async (contenido: string, seguir?: NonNullable<MensajeJarvis["pendiente"]>["seguir"]) => {
      if ((!contenido.trim() && adjuntos.length === 0) || pensando || leyendo) return;
      const limpio = mensajeCompleto(contenido, adjuntos);
      if (avisoTextoLargo(limpio, MAX_MENSAJE_JARVIS)) return;
      callar();
      const historial: MensajeJarvis[] = [...mensajes.map((m) => (seguir && m.pendiente ? { ...m, pendiente: undefined } : m)), { rol: "usuario", texto: limpio }];
      const envio = cuerpoAdjuntos(adjuntos);
      const ids = idsDelEnvio(mensajes, seguir);
      setMensajes(historial);
      setTexto((t) => cajaTrasEnviar(t, contenido));
      setAdjuntos([]);
      setAvisoAdjunto(null);
      enviado.current = {
        ...ids,
        limpio,
        cuerpo: JSON.stringify({
          alcance,
          ...(slug ? { perfil: slug } : {}),
          ruta: rutaEnviada,
          objeto,
          mensajes: historial.filter((m) => !m.error).map((m) => ({ rol: m.rol === "jarvis" ? "asistente" : "usuario", texto: m.texto })),
          ...envio,
          restricciones: limitesDe(mensajes),
          ...(seguir ? { seguir } : {}),
          ...ids,
          ultimaAccionId: hechos[0]?.id,
          // 11/12 (ORDENES 19): interruptor «Usar Claude» (mismo que en /asistente).
          motor: motorParaEnviar("jarvis") ?? { usar: "gemini" },
          ...baratoParaEnviar(),
        }),
      };
      await mandar();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mensajes, pensando, leyendo, adjuntos, alcance, slug, rutaEnviada, objeto, leerVoz, hechos]
  );

  /** Manda lo que está en `enviado`: la primera vez y en «Probar de nuevo», con el mismo turno. */
  async function mandar() {
    const envio = enviado.current;
    if (!envio) return;
    setPensando(true);
    setAvisoDetener(null);
    acompanar.current = true;
    let quedoEn: string | undefined;
    // Hasta que haya una respuesta firme, la misma pregunta se puede volver a mandar sin que corra dos veces.
    let sinRespuesta = true;
    try {
      const res = await fetch("/api/jarvis/mensaje", { method: "POST", headers: { "Content-Type": "application/json", Accept: ACEPTA_PARTES }, body: envio.cuerpo }).catch(() => {
        throw new Error(SE_CORTO);
      });
      const { ok, status, data, vivo } = await leerRespuesta(res, setEnVivo);
      quedoEn = vivo?.charlaId;
      sinRespuesta = status === 0 || data?.code === "en_curso";
      if (status === 404 && envio.charlaId && data?.code !== "objeto") {
        // Se archivó en otra pestaña: el próximo envío empieza una charla nueva, con lo que ya se ve acá.
        setMensajes((m) => m.map((x) => ({ ...x, charlaId: undefined })));
        throw new Error("Esa charla ya no está disponible. Mandalo de nuevo y sigo en una nueva.");
      }
      if (!ok) throw new Error(data?.error ?? "No pude responder.");
      const descartados = Number(data?.adjuntosDescartados) || 0;
      const textoRespuesta =
        descartados > 0 ? `${data.texto}\n\n(${descartados === 1 ? "Un adjunto no llegó" : `${descartados} adjuntos no llegaron`}: entre imágenes y PDF el máximo es 3 MB por mensaje. Mandalos en otro mensaje.)` : data.texto;
      const conAviso = data.avisoCharla ? `${textoRespuesta}\n\n(${data.avisoCharla})` : textoRespuesta;
      const respuesta: MensajeJarvis = { rol: "jarvis", texto: conAviso, propuestas: data.propuestas ?? [], enlaces: data.enlaces ?? [], borradores: data.borradores ?? [], tarjetas: data.tarjetas ?? [], ...lecturaDePedido(data, envio.limpio), ...(data.charlaId ? { charlaId: data.charlaId } : {}) };
      // Si ya se vio escribirse, no se escribe otra vez.
      const animar = !vivo?.texto;
      setMensajes((m) => {
        setNuevo(animar ? m.length : null);
        return [...m, respuesta];
      });
      setEscribiendo(animar);
      if (leerVoz) hablar(String(data.texto ?? ""), () => setHablando(true), () => setHablando(false));
    } catch (e) {
      setMensajes((m) => [...m, { rol: "jarvis", texto: (e as Error).message, error: true, ...(quedoEn ? { charlaId: quedoEn } : {}), ...(sinRespuesta && envio.turnoId ? { reintentar: envio.turnoId } : {}) }]);
    } finally {
      setPensando(false);
      setDeteniendo(false);
      setEnVivo(null);
    }
  }

  function reintentar() {
    if (pensando) return;
    // El aviso del corte se va: si vuelve a fallar, aparece otro.
    setMensajes((m) => m.filter((x) => !x.reintentar));
    void mandar();
  }

  async function detener() {
    const turnoId = enviado.current?.turnoId;
    if (!turnoId || deteniendo) return;
    setDeteniendo(true);
    setAvisoDetener(null);
    // La respuesta cortada llega por el mismo camino: acá solo se avisa.
    const r = await fetch("/api/jarvis/detener", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ turnoId, alcance, ...(slug ? { perfil: slug } : {}), ruta: rutaEnviada }) }).catch(() => null);
    if (!r?.ok) {
      setDeteniendo(false);
      setAvisoDetener("No pude detenerlo. Probá de nuevo.");
    }
  }

  function cambiarAlcance(a: Alcance) {
    if (a === alcance) return;
    setAlcance(a);
    try {
      window.sessionStorage.setItem(claveAlcance(slug), a);
    } catch {
      /* sin almacenamiento: queda solo en esta charla */
    }
    // 06/12: cada alcance tiene su propia charla. Al cambiar se abre la del otro alcance y lo de antes no
    // viaja como historial (así «Este perfil» nunca recibe lo que se contestó mirando los cuatro).
    setMensajes(leerCharla(claveCharla(slug!, a)));
    setNuevo(null);
    setAvisoAlcance(a === "todos" ? "Ahora miro los cuatro perfiles. Esta charla es aparte de la de este perfil." : `Ahora miro solo ${nombrePerfil}. Esta charla es aparte de la de los cuatro perfiles.`);
  }

  async function sumarArchivos(lista: FileList | null) {
    if (!lista || lista.length === 0) return;
    setLeyendo(true);
    setAvisoAdjunto(null);
    let actuales = adjuntos;
    for (const f of Array.from(lista)) {
      const r = await prepararAdjunto(f, actuales);
      if (r.ok) actuales = [...actuales, r.adjunto];
      else setAvisoAdjunto(r.aviso);
    }
    setAdjuntos(actuales);
    setLeyendo(false);
    if (archivo.current) archivo.current.value = "";
    entrada.current?.focus();
  }

  const cambiarPropuesta = (i: number, p: Propuesta) => {
    anotar(p);
    setMensajes((ms) => ms.map((m, k) => (k === i ? { ...m, propuestas: (m.propuestas ?? []).map((x) => (x.id === p.id ? p : x)) } : m)));
  };


  function alternarVoz() {
    if (escuchando) {
      reconocedor.current?.stop();
      return;
    }
    const r = crearReconocedor();
    if (!r) return;
    callar();
    reconocedor.current = r;
    r.lang = "es-AR";
    r.interimResults = true;
    r.continuous = false;
    const base = texto ? `${texto} ` : "";
    r.onresult = (e: any) => {
      let dicho = "";
      for (let i = 0; i < e.results.length; i++) dicho += e.results[i][0].transcript;
      setTexto(`${base}${dicho}`.trimStart());
    };
    r.onend = () => setEscuchando(false);
    r.onerror = () => setEscuchando(false);
    try {
      r.start();
      setEscuchando(true);
    } catch {
      setEscuchando(false);
    }
  }

  function alternarLectura() {
    const v = !leerVoz;
    setLeerVoz(v);
    guardarVozActiva(v);
    if (!v) {
      callar();
      setHablando(false);
    }
  }

  const limites = limitesDe(mensajes);
  const avisoLargo = avisoTextoLargo(mensajeCompleto(texto, adjuntos), MAX_MENSAJE_JARVIS);
  const hayParaDecidir = (parte?.decisiones.length ?? 0) > 0 || pendientes.length > 0;

  if (!activa) return null;
  return (
    <>
      {modal && <div data-no-inerte="" className="jv-velo2" aria-hidden="true" onClick={alCerrar} />}
      <div
        ref={dialogoRef}
        role={modal ? "dialog" : "complementary"}
        aria-modal={modal || undefined}
        aria-labelledby="jv-modo-titulo"
        tabIndex={-1}
        data-asistente=""
        className="jv-modo jv-aparato"
        // Como diálogo, Esc lo maneja useDialogo; al costado, solo con el foco adentro.
        onKeyDown={(e) => {
          if (!modal && e.key === "Escape" && !e.defaultPrevented) alCerrar();
        }}
      >
        {lugar === "entera" && (
          <button type="button" className="jv-ctrl jv-volver" onClick={alCerrar}>
            <span aria-hidden="true">←</span> {pantalla === "otra" ? "Volver" : `Volver a ${NOMBRE_PANTALLA[pantalla]}`}
          </button>
        )}
        <header className="jv-modo-cabeza ja-nogal">
          <Lente estado={sinRed ? "sin_conexion" : estadoOrbe !== "reposo" ? "leyendo" : pendientes.length > 0 ? "espera_ok" : "lista"} className="jv-modo-orbe" />
          <div className="jv-modo-id">
            <Cartel como="h2" id="jv-modo-titulo" texto="*Jarvis*" className="jv-modo-nombre" />
            <p className="jv-modo-estado" role="status" aria-live="polite">
              <span className={`jv-modo-luz jv-modo-luz-${estadoOrbe}`} aria-hidden="true" />
              {textoEstado}
            </p>
          </div>
          <div className="jv-modo-botones">
            {lugar === "ficha" && (
              <button type="button" className="jv-ctrl" onClick={alVerFicha}>
                Ver ficha
              </button>
            )}
            {puedeLeer && (
              <button type="button" className="jv-ctrl" aria-pressed={leerVoz} onClick={alternarLectura} title="Leer las respuestas en voz alta">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M4 10v4h3l5 4V6L7 10H4Z" />
                  {leerVoz ? <path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" /> : <path d="m17 10 4 4M21 10l-4 4" />}
                </svg>
                <span className="jv-ctrl-texto">{leerVoz ? "Voz encendida" : "Voz apagada"}</span>
              </button>
            )}
            {mensajes.length > 0 && (
              <button type="button" className="jv-ctrl" onClick={() => setMensajes([])}>
                <Icono nombre="mas" className="h-4 w-4" />
                <span className="jv-ctrl-texto">Charla nueva</span>
              </button>
            )}
            <button type="button" className="jv-ctrl jv-ctrl-cerrar" onClick={alCerrar} aria-label="Cerrar Jarvis" aria-keyshortcuts="Escape">
              <Icono nombre="cerrar" className="h-4 w-4" />
              <kbd className="jv-kbd" aria-hidden="true">
                Esc
              </kbd>
            </button>
          </div>
        </header>

        {slug && (
        <fieldset className="jv-alcance">
          <legend className="jv-alcance-titulo">Qué mira Jarvis</legend>
          <div className="jv-alcance-opciones">
            {(["perfil", "todos"] as const).map((a) => (
              <label key={a} className="jv-alcance-opcion" data-activa={alcance === a ? "1" : undefined}>
                <input type="radio" name="jv-alcance" value={a} checked={alcance === a} disabled={pensando} onChange={() => cambiarAlcance(a)} className="jv-alcance-radio" />
                <span className="jv-alcance-nombre">{a === "perfil" ? nombrePerfil : ETIQUETA_ALCANCE.todos}</span>
                <span className="jv-alcance-ayuda">{AYUDA_ALCANCE[a]}</span>
              </label>
            ))}
          </div>
          <p className="jv-nota-chica" role="status" aria-live="polite">
            {avisoAlcance ?? ""}
          </p>
        </fieldset>
        )}

        <div className="jv-modo-cuerpo" onScroll={alDesplazar}>
          <div className="jv-modo-principal">
            <div className="jv-modo-scroll" onScroll={alDesplazar}>
              {alcance === "perfil" && slug ? (
                <JvBento parte={parte} tablero={tablero} errorTablero={errorTablero} hrefEsperan={enlaceEsperan(slug)} perfilNombre={nombrePerfil} />
              ) : (
                // 06/12: en «Los cuatro perfiles» no se muestra el estado de un solo perfil (cada rubro separado).
                <p className="jv-nota-chica">El estado del día es de cada perfil. Para verlo, {slug ? `elegí «${nombrePerfil}»` : "entrá a un negocio"}.</p>
              )}

              <section className="jv-charla" aria-labelledby="jv-charla-t">
                <h3 id="jv-charla-t" className="jv-sec-titulo">
                  Charla
                </h3>
                <div role="log" aria-live="polite" aria-label="Conversación con Jarvis" className="jv-charla-lista">
                  {mensajes.length === 0 && <Cartel texto="Preguntame lo que quieras o pedime algo. Antes de cambiar cualquier cosa te pregunto *«¿Lo hago?»*" className="jv-charla-vacia" retrasoMs={500} />}
                  {mensajes.map((m, i) => (
                    <div key={i} className={m.rol === "usuario" ? "jv-fila jv-fila-yo" : "jv-fila"} ref={i === mensajes.length - 1 ? ultimo : undefined}>
                      {m.rol === "jarvis" && <span className="jv-fila-avatar" aria-hidden="true" />}
                      <div className={m.rol === "usuario" ? "jv-burbuja jv-burbuja-yo" : m.error ? "jv-burbuja jv-burbuja-error" : "jv-burbuja jv-burbuja-jarvis"}>
                        {m.rol === "jarvis" && !m.error ? (
                          <TextoVivo texto={m.texto} animar={nuevo === i} alTerminar={() => nuevo === i && setEscribiendo(false)} />
                        ) : (
                          <p className="jv-burbuja-texto">{m.texto}</p>
                        )}
                        {(m.tarjetas ?? []).map((t, k) => (
                          <TarjetaResultado key={k} t={t} alIr={alIr} />
                        ))}
                        {(m.borradores ?? []).map((b, k) => (
                          <JvBorrador key={k} b={b} hrefDefecto={hrefChats} alIr={alIr} />
                        ))}
                        {(m.propuestas ?? []).length > 0 && (
                          <div className="jv-vidrio-escena jv-vidrio-escena-chica">
                            <span className="jv-circ jv-circ-1" aria-hidden="true" />
                            <span className="jv-circ jv-circ-2" aria-hidden="true" />
                            {(m.propuestas ?? []).map((p) => (
                              <JvConfirmar key={p.id} p={p} alCambiar={(np) => cambiarPropuesta(i, np)} />
                            ))}
                          </div>
                        )}
                        {m.reintentar && m.reintentar === enviado.current?.turnoId && (
                          <div className="jv-fila-botones">
                            <button type="button" className="jv-boton" disabled={pensando} onClick={reintentar}>
                              Probar de nuevo
                            </button>
                          </div>
                        )}
                        {m.pendiente && (
                          <div className="jv-fila-botones">
                            <button type="button" className="jv-boton" disabled={pensando} onClick={() => enviar(m.pendiente!.texto, m.pendiente!.seguir)}>
                              Seguir con este pedido
                            </button>
                          </div>
                        )}
                        {(m.enlaces ?? []).length > 0 && (
                          <div className="jv-fila-botones">
                            {m.enlaces!.map((e) => (
                              <Link prefetch={false} key={e.href} href={e.href} onClick={alIr} className="jv-boton">
                                {e.texto}
                                <Icono nombre="flecha" className="h-3.5 w-3.5" />
                              </Link>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                  {pensando && enVivo?.texto && (
                    // Oculto para lectores de pantalla: la respuesta se lee entera cuando termina.
                    <div className="jv-fila" ref={ultimo} aria-hidden="true" data-parte="en-vivo">
                      <span className="jv-fila-avatar" />
                      <div className="jv-burbuja jv-burbuja-jarvis">
                        <p className="jv-burbuja-texto">
                          {enVivo.texto}
                          <span className="jv-cursor" />
                        </p>
                      </div>
                    </div>
                  )}
                  {pensando && !enVivo?.texto && (
                    <div className="jv-pensando2" ref={ultimo}>
                      <span className="jv-pensando-ondas" aria-hidden="true">
                        <i />
                        <i />
                        <i />
                        <i />
                        <i />
                      </span>
                      {enVivo?.paso ?? "Jarvis está pensando"}
                    </div>
                  )}
                </div>
              </section>
            </div>

            <footer className="jv-modo-pie">
              <div className="jv-sugerencias" role="group" aria-label="Preguntas para esta pantalla">
                {sugerencias.map((s) => (
                  <button key={s.etiqueta} type="button" className="jv-chip" disabled={pensando} onClick={() => enviar(s.pedido)}>
                    {s.etiqueta}
                  </button>
                ))}
              </div>
              {(adjuntos.length > 0 || avisoAdjunto || leyendo) && (
                <div className="jv-adjuntos" aria-live="polite">
                  {adjuntos.length > 0 && (
                    <ul className="jv-adjuntos-lista" aria-label="Archivos adjuntos para el próximo mensaje">
                      {adjuntos.map((a) => (
                        <li key={a.id} className="jv-chip jv-adjunto">
                          <span className="jv-adjunto-tipo">{a.tipo === "planilla" ? "Planilla" : a.tipo === "pdf" ? "PDF" : "Imagen"}</span>
                          <span className="jv-adjunto-nombre">{a.nombre}</span>
                          <button type="button" className="jv-adjunto-quitar" onClick={() => setAdjuntos((l) => l.filter((x) => x.id !== a.id))} aria-label={`Quitar ${a.nombre}`}>
                            <Icono nombre="cerrar" className="h-3.5 w-3.5" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {leyendo && <p className="jv-nota-chica" role="status">Leyendo el archivo…</p>}
                  {avisoAdjunto && (
                    <p className="jv-nota-chica jv-adjunto-aviso" role="alert">
                      {avisoAdjunto}
                    </p>
                  )}
                  {adjuntos.some((a) => a.tipo === "planilla") && (
                    <p className="jv-nota-chica">De las planillas Jarvis ve cuántas filas hay, conteos por categoría y 20 filas de ejemplo: teléfonos recortados, solo el nombre con inicial; apellidos, documentos, domicilios, correos y textos libres ocultos. Nada se guarda.</p>
                  )}
                </div>
              )}
              <LimitesVigentes limites={limites} className="jv-nota-chica" />
              {avisoDetener && (
                <p role="alert" className="jv-nota-chica jv-adjunto-aviso">
                  {avisoDetener}
                </p>
              )}
              {avisoLargo && (
                <p id="jarvis-largo" role="status" className="jv-nota-chica jv-adjunto-aviso">
                  {avisoLargo}
                </p>
              )}
              <div className="jv-linea">
              <p className="jv-mirando">
                <span>
                  Mirando: {alcance === "todos" ? ETIQUETA_ALCANCE.todos : nombrePerfil}
                  {mirando ? ` · ${mirando}` : ""}
                </span>
                {objeto && (
                  <button type="button" className="jv-mirando-quitar" onClick={() => setSinObjeto(objeto.id)} aria-label={`Dejar de mirar ${mirando}`}>
                    <Icono nombre="cerrar" className="h-3.5 w-3.5" />
                  </button>
                )}
              </p>
              <details className="jv-opciones">
                <summary>Opciones</summary>
                <div>
                  <InterruptorClaude ambito="jarvis" compacto sencillo />
                  <InterruptorBarato compacto sencillo />
                </div>
              </details>
              </div>
              <form
                className={escuchando ? "jv-form2 jv-form2-escucha" : "jv-form2"}
                onSubmit={(e) => {
                  e.preventDefault();
                  enviar(texto);
                }}
              >
                <label htmlFor="jarvis-texto" className="sr-only">
                  Pedido para Jarvis
                </label>
                <textarea
                  id="jarvis-texto"
                  ref={entrada}
                  rows={1}
                  value={texto}
                  onChange={(e) => setTexto(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      enviar(texto);
                    }
                  }}
                  placeholder={escuchando ? "Te escucho…" : alcance === "todos" ? "Preguntá lo que quieras de los cuatro perfiles" : "Preguntá lo que quieras o pedile algo"}
                  aria-invalid={!!avisoLargo}
                  aria-describedby={avisoLargo ? "jarvis-largo" : undefined}
                  className="jv-texto2"
                />
                <OndaVoz activa={escuchando} />
                <input ref={archivo} id="jarvis-adjuntar" type="file" accept={ACEPTA_ADJUNTOS} multiple className="sr-only" tabIndex={-1} onChange={(e) => sumarArchivos(e.target.files)} />
                <button
                  type="button"
                  className="jv-redondo jv-redondo-clip"
                  onClick={() => archivo.current?.click()}
                  disabled={pensando || leyendo}
                  aria-label="Adjuntar Excel, CSV, imagen o PDF"
                  title="Adjuntar Excel, CSV, imagen o PDF (hasta 3 MB entre imágenes y PDF; no se guarda)"
                >
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="m20.5 11.5-8.3 8.3a5 5 0 0 1-7.1-7.1l8.3-8.3a3.4 3.4 0 0 1 4.8 4.8l-8.3 8.3a1.7 1.7 0 0 1-2.4-2.4l7.6-7.6" />
                  </svg>
                </button>
                {vozOk && (
                  <button type="button" className={escuchando ? "jv-redondo jv-redondo-mic jv-escuchando" : "jv-redondo jv-redondo-mic"} onClick={alternarVoz} aria-pressed={escuchando} aria-label={escuchando ? "Dejar de dictar" : "Dictar por voz"}>
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                      <rect x="9" y="3" width="6" height="11" rx="3" />
                      <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" />
                    </svg>
                  </button>
                )}
                {pensando && enviado.current?.turnoId && (
                  <button type="button" className="jv-boton jv-boton-chico" onClick={detener} aria-disabled={deteniendo}>
                    {deteniendo ? "Deteniendo…" : "Detener"}
                  </button>
                )}
                <button type="submit" className="jv-redondo jv-redondo-enviar" disabled={pensando || leyendo || !!avisoLargo || (!texto.trim() && adjuntos.length === 0)} aria-label="Enviar">
                  <Icono nombre="enviar" className="h-4 w-4" />
                </button>
              </form>
            </footer>
          </div>

          <aside className="jv-modo-lado" aria-label="Acciones, propuestas e historial">
            <section aria-labelledby="jv-hacer-t" className="jv-lado-sec">
              <h3 id="jv-hacer-t" className="jv-sec-titulo">
                Hacer ahora <span>te pregunto antes</span>
              </h3>
              <BotonesNeumorficos acciones={acciones} deshabilitado={pensando} alElegir={(a) => enviar(a.pedido)} />
            </section>

            <section aria-labelledby="jv-ok-t" className="jv-lado-sec">
              <h3 id="jv-ok-t" className="jv-sec-titulo">
                Esperan tu OK {hayParaDecidir && <b className="jv-cuenta">{(parte?.decisiones.length ?? 0) + pendientes.length}</b>}
              </h3>
              <div className="jv-vidrio-escena">
                <span className="jv-circ jv-circ-1" aria-hidden="true" />
                <span className="jv-circ jv-circ-2" aria-hidden="true" />
                <span className="jv-circ jv-circ-3" aria-hidden="true" />
                {!hayParaDecidir && (
                  <div className="jv-vidrio">
                    {/* 25/12: «todo al día» solo con el parte leído entero. */}
                    <p className="jv-vidrio-titulo">{!datosParte ? "Sin datos todavía" : datosParte.sinLeer?.length ? "No pude leer todo" : "Todo al día"}</p>
                    <p className="jv-vidrio-texto">{!datosParte ? "Todavía no leí el estado del día." : datosParte.sinLeer?.length ? `Falta: ${datosParte.sinLeer.join(", ")}.` : "No hay nada esperando tu decisión."}</p>
                  </div>
                )}
                {(parte?.decisiones ?? []).map((d) => (
                  <div key={d.texto} className="jv-vidrio">
                    <p className="jv-vidrio-titulo">{d.texto}</p>
                    <div className="jv-vidrio-fila">
                      <span className="jv-pregunta">¿Lo hago?</span>
                      {d.accion.tipo === "ir" ? (
                        <Link prefetch={false} href={d.accion.href} onClick={alIr} className="jv-boton jv-boton-chico">
                          {d.boton}
                        </Link>
                      ) : (
                        <button type="button" className="jv-boton jv-boton-chico jv-boton-acento" disabled={pensando} onClick={() => enviar((d.accion as { tipo: "jarvis"; pedido: string }).pedido)}>
                          {d.boton}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                {pendientes.map((p) => (
                  <JvConfirmar key={p.id} p={p} alCambiar={cambiarPendiente} />
                ))}
                {(datosParte?.otrasEnAsistente ?? 0) > 0 && (
                  <p className="jv-nota-chica">
                    Hay más propuestas en{" "}
                    <Link prefetch={false} href="/asistente" onClick={alIr}>
                      Jarvis · los cuatro perfiles
                    </Link>
                    .
                  </p>
                )}
              </div>
            </section>

            <section aria-labelledby="jv-hoy-t" className="jv-lado-sec">
              <h3 id="jv-hoy-t" className="jv-sec-titulo">
                Lo que confirmaste hoy {hechos.length > 0 && <b className="jv-cuenta">{hechos.length}</b>}
              </h3>
              {hechos.length === 0 ? (
                <p className="jv-nota-chica">Cuando confirmes algo con «Sí», queda anotado acá con la hora.</p>
              ) : (
                <ol className="jv-linea-tiempo" aria-label="Historial de hoy">
                  {hechos.map((h) => (
                    <li key={h.id} data-estado={h.estado}>
                      <time dateTime={h.hora}>{horaCorta(h.hora)}</time>
                      <span>
                        <b>{h.titulo}</b>
                        {h.detalle ? <em>{h.detalle}</em> : null}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
              <Link prefetch={false} href="/asistente" onClick={alIr} className="jv-lado-enlace">
                Abrir Jarvis en pantalla completa
                <Icono nombre="flecha" className="h-3.5 w-3.5" />
              </Link>
            </section>
          </aside>
        </div>
      </div>
    </>
  );
}
