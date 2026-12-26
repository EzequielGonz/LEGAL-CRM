"use client";

import { Boton, clasesBoton } from "@/components/premium/boton";
import { AyudaChat } from "@/components/inbox/ayuda-chat";
import { perfilDeArea } from "@/lib/navegacion";
import { useRouter, useSearchParams } from "next/navigation";
import { useDialogo } from "@/components/ui/use-dialogo";
import { EVENTO_ASISTENTE } from "@/lib/asistente/eventos";
import { LIMITE_HILO } from "@/lib/chat-mensajes";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { ventanaDelHilo, type VeredictoVentana } from "@/lib/inbox/ventana-24h";
import type { Area, Message } from "@/lib/supabase/database.types";
import { AreaBadge, PenalBadge, SourceBadge, StatusBadge } from "@/components/ui/badge";
import { datosLegibles, etiquetaPenal } from "@/lib/juridico/marca-penal-vista";
import { borrarBorrador, guardarBorrador, leerBorrador, sigueEnDuda, sumarAlBorrador } from "@/lib/inbox/borrador-chat";
import { mergeAudios, mergePoll, SOLAPE_SONDEO_MS, type AudioUpdate, type DeliveryUpdate } from "@/lib/inbox/estados";
import { useSondeo } from "@/lib/sondeo/use-sondeo";
import { archivosDelMensaje, publicacionesCompartidas } from "@/lib/adjuntos/en-hilo";
import { AudioTexto } from "@/components/inbox/audio-texto";
import { explicarError, lineaError } from "@/lib/envios/explicacion";
import { Pastilla } from "@/components/premium/pastilla";
import { ReabrirConPlantilla } from "@/components/chat/reabrir-con-plantilla";
import { SaludoEnElChat } from "@/components/chat/saludo-en-el-chat";
import { adjuntoDelIntento, firmaDelEnvio, intentoPara, llegoElIntento, type Intento } from "@/lib/chat/envio-unico";
import { leerQuienSigue, type QuienSigue } from "@/lib/chat/quien-sigue";
import { leerPanel, sinPanel } from "@/lib/chats/direccion";
import "@/app/chats-campanas.css";

/** Día legible en hora argentina para el separador del hilo (formato fijo: igual en servidor y navegador). */
function diaDe(iso: string): string {
  const f = new Date(iso).toLocaleDateString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", weekday: "long", day: "numeric", month: "long" });
  return f.charAt(0).toUpperCase() + f.slice(1);
}

export interface ThreadContact {
  id: string;
  full_name: string | null;
  phone: string | null;
  email: string | null;
  area: Area;
  status: string;
  source: string;
  qualification_data: Record<string, unknown>;
}

type ThreadMessage = Message & {
  message_type?: string | null;
  duplicate_of?: string | null;
  delivery_status?: string | null;
  delivery_status_at?: string | null;
  delivery_error?: unknown;
  audio_texto?: string | null;
  audio_texto_estado?: string | null;
  audio_texto_detalle?: string | null;
};

/**
 * Tipos de mensaje con un archivo original: se guarda en el almacenamiento
 * privado y se abre desde acá (con sesión, por un enlace que vence a los
 * pocos minutos). "file" es el documento de Instagram/Facebook.
 */
/** Qué es lo que no es un texto. Lo que no está acá no lleva rótulo: el nombre interno no dice nada. */
const NOMBRE_TIPO: Record<string, string> = {
  audio: "Audio", image: "Foto", video: "Video", document: "Documento", file: "Documento", sticker: "Sticker",
  location: "Ubicación", contacts: "Contacto", reaction: "Reacción", template: "Plantilla", interactive: "Opción elegida",
};

const MEDIA_ACTION: Record<string, string> = {
  audio: "Escuchar audio",
  image: "Ver foto",
  video: "Ver video",
  document: "Abrir documento",
  file: "Abrir documento",
  sticker: "Ver sticker",
};

const CLASE_ENLACE_ARCHIVO =
  "mr-3 inline-flex min-h-11 items-center text-sm font-medium text-[var(--e-oro-texto)] underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]";

/**
 * Cada cuánto se consultan mensajes nuevos mientras la pestaña está visible (11/12 noche, auditoría C8):
 * 5 s con movimiento, 10 s si no hubo nada nuevo en 2 minutos y 20 s después de 10 minutos quieto.
 */
const RITMO_HILO = { baseMs: 5000, quietoMs: 10_000, dormidoMs: 20_000 };

const DELIVERY_LABEL: Record<string, string> = {
  enviado: "Enviado",
  entregado: "Entregado",
  leido: "Leído",
  fallido: "No entregado",
};

const QUIEN_ATIENDE = { asistente: "Atiende el asistente", persona: "Atendés vos" };
/** Debajo de una plantilla enviada desde el panel (`messages.metadata.quien_sigue`). */
const QUIEN_SIGUE: Record<QuienSigue, string> = { persona: "Elegiste: seguís vos", asistente: "Elegiste: sigue el asistente" };

/** Saca `panel` de la dirección sin sumar una entrada al historial; lo demás queda igual. */
function quitarPanel() {
  const { pathname, search, hash } = window.location;
  const actual = `${pathname}${search}${hash}`;
  const limpia = sinPanel(actual);
  if (limpia !== actual) window.history.replaceState(null, "", limpia);
}

export function ConversationThread({
  conversationId,
  aiEnabled,
  contact,
  initialMessages,
  ficha,
  entroPor = null,
  canal = null,
}: {
  /** Canal del chat (whatsapp, instagram, facebook…); null si no se pudo leer. */
  canal?: string | null;
  /** 17/11: por dónde entró el chat: «WhatsApp oficial (Meta) · CIVIL» o «WhatsApp por QR (Wasender) · …». */
  entroPor?: string | null;
  conversationId: string;
  aiEnabled: boolean;
  contact: ThreadContact;
  initialMessages: Message[];
  /** Ficha compartida (la misma que en Prospectos), renderizada en el servidor. */
  ficha?: React.ReactNode;
}) {
  const router = useRouter();
  // 25/12 (rubros separados): el negocio viaja en cada pedido y sale del chat, no del último usado.
  const perfil = perfilDeArea(contact.area);
  const historialInicial = useRef(new Set(initialMessages.map((m) => m.id)));
  const [messages, setMessages] = useState<ThreadMessage[]>(initialMessages as ThreadMessage[]);
  const [aiOn, setAiOn] = useState(aiEnabled);
  // 25/12: si el chat se toma o se devuelve desde la ficha, la página vuelve con el dato nuevo y el hilo lo sigue
  // (`initialMessages` cambia con cada lectura del servidor, aunque quién atiende sea lo mismo).
  useEffect(() => {
    setAiOn(aiEnabled);
  }, [aiEnabled, initialMessages]);
  const [cambiandoIA, setCambiandoIA] = useState(false);
  // 25/12: el sondeo también dice quién atiende (el bot puede derivar y apagarse, u otra persona tomar el chat). Una
  // lectura que salió antes de un cambio hecho acá, o mientras se guarda, no lo pisa.
  const atencion = useRef({ aiOn: aiEnabled, ocupado: false, cambios: 0 });
  // 4/12: en pantallas de menos de 1280 px la ficha se abre encima del chat con un botón.
  // 25/12: como diálogo del panel (foco adentro y de vuelta al botón, Escape y fondo inerte).
  const [fichaAbierta, setFichaAbierta] = useState(false);
  // 25/12: al cerrarla se va `panel` de la dirección: volver con Atrás no la abre y «Derivar» la abre otra vez.
  const cerrarFicha = useCallback(() => {
    setFichaAbierta(false);
    quitarPanel();
  }, []);
  const alEscapar = () => {
    // Con «Reabrir con plantilla» abierto encima, Escape cierra ese diálogo y la ficha queda.
    const encima = panelFicha.current?.querySelector<HTMLDialogElement>("dialog[open]");
    if (encima) encima.close();
    else cerrarFicha();
  };
  const panelFicha = useDialogo<HTMLDivElement>(fichaAbierta, alEscapar, { enfocarPrimero: true });
  useEffect(() => {
    if (!fichaAbierta) return;
    // Desde 1280 px la ficha va al lado del chat: deja de ser un diálogo.
    const ancha = window.matchMedia("(min-width: 1280px)");
    const alEnsanchar = () => ancha.matches && cerrarFicha();
    // Jarvis se abre fuera de la ficha, en el fondo inerte: se cierra la ficha para poder usarlo.
    const alTeclear = (e: KeyboardEvent) => (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "j" && cerrarFicha();
    alEnsanchar();
    ancha.addEventListener("change", alEnsanchar);
    window.addEventListener(EVENTO_ASISTENTE, cerrarFicha);
    window.addEventListener("keydown", alTeclear);
    return () => {
      ancha.removeEventListener("change", alEnsanchar);
      window.removeEventListener(EVENTO_ASISTENTE, cerrarFicha);
      window.removeEventListener("keydown", alTeclear);
    };
  }, [fichaAbierta, cerrarFicha]);
  // 25/12: en el celular la lista desaparece al abrir un chat; el foco pasa a su título. Va antes que abrir la ficha:
  // al cerrarla, vuelve acá. (Volver a la fila lo hace la lista: `use-lugar.ts`.)
  const tituloRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (window.matchMedia("(max-width: 767px)").matches) tituloRef.current?.focus({ preventScroll: true });
  }, [conversationId]);
  // `?panel=ficha|derivar`, según la dirección de ahora: lo que mandó el servidor queda guardado y se repetiría al volver.
  const panel = leerPanel(useSearchParams() ?? {});
  useEffect(() => {
    if (!panel) return;
    // Desde 1280 px ya está a la vista, al lado del chat.
    if (!window.matchMedia("(min-width: 1280px)").matches) setFichaAbierta(true);
    // «derivar» queda hasta cerrar la ficha: puede tardar en llegar y quien lo usa lo necesita (plano 04 · 3.2).
    if (panel === "ficha") quitarPanel();
  }, [panel]);
  const [ahoraMs, setAhoraMs] = useState<number | null>(null);
  useEffect(() => {
    setAhoraMs(Date.now());
    const reloj = setInterval(() => setAhoraMs(Date.now()), 60_000);
    return () => clearInterval(reloj);
  }, []);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  useEffect(() => {
    atencion.current.aiOn = aiOn;
    atencion.current.ocupado = cambiandoIA || sending;
  }, [aiOn, cambiandoIA, sending]);
  /** Quién atiende según lo que se hizo en esta pantalla. */
  const fijarAtencion = (valor: boolean) => {
    atencion.current.cambios++;
    setAiOn(valor);
  };
  const [sendError, setSendError] = useState<string | null>(null);
  // Aviso (no error): el mensaje salió pero no quedó en el historial; no hay que reintentar.
  const [sendAviso, setSendAviso] = useState<string | null>(null);
  const [archivo, setArchivo] = useState<File | null>(null);
  // 24/12 (NAV-8): lo escrito sin enviar se recupera al volver a este chat. Si había quedado de un envío sin confirmar, se avisa.
  // La duda es del texto que se mandó: si se borra o se escribe otro, el aviso se va.
  const [dudoso, setDudoso] = useState<string | null>(null);
  // 25/12: el intento sin confirmar. Mandar lo mismo repite su clave y el servidor no lo manda dos veces.
  const [intento, setIntento] = useState<Intento | null>(null);
  // Vació el cuadro después de ese intento. Si el mensaje ya está en el chat, escribir lo mismo es otro mensaje a
  // propósito; si todavía no se vio llegar, sigue siendo el mismo intento.
  const [vaciado, setVaciado] = useState(false);
  const resuelto = !!intento && vaciado && llegoElIntento(intento, messages);
  const avisoDuda = !sending && !sendError && !resuelto && sigueEnDuda(dudoso, draft);
  // Al volver al chat el archivo ya no está en el cuadro: sin esto, una foto en duda se perdía callada.
  const [adjuntoEnDuda, setAdjuntoEnDuda] = useState<string | null>(null);
  // El servidor no sabe si salió: se puede mandar de nuevo, a propósito, con otra clave.
  const [sinConfirmar, setSinConfirmar] = useState(false);
  useEffect(() => {
    const b = leerBorrador(conversationId);
    if (!b) return;
    const adjunto = b.intento ? adjuntoDelIntento(b.intento) : null;
    setIntento(b.intento ?? null);
    setAdjuntoEnDuda(b.intento?.enDuda ? adjunto : null);
    // Una foto sola nunca tuvo texto: que el cuadro esté vacío no quiere decir que lo haya vaciado.
    setVaciado(!b.texto.trim() && !adjunto);
    setDraft(b.texto);
    setDudoso(b.dudoso);
  }, [conversationId]);
  // 26/12: lo que la tarjeta de Jarvis puede hacer en el hilo. Ninguna de las tres manda nada.
  const saludoRef = useRef<HTMLDivElement>(null);
  const [marcado, setMarcado] = useState<string | null>(null);
  useEffect(() => {
    if (!marcado) return;
    const m = raizRef.current?.querySelector<HTMLElement>(`[data-mensaje="${CSS.escape(marcado)}"]`);
    m?.scrollIntoView({ block: "center" });
    m?.focus({ preventScroll: true });
    const t = setTimeout(() => setMarcado(null), 4000);
    return () => clearTimeout(t);
  }, [marcado]);
  const irAlMensaje = (id: string) => setMarcado(id);
  const verSaludo = () => {
    saludoRef.current?.scrollIntoView({ block: "nearest" });
    saludoRef.current?.focus({ preventScroll: true });
  };
  /** Suma el texto al final de lo que ya había escrito: nunca lo pisa. El campo es de un renglón. */
  const usarTextoDeJarvis = (texto: string) => {
    if (sending) return; // al salir el mensaje el campo se vacía: se perdería
    const junto = sumarAlBorrador(draft, texto);
    setDraft(junto);
    setSinConfirmar(false);
    anotarBorrador(junto, dudoso, intento);
    campoRef.current?.focus();
  };

  function anotarBorrador(texto: string, mandado: string | null, delIntento: Intento | null) {
    setDudoso(mandado);
    setIntento(delIntento);
    guardarBorrador(conversationId, texto, mandado, delIntento);
  }
  const campoRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const lastAtRef = useRef<string | null>(
    initialMessages.length ? initialMessages[initialMessages.length - 1].created_at : null
  );
  const conocidos = useRef(new Set(initialMessages.map((m) => m.id)));

  // Lecturas del lado del servidor (la clave pública ya no lee tablas):
  // se piden los mensajes posteriores al último que se ve en pantalla y el
  // estado de entrega actual de los salientes (Enviado → Entregado → Leído).
  // 25/12: si quedó sin confirmar quién atiende o si todavía se puede escribir, la misma lectura lo trae (y se repite
  // hasta tener la respuesta: sin eso, un chat pasado a QR quedaba trabado hasta recargar).
  const faltaLeerAtencion = useRef(false);
  const faltaLeerVentana = useRef<string | null>(null);
  // 25/12: las lecturas van numeradas; una que llega después de otra más nueva se descarta.
  const lecturas = useRef({ pedidas: 0, aplicada: 0 });
  const [veredicto, setVeredicto] = useState<VeredictoVentana | null>(null);
  // 25/12: sin sesión o con el chat en otro negocio, insistir cada 5 s no cambia nada: se corta y se dice.
  const [cortado, setCortado] = useState<"sin_sesion" | "otro_negocio" | null>(null);
  const traerNuevos = useCallback(async () => {
    const qs = new URLSearchParams({ perfil });
    if (lastAtRef.current) qs.set("after", new Date(Date.parse(lastAtRef.current) - SOLAPE_SONDEO_MS).toISOString());
    qs.set("bot", "1");
    const cambios = atencion.current.cambios;
    // Solo una lectura que salió después de quedar la duda la puede resolver.
    const pedia = faltaLeerAtencion.current;
    const claveVentana = faltaLeerVentana.current;
    if (claveVentana) qs.set("ventana", "1");
    const numero = ++lecturas.current.pedidas;
    try {
      const res = await fetch(`/api/conversations/${conversationId}/messages?${qs}`, { cache: "no-store" });
      if ([401, 403, 404].includes(res.status)) setCortado(res.status === 401 ? "sin_sesion" : "otro_negocio");
      if (!res.ok) return false;
      setCortado(null);
      const data = (await res.json()) as { messages?: ThreadMessage[]; estados?: DeliveryUpdate[]; audios?: AudioUpdate[]; parcial?: boolean; ai_enabled?: boolean; ventana?: { cerrada: boolean; aviso: string | null; porLineaArchivada?: boolean } };
      if (numero < lecturas.current.aplicada) return false;
      lecturas.current.aplicada = numero;
      if (pedia && atencion.current.cambios === cambios && typeof data.ai_enabled === "boolean") {
        faltaLeerAtencion.current = false;
        setAiOn(data.ai_enabled);
        router.refresh();
      } else if (typeof data.ai_enabled === "boolean" && !atencion.current.ocupado && atencion.current.cambios === cambios && atencion.current.aiOn !== data.ai_enabled) {
        setAiOn(data.ai_enabled);
        router.refresh();
      }
      if (claveVentana && typeof data.ventana?.cerrada === "boolean") setVeredicto({ clave: claveVentana, estado: { horas: null, ...data.ventana } });
      const recibidos = data.messages ?? [];
      setMessages((prev) => mergeAudios(mergePoll(prev, recibidos, data.estados ?? []), data.audios ?? []));
      // Conservá el cursor para volver a consultar los cambios con la misma ventana.
      if (!data.parcial && recibidos.length) lastAtRef.current = recibidos[recibidos.length - 1].created_at;
      // Los últimos minutos se piden de nuevo cada vez: hay novedad solo si alguno no estaba.
      const nuevos = recibidos.filter((m) => !conocidos.current.has(m.id));
      for (const m of nuevos) conocidos.current.add(m.id);
      return nuevos.length > 0;
    } catch {
      // sin conexión: se reintenta en el próximo ciclo
      return false;
    }
  }, [conversationId, perfil, router]);

  // Con la pestaña oculta no consulta; al volver, se pone al día una vez (useSondeo).
  const despertarSondeo = useSondeo(traerNuevos, RITMO_HILO, { clave: conversationId, activo: !cortado });

  // 22/11 (lista del 20/11, punto c): antes `scrollIntoView` corría también la página y el
  // encabezado del chat quedaba cortado al abrir. Ahora se baja solo dentro del chat: en la
  // computadora, la lista de mensajes; en el celular, la columna del chat.
  const raizRef = useRef<HTMLDivElement>(null);
  const primeraVez = useRef(true);
  useEffect(() => {
    const fin = bottomRef.current;
    const raiz = raizRef.current;
    if (!fin || !raiz) return;
    let el: HTMLElement | null = fin.parentElement;
    while (el && el !== raiz.parentElement) {
      const oy = getComputedStyle(el).overflowY;
      if ((oy === "auto" || oy === "scroll") && el.scrollHeight > el.clientHeight + 1) break;
      el = el.parentElement;
    }
    if (!el || el === raiz.parentElement) return;
    const quieto = primeraVez.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    primeraVez.current = false;
    const destino = el.scrollHeight;
    el.scrollTo({ top: destino, behavior: quieto ? "auto" : "smooth" });
  }, [messages.length]);

  /** `deNuevo`: ya miró el chat y lo quiere mandar otra vez, aunque el intento anterior haya quedado en duda. */
  async function handleSend(deNuevo = false) {
    if ((!draft.trim() && !archivo) || sending || cambiandoIA || ventana.cerrada) return;
    setSending(true);
    setSendError(null);
    setSendAviso(null);
    setSinConfirmar(false);
    try {
      // Foto, video o PDF (22/10; PDF 01/11): se sube primero al depósito privado.
      let adjunto: { path: string; nombre: string } | null = null;
      if (archivo) {
        const esVideo = archivo.type.startsWith("video/");
        const esPdf = archivo.type === "application/pdf" || archivo.name.toLowerCase().endsWith(".pdf");
        // Imágenes 5 MB (WhatsApp); video y PDF 16 MB (tope del depósito).
        if (archivo.size > (esVideo || esPdf ? 16 : 5) * 1024 * 1024) {
          setSendError(esVideo ? "El video supera 16 MB (límite de WhatsApp)." : esPdf ? "El PDF supera 16 MB: comprimilo o dividilo." : "La foto supera 5 MB (límite de WhatsApp).");
          return;
        }
        const r1 = await fetch(`/api/conversations/${conversationId}/subida`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ nombre: archivo.name, perfil }) });
        const d1 = await r1.json().catch(() => ({}));
        if (!r1.ok) {
          setSendError(d1.error ?? "No se pudo preparar la subida.");
          return;
        }
        // 15/11: el cliente de Supabase se carga solo al subir un archivo (no va en el paquete inicial del chat).
        const { createClient } = await import("@/lib/supabase/client");
        const { error: upErr } = await createClient().storage.from(d1.bucket).uploadToSignedUrl(d1.path, d1.token, archivo);
        if (upErr) {
          setSendError(`No se pudo subir el archivo: ${upErr.message}`);
          return;
        }
        adjunto = { path: d1.path, nombre: archivo.name };
      }
      // Si se sale o se recarga antes de la respuesta, el borrador vuelve con el aviso.
      const dudaPrevia = dudoso;
      const firma = firmaDelEnvio(draft, archivo);
      const yaEnDuda = intento?.firma === firma && !resuelto && !!intento.enDuda;
      const ultimo = messages.reduce((max, m) => (m.created_at > max ? m.created_at : max), "");
      const este: Intento = { ...(ultimo ? { despuesDe: ultimo } : {}), ...intentoPara(deNuevo || resuelto ? null : intento, firma), enDuda: true };
      setVaciado(false);
      setAdjuntoEnDuda(null);
      anotarBorrador(draft, draft, este);
      const res = await fetch(`/api/conversations/${conversationId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: draft, adjunto, perfil, clave: este.clave }),
      });
      const data = await res.json().catch(() => ({}));
      // El mensaje salió por WhatsApp pero no se pudo guardar: se trata como enviado (no reintentar).
      const enviadoSinRegistro = data.code === "enviado_sin_registro";
      if (!res.ok && !enviadoSinRegistro) {
        setSendError(data.error ?? "No se pudo enviar. Revisá la conexión y probá de nuevo; si ya salió, no lo mandes dos veces.");
        const enDuda = data.code === "envio_dudoso";
        setSinConfirmar(enDuda);
        // Rechazado antes de enviar, o por WhatsApp: seguro que no salió por este intento.
        if (data.code === "no_salio" || (res.status < 500 && !enDuda && data.code !== "en_curso")) anotarBorrador(draft, dudaPrevia, { ...este, enDuda: yaEnDuda });
        // 25/12: la ventana se cerró (o el reloj de esta computadora atrasa): queda solo reabrir con plantilla.
        if (data.code === "ventana_cerrada" || data.code === "linea_archivada") {
          setVeredicto({ clave: claveVentana, estado: { cerrada: true, horas: null, aviso: data.aviso ?? data.error, porLineaArchivada: data.code === "linea_archivada" } });
        }
        // El chat se toma antes de enviar: aunque el envío falle, la IA pudo quedar apagada. Se lee cómo quedó.
        if (res.status >= 500) void leerEstadoBot();
        return;
      }
      const aviso = data.aviso ?? (enviadoSinRegistro ? (data.error ?? "El mensaje salió, pero no se pudo guardar en el historial: no lo vuelvas a mandar.") : null);
      if (aviso) setSendAviso(aviso);
      setDraft("");
      setDudoso(null);
      setIntento(null);
      borrarBorrador(conversationId);
      setArchivo(null);
      if (fileRef.current) fileRef.current.value = "";
      // El chat pasa a atención humana antes de enviar el mensaje manual.
      fijarAtencion(false);
      if (aiOn) router.refresh();
      // Sin esperarla: el mensaje ya salió y el editor queda libre para el próximo.
      void traerNuevos();
      // Después de enviar vienen los «Entregado / Leído»: el sondeo vuelve al ritmo rápido.
      despertarSondeo();
    } catch {
      setSendError("No se pudo confirmar el envío. Fijate en el chat si ya salió antes de mandarlo de nuevo.");
      // El servidor pausa la IA antes de enviar: aunque se haya cortado, el chat pudo quedar tomado.
      void leerEstadoBot();
    } finally {
      setSending(false);
    }
  }

  /** Estado real del bot en el servidor (después de un envío o un cambio dudoso), con lo nuevo del chat. */
  function leerEstadoBot() {
    faltaLeerAtencion.current = true;
    return traerNuevos();
  }

  /** Salió una plantilla. `null`: no se sabe si salió ni cómo quedó el chat, se lee el estado real. */
  function trasLaPlantilla(quienSigue: QuienSigue | null) {
    if (quienSigue) fijarAtencion(quienSigue === "asistente");
    else faltaLeerAtencion.current = true;
    void traerNuevos();
    router.refresh();
  }

  async function toggleAi() {
    if (cambiandoIA || sending) return;
    const next = !aiOn;
    setCambiandoIA(true);
    setSendError(null);
    try {
      const res = await fetch(`/api/conversations/${conversationId}/toggle-ai`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // El perfil es el del chat: el último usado puede ser otro (otra pestaña, un enlace directo).
        body: JSON.stringify({ ai_enabled: next, perfil }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setSendError(data.error ?? "No se pudo cambiar quién atiende. Probá de nuevo.");
        if (res.status >= 500) await leerEstadoBot();
        return;
      }
      faltaLeerAtencion.current = false;
      fijarAtencion(next);
      router.refresh();
    } catch {
      // Se cortó la conexión: no se sabe si el servidor llegó a cambiarlo. Se lee el estado real del bot.
      setSendError("No se pudo confirmar quién atiende. Revisá la conexión y probá de nuevo.");
      await leerEstadoBot();
    } finally {
      setCambiandoIA(false);
    }
  }

  const visibles = messages.filter((m) => !m.duplicate_of);
  // 4/12 · auditoría: aviso cuando pasaron más de 24 h del último mensaje de la persona.
  // Se calcula en el navegador (después de montar) para que el servidor y el cliente no difieran por la hora.
  const porLineaOficial = /oficial \(Meta\)/i.test(entroPor ?? "");
  const { ventana, clave: claveVentana, preguntar } = ventanaDelHilo({
    conversationId,
    mensajes: visibles,
    ahora: ahoraMs === null ? null : new Date(ahoraMs),
    historialCompleto: initialMessages.length < LIMITE_HILO,
    lineaOficial: porLineaOficial,
    veredicto,
  });
  useEffect(() => {
    faltaLeerVentana.current = preguntar ? claveVentana : null;
    if (preguntar) void traerNuevos();
  }, [preguntar, claveVentana, traerNuevos]);

  return (
    // 4/12 · auditoría: a 1024 px la columna del chat quedaba de 160 px (lista + ficha al lado) y en el celular el hilo
    // se leía por una ventana de 173 px con dos desplazamientos. Ahora el hilo es lo único que se desplaza y ocupa todo
    // el alto; la ficha va al lado recién desde 1280 px y, en pantallas más chicas, se abre con «Ver ficha».
    <div ref={raizRef} className="cc cc-marco-chat relative flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden xl:flex-row">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {/* 25/12: en el celular, dos renglones: el alto es para el hilo (lo demás está en la ficha). */}
        <div className="chat-cabecera cc-cabecera-chat flex items-center justify-between gap-3 border-b border-[var(--e-borde)] bg-[var(--e-superficie)] px-4 py-2">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h2 ref={tituloRef} tabIndex={-1} className="min-w-0 rounded text-lg font-semibold text-[var(--e-texto)] [overflow-wrap:anywhere] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[var(--e-foco)]">
                {contact.full_name ?? "Sin nombre"}
              </h2>
              <span className="hidden xl:contents">
                <AreaBadge area={contact.area} />
                <PenalBadge etiqueta={etiquetaPenal(contact.qualification_data, contact.area)} />
                <StatusBadge status={contact.status as any} />
                <SourceBadge source={contact.source} />
              </span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[var(--e-texto-2)]">
              <Pastilla estado={aiOn ? "ok" : "atencion"}>{aiOn ? QUIEN_ATIENDE.asistente : QUIEN_ATIENDE.persona}</Pastilla>
              <span className="min-w-0 normal-nums [overflow-wrap:anywhere]">{contact.phone ?? contact.email ?? "—"}</span>
              {entroPor ? <span className="hidden min-w-0 text-xs font-medium [overflow-wrap:anywhere] xl:inline">Entró por {entroPor}</span> : null}
            </div>
          </div>
          <button type="button" onClick={() => setFichaAbierta(true)} aria-haspopup="dialog" aria-expanded={fichaAbierta} aria-controls="cc-panel-ficha" className={`cc-ver-ficha shrink-0 ${clasesBoton("secundario", "sm")}`}>
            Ver ficha
          </button>
        </div>

        {/* 15/11 (accesibilidad): los mensajes nuevos se anuncian a los lectores de pantalla. */}
        <div role="log" aria-live="polite" aria-label="Mensajes" tabIndex={0} className="cc-hilo flex-1 space-y-3 overflow-y-auto min-h-0 bg-[var(--e-superficie-2)] p-3 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--e-foco)] sm:p-4">
          {/* 25/12: la página no se abre si falla la lectura de los mensajes: acá, sin mensajes es sin mensajes. */}
          {messages.length === 0 && !sending ? <p className="py-6 text-center text-sm text-[var(--e-texto-2)]">Todavía no hay mensajes en esta conversación.</p> : null}
          {visibles.map((m, i) => {
            // Separador de día y cola de la burbuja solo en la primera de cada tanda (presentación).
            const previo = i > 0 ? visibles[i - 1] : null;
            const dia = diaDe(m.created_at);
            const nuevoDia = !previo || diaDe(previo.created_at) !== dia;
            const primeroDeTanda = nuevoDia || previo!.direction !== m.direction || previo!.sender_type !== m.sender_type;
            const quienSigue = m.direction === "saliente" ? leerQuienSigue((m.metadata as Record<string, unknown> | null)?.quien_sigue) : null;
            return (
            <Fragment key={m.id}>
            {nuevoDia && (
              <div role="separator" aria-label={dia} className="cc-dia">
                <span>{dia}</span>
              </div>
            )}
            <div
              data-mensaje={m.id}
              tabIndex={marcado === m.id ? -1 : undefined}
              className={`flex ${m.direction === "saliente" ? "justify-end" : "justify-start"} ${primeroDeTanda && !nuevoDia ? "cc-tanda" : ""} ${marcado === m.id ? "rounded-xl outline outline-2 outline-offset-2 outline-[var(--e-foco)]" : ""}`}
            >
              <div
                className={`cc-burbuja ${historialInicial.current.has(m.id) ? "" : "cc-burbuja--nueva"} ${primeroDeTanda ? "cc-burbuja--cola" : ""} min-w-0 max-w-[85%] rounded-xl px-4 py-2 [overflow-wrap:anywhere] sm:max-w-md ${
                  m.direction === "saliente"
                    ? m.sender_type === "admin"
                      ? "cc-burbuja--admin"
                      : "cc-burbuja--ia"
                    : "cc-burbuja--ent"
                }`}
              >
                {m.message_type && NOMBRE_TIPO[m.message_type] && (
                  <p className="mb-1 text-xs font-semibold text-[var(--e-texto-2)]">
                    {NOMBRE_TIPO[m.message_type]}
                  </p>
                )}
                <p className="whitespace-pre-wrap">{m.body}</p>
                {publicacionesCompartidas(m).map((p) => (
                  <a key={p.url} href={p.url} target="_blank" rel="noopener noreferrer" className={CLASE_ENLACE_ARCHIVO}>
                    {p.texto}
                  </a>
                ))}
                {archivosDelMensaje(m) > 0 && (
                  <div className="mt-1.5 space-y-1">
                    {m.message_type === "audio" && (
                      <audio controls preload="none" className="max-w-full" aria-label={m.direction === "saliente" ? "Audio enviado" : `Audio de ${contact.full_name ?? "la persona"}`} src={`/api/adjuntos/mensaje/${m.id}`} />
                    )}
                    {m.message_type === "audio" && m.direction === "entrante" && (
                      <AudioTexto messageId={m.id} audio={m} onCambio={(a) => setMessages((prev) => mergeAudios(prev, [{ id: m.id, ...a }]))} />
                    )}
                    {Array.from({ length: archivosDelMensaje(m) }, (_, n) => (
                      <a
                        key={n}
                        href={`/api/adjuntos/mensaje/${m.id}${n ? `?n=${n}` : ""}`}
                        target="_blank"
                        rel="noopener"
                        className={CLASE_ENLACE_ARCHIVO}
                      >
                        {MEDIA_ACTION[m.message_type!] ?? "Abrir archivo"}
                        {archivosDelMensaje(m) > 1 ? ` ${n + 1}` : ""}
                      </a>
                    ))}
                    <p className="solo-avanzado text-xs text-[var(--e-texto-2)]">Original en almacenamiento privado (solo con sesión).</p>
                  </div>
                )}
                <p
                  className="cc-burbuja__hora mt-1 text-xs tabular-nums"
                >
                  {m.sender_type === "agente_ia" ? "Asistente · " : m.sender_type === "admin" ? "Admin · " : ""}
                  {new Date(m.created_at).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hourCycle: "h23", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                  {m.direction === "saliente" && m.delivery_status
                    ? ` · ${DELIVERY_LABEL[m.delivery_status] ?? m.delivery_status}`
                    : ""}
                </p>
                {quienSigue && <p className="mt-1 text-xs font-medium text-[var(--e-texto-2)]">{QUIEN_SIGUE[quienSigue]}</p>}
                {m.direction === "saliente" && m.delivery_status === "fallido" && (
                  <p className="mt-2 rounded-lg border border-[var(--e-error)] bg-[var(--e-superficie)] px-3 py-2 text-xs text-[var(--e-texto)]">
                    <strong className="font-semibold text-[var(--e-error)]">{lineaError(m.delivery_error)}.</strong> {explicarError(m.delivery_error).porque}
                    <span className="mt-1 block"><strong className="font-semibold">Qué hacer:</strong> {explicarError(m.delivery_error).queHacer}</span>
                  </p>
                )}
              </div>
            </div>
            </Fragment>
            );
          })}
          {sending && (
            <div className="flex justify-end" role="status">
              <span className="sr-only">Enviando mensaje…</span>
              <div className="cc-burbuja cc-burbuja--admin cc-escribiendo rounded-xl px-4 py-3" aria-hidden="true">
                <i /><i /><i />
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        <div className="chat-compositor cc-compositor flex flex-col [.marco-inbox_&.cc-compositor]:shrink border-t border-[var(--e-borde)] bg-[var(--e-superficie)] p-3">
          {/* 25/12: con poco alto (teclado del celular) se desplaza esto; el campo y «Enviar» quedan siempre a la vista. */}
          <div className="-mx-1 -mt-1 min-h-0 overflow-y-auto px-1 pt-1">
            {cortado && (
              <p role="alert" className="mb-2 text-sm font-medium text-[var(--e-error)]">
                {cortado === "otro_negocio" ? (
                  "Este chat no está en este negocio."
                ) : (
                  <>
                    Se venció la sesión.{" "}
                    {/* Navegación completa, como en la lista: el ingreso vuelve a este mismo chat. */}
                    <a href="/login" onClick={(e) => { e.currentTarget.href = `/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`; }} className="tactil inline-flex items-center text-[var(--e-oro-texto)] underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--e-foco)]">
                      Volvé a ingresar al panel
                    </a>
                  </>
                )}
              </p>
            )}
            {sendError && (
              <div className="mb-2 flex items-center gap-2">
                <p role="alert" className="min-w-0 flex-1 text-sm font-medium text-[var(--e-error)]">{sendError}</p>
                {sinConfirmar && !ventana.cerrada && (
                  <Boton
                    tamano="sm"
                    className="shrink-0"
                    onClick={(e) => {
                      // El botón se va al tocarlo. Con teclado, el foco pasa al campo; con el dedo no: abriría el del celular.
                      if (!e.detail) campoRef.current?.focus();
                      void handleSend(true);
                    }}
                  >
                    Mandar de nuevo
                  </Boton>
                )}
              </div>
            )}
            {sendAviso && <p role="status" className="mb-2 text-sm font-medium text-[var(--e-aviso)]">{sendAviso}</p>}
            {ventana.cerrada || sending || sendError ? null : adjuntoEnDuda ? (
              <p role="status" className="mb-2 text-sm font-medium text-[var(--e-aviso)] [overflow-wrap:anywhere]">No sabemos si salió «{adjuntoEnDuda}». Mirá el chat antes de mandarlo otra vez.</p>
            ) : avisoDuda ? (
              <p role="status" className="mb-2 text-sm font-medium text-[var(--e-aviso)]">Este texto quedó de un envío sin confirmar. Fijate en el chat si ya salió antes de mandarlo.</p>
            ) : null}
            <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[var(--e-texto-2)]">
              <label className="tactil flex cursor-pointer items-center gap-2">
                {/* `aria-disabled` y no `disabled`: mientras se guarda no se puede cambiar (lo frena `toggleAi`), pero quien usa el teclado no pierde el foco. */}
                <input type="checkbox" checked={aiOn} onChange={toggleAi} aria-disabled={cambiandoIA || sending} className="h-5 w-5 accent-[var(--e-oro)] aria-disabled:cursor-wait aria-disabled:opacity-60" />
                {QUIEN_ATIENDE.asistente}
              </label>
              <span role="status" className="text-sm font-medium text-[var(--e-texto)]">{cambiandoIA ? "Guardando…" : ""}</span>
              {/* 26/12: Jarvis en el lugar, también con la ventana cerrada: un trámite puede seguir aunque no se le pueda escribir. Nada sale solo. */}
              {visibles.length > 0 ? (
                <AyudaChat
                  key={conversationId}
                  perfil={perfil}
                  id={conversationId}
                  nombre={contact.full_name}
                  accion="responder"
                  estado={{ ventanaCerrada: ventana.cerrada, ultimoMensajeId: visibles.at(-1)?.id ?? null }}
                  alUsarTexto={ventana.cerrada ? undefined : usarTextoDeJarvis}
                  alIrAlMensaje={irAlMensaje}
                  alVerSaludo={ventana.cerrada ? verSaludo : undefined}
                  alTomar={() => {
                    faltaLeerAtencion.current = false;
                    fijarAtencion(false);
                    router.refresh();
                  }}
                />
              ) : null}
              {ventana.cerrada ? null : <span id="cc-ayuda-atencion" className="hidden basis-full text-xs text-[var(--e-texto-2)] xl:block">{aiOn ? "Al enviar un mensaje, tomás el chat y el asistente se pausa." : "Atendés vos: el asistente no escribe."}</span>}
            </div>
            {ventana.cerrada ? (
              <>
                {/* 25/12 (plano 04 · 3.5): con la ventana cerrada, en la línea oficial no hay editor: solo sale una plantilla. */}
                <div ref={saludoRef} tabIndex={-1} className="rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--e-foco)]">
                  <SaludoEnElChat conversationId={conversationId} perfil={perfil} alEnviar={({ quienSigue, incierto }) => trasLaPlantilla(incierto ? null : quienSigue)} />
                </div>
                {draft.trim() && (
                  <details className="mt-2 text-sm text-[var(--e-texto-2)]">
                    <summary className="tactil flex cursor-pointer items-center rounded font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--e-foco)]">Tenés un texto guardado para cuando conteste</summary>
                    <p className="whitespace-pre-wrap rounded-lg border border-[var(--e-borde)] bg-[var(--e-superficie-2)] px-3 py-2 text-[var(--e-texto)] [overflow-wrap:anywhere]">{draft}</p>
                  </details>
                )}
              </>
            ) : (
              <>
                {archivo && (
                  <p className="cc-adjunto mb-2 flex flex-wrap break-all items-center gap-2 text-sm text-[var(--e-texto-2)]">
                    Adjunto: {archivo.name}
                    <button type="button" onClick={() => { setArchivo(null); if (!draft.trim()) setVaciado(true); if (fileRef.current) fileRef.current.value = ""; }} disabled={sending} className={clasesBoton("fantasma", "sm")}>Quitar</button>
                  </p>
                )}
                {ventana.aviso && (
                  // No se pudo comprobar cuándo escribió: se puede escribir, con el aviso y la salida segura a mano.
                  <div className="rp-franja cc-aviso-ventana">
                    <details className="rp-franja__texto">
                      <summary>Ventana sin comprobar<span className="rp-franja__resto">: el texto puede no llegar</span></summary>
                      <p className="mt-1">{ventana.aviso}</p>
                    </details>
                    <ReabrirConPlantilla conversationId={conversationId} onEnviado={(_texto, info) => trasLaPlantilla(info?.incierto ? null : "persona")} />
                  </div>
                )}
              </>
            )}
          </div>
          {!ventana.cerrada && (
            <div className="cc-redactar flex min-w-0 shrink-0 flex-wrap gap-2">
              <input
                ref={campoRef}
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  setSinConfirmar(false);
                  if (!e.target.value.trim() && !archivo) setVaciado(true);
                  anotarBorrador(e.target.value, dudoso, intento);
                }}
                // Mientras sale un mensaje no se escribe: al salir, el campo se vacía.
                readOnly={sending}
                // Enter mientras el teclado compone una letra (acentos, otros idiomas) confirma la letra: no manda.
                // El 229 es de Safari, que avisa el fin de la composición antes que la tecla.
                onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && e.keyCode !== 229 && handleSend()}
                placeholder={aiOn ? "Al enviar, tomás el chat" : "Escribí un mensaje"}
                aria-describedby="cc-ayuda-atencion"
                aria-label="Mensaje"
                enterKeyHint="send"
                className="cc-campo min-w-0 grow basis-40 px-3 py-2 text-base"
              />
              {/* 25/12: Instagram y Facebook solo admiten texto desde el panel: el botón no se ofrece. */}
              {!canal || canal === "whatsapp" ? (
                <label className="cc-adjuntar pm-boton pm-boton--icono" title="Adjuntar foto, video o PDF">
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                    <path d="m20.5 11.5-8.1 8.1a5 5 0 0 1-7.1-7.1l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4l7.8-7.8" />
                  </svg>
                  <span className="sr-only">Adjuntar foto, video o PDF</span>
                  <input ref={fileRef} type="file" disabled={sending} accept={porLineaOficial ? "image/jpeg,image/png,video/mp4,video/3gpp,application/pdf,.pdf" : "image/jpeg,image/png,image/webp,video/mp4,video/3gpp,video/quicktime,application/pdf,.pdf"} className="sr-only" onChange={(e) => setArchivo(e.target.files?.[0] ?? null)} />
                </label>
              ) : null}
              <Boton variante={ventana.aviso ? "secundario" : "primario"} onClick={() => handleSend()} deshabilitado={cambiandoIA || (!draft.trim() && !archivo)} cargando={sending}>
                {sending ? "Enviando…" : "Enviar"}
              </Boton>
            </div>
          )}
        </div>
      </div>

      {/* El velo tapa el chat mientras la ficha está encima; al tocarlo, se cierra. */}
      {fichaAbierta && <div data-no-inerte="" aria-hidden="true" onClick={cerrarFicha} className="dialogo-velo absolute inset-0 z-10 xl:hidden" />}
      <div
        id="cc-panel-ficha"
        ref={panelFicha}
        role={fichaAbierta ? "dialog" : "region"}
        aria-modal={fichaAbierta || undefined}
        aria-label="Ficha del contacto"
        tabIndex={fichaAbierta ? -1 : undefined}
        className={`cc-panel-ficha ${fichaAbierta ? "block" : "hidden"} absolute inset-y-0 right-0 z-20 w-full max-w-sm overflow-y-auto border-l border-[var(--e-borde)] bg-[var(--e-superficie)] p-4 [box-shadow:var(--e-sombra-alta)] xl:static xl:z-auto xl:block xl:w-80 xl:max-w-none xl:shrink-0 xl:[box-shadow:none]`}
      >
        <button type="button" onClick={cerrarFicha} className={`cc-ver-ficha mb-3 ${clasesBoton("fantasma")}`}>
          Cerrar ficha y volver al chat
        </button>
        {ficha && <div className="mb-5">{ficha}</div>}
        {/* 05/12: el rótulo decía «por la IA», pero acá también entran datos de la base al importar. Las columnas del
            Excel completas están arriba, en la ficha («Datos del Excel»). */}
        <h3 className="mb-1 text-lg font-semibold text-[var(--e-texto)]">Datos anotados del prospecto</h3>
        <p className="mb-3 text-xs text-[var(--e-texto-2)]">Los anota el asistente en la charla; algunos vinieron de la base al importar.</p>
        {Object.keys(contact.qualification_data ?? {}).length === 0 ? (
          <p className="text-sm text-[var(--e-texto-2)]">Todavía no hay datos recopilados.</p>
        ) : (
          <dl className="space-y-2">
            {datosLegibles(contact.qualification_data).map((d) => (
              <div key={d.clave}>
                <dt className="text-xs font-medium text-[var(--e-texto-2)]">{d.etiqueta}</dt>
                <dd className="text-sm text-[var(--e-texto)] [overflow-wrap:anywhere]">{d.valor}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </div>
  );
}
