"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { InterruptorRelevo } from "@/components/ia/interruptor-relevo";
import { Lente } from "@/components/jarvis/lente";
import { Boton, clasesBoton } from "@/components/premium/boton";
import { AnotarRecordatorio } from "@/components/recordatorios/anotar-recordatorio";
import { Icono } from "@/components/ui/icono-seccion";
import { abrirAsistente } from "@/lib/asistente/eventos";
import { listaDeChats } from "@/lib/hoy/piden-persona";
import { pedidoParaPreguntar } from "@/lib/inbox/atencion";
import { NOMBRE_PASO, momentosParaRecordar, type Paso } from "@/lib/jarvis/lectura-chat";
import type { LecturaDeChat, TareaLectura } from "@/lib/jarvis/lectura-chat-servidor";
import type { SlugPerfil } from "@/lib/marca";
import { useDialogo } from "@/components/ui/use-dialogo";
import { fichaDe } from "@/lib/navegacion";

export interface PropsTarjetaJarvis {
  idTarjeta: string;
  oculta: boolean;
  perfil: SlugPerfil;
  conversationId: string;
  nombre: string | null;
  lectura: LecturaDeChat | null;
  /** Entró o salió un mensaje después de pedir la lectura. */
  novedad: boolean;
  cargando: TareaLectura | null;
  error: { tarea: TareaLectura; texto: string } | null;
  /** «Resumen para derivar». */
  nota: string | null;
  enHilo: boolean;
  ventanaCerrada: boolean;
  alPedir: (tarea: TareaLectura) => void;
  alCerrar: () => void;
  /** Se va a otra parte de la pantalla: cierra sin traer el foco. */
  alSalir: () => void;
  alUsarTexto?: (texto: string) => void;
  alIrAlMensaje?: (mensajeId: string) => void;
  alVerSaludo?: () => void;
  /** Quedó atendiendo una persona: el hilo lo muestra ya, sin esperar la próxima consulta. */
  alTomar?: () => void;
}

const FOCO = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]";
const hora = (iso: string) => new Date(iso).toLocaleTimeString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** Las partes van con `data-parte` para vestirlas sin tocar la lógica. */
export function TarjetaJarvis(props: PropsTarjetaJarvis) {
  const { lectura, cargando, error, novedad, oculta } = props;
  const titulo = useRef<HTMLHeadingElement>(null);
  // En la ficha del celular ocupa la pantalla: la barra de abajo le tapaba los botones.
  const [chico, setChico] = useState(false);
  useEffect(() => {
    const m = window.matchMedia("(max-width: 767px)");
    const medir = () => setChico(m.matches);
    medir();
    m.addEventListener("change", medir);
    return () => m.removeEventListener("change", medir);
  }, []);
  const pantalla = !props.enHilo && chico;
  const dialogo = useDialogo<HTMLElement>(pantalla && !oculta, props.alCerrar);
  const idTitulo = useId();
  const alTitulo = () => titulo.current?.focus({ preventScroll: true });
  useEffect(() => {
    if (!oculta) alTitulo();
  }, [oculta]);
  // El botón tocado se apaga mientras carga: sin esto el foco se perdía y Escape dejaba de cerrar.
  const alPedir = (tarea: TareaLectura) => {
    alTitulo();
    props.alPedir(tarea);
  };
  const tarjeta = (
    <section
      id={props.idTarjeta}
      ref={dialogo}
      role={pantalla ? "dialog" : undefined}
      aria-modal={pantalla || undefined}
      hidden={oculta}
      data-parte="tarjeta-jarvis"
      aria-labelledby={idTitulo}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || pantalla) return;
        e.stopPropagation();
        props.alCerrar();
      }}
      data-lugar={props.enHilo ? "chat" : "ficha"}
      className="jv-aparato ja-tarjeta"
    >
      <header data-parte="encabezado" className="ja-cabeza ja-nogal">
        <Lente estado={cargando ? "leyendo" : error ? "sin_conexion" : "lista"} />
        <div className="min-w-0 flex-1">
          <h3 id={idTitulo} ref={titulo} tabIndex={-1} className={`rounded ${FOCO}`}>
            Jarvis
          </h3>
          <p>{props.nombre ? `Mirando a ${props.nombre}` : "Mirando esta charla"}</p>
          {lectura ? <p>Leyó hasta las {hora(lectura.leidoA)}</p> : null}
        </div>
        <span className="flex shrink-0">
          {lectura ? <Boton variante="icono" etiqueta="Releer" title="Releer la charla" icono={<Releer />} cargando={cargando === "leer"} onClick={() => alPedir("leer")} /> : null}
          <Boton variante="icono" etiqueta="Cerrar" title="Cerrar" icono={<Icono nombre="cerrar" />} onClick={props.alCerrar} />
        </span>
      </header>

      <div className="ja-cuerpo">
      <p role="status" aria-live="polite" className={cargando || novedad ? "pt-3 font-medium" : "sr-only"}>
        {cargando === "leer" ? "Leyendo la charla…" : cargando === "derivar" ? "Armando el resumen…" : novedad ? "Llegó algo nuevo. Tocá «Releer»." : lectura ? "Lectura lista." : ""}
      </p>
      {error ? (
        <div role="alert" className="space-y-2 pt-3">
          <p className="font-medium text-[var(--e-error)]">{error.texto}</p>
          <Boton onClick={() => alPedir(error.tarea)}>Reintentar</Boton>
        </div>
      ) : null}
      {/* La `key` es la hora: al releer, el texto editado y el recordatorio abierto son los de la lectura nueva. */}
      {!lectura && cargando ? (
        <div aria-hidden="true" className="ja-espera">
          {["Qué pasó", "Próximo paso", "Respuesta lista para editar"].map((t, i) => (
            <section key={t}>
              <h4>{t}</h4>
              {i === 2 ? <i className="ja-papel" /> : <><i /><i /></>}
            </section>
          ))}
        </div>
      ) : null}
      {lectura ? <Lectura key={lectura.leidoA} {...props} alPedir={alPedir} lectura={lectura} /> : null}
      </div>
    </section>
  );
  // Dentro del marco, para que tomen sus estilos los botones, y afuera de la ficha, para quedar encima de las barras.
  const marco = pantalla ? document.querySelector(".marco-panel") : null;
  return marco ? createPortal(tarjeta, marco) : tarjeta;
}

const Releer = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" focusable="false">
    <path d="M20 11a8 8 0 1 0-2.3 6.2M20 5v6h-6" />
  </svg>
);

function Lectura({ lectura, perfil, conversationId, novedad, cargando, nota, enHilo, ventanaCerrada, alPedir, alSalir, alUsarTexto, alIrAlMensaje, alVerSaludo, alTomar }: PropsTarjetaJarvis & { lectura: LecturaDeChat }) {
  const [respuesta, setRespuesta] = useState(lectura.respuesta ?? "");
  /** La frase con la que se abre el recordatorio; null: cerrado. */
  const [recordando, setRecordando] = useState<string | null>(null);
  const [aviso, setAviso] = useState("");
  const [pasando, setPasando] = useState(false);
  const idRespuesta = useId();
  const chat = `${listaDeChats(perfil)}/${conversationId}`;
  const ficha = fichaDe(lectura.contactId, perfil);
  const conRespuesta = lectura.respuesta !== null && !ventanaCerrada;
  /** Una sola acción principal: la del próximo paso. Lo demás va abajo y más chico. */
  const variante = (p: Paso) => (lectura.paso === p ? "primario" : "fantasma");
  const preguntar = () => {
    const pedido = pedidoParaPreguntar(perfil, conversationId);
    if (!pedido) return;
    if (enHilo) alSalir();
    abrirAsistente(pedido, { objeto: { tipo: "chat", id: conversationId }, perfil });
  };

  async function copiar(texto: string) {
    try {
      await navigator.clipboard.writeText(texto);
      setAviso("Copiado.");
    } catch {
      setAviso("No se pudo copiar: seleccioná el texto y copialo a mano.");
    }
  }

  /** El mismo camino que la casilla del hilo (toggle-ai), y solo al tocar. */
  async function pasarAPersona() {
    setPasando(true);
    setAviso("");
    try {
      const res = await fetch(`/api/conversations/${conversationId}/toggle-ai`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ai_enabled: false, perfil }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) alTomar?.();
      setAviso(res.ok ? "Listo: atendés vos, el asistente no escribe." : data.error ?? "No se pudo cambiar quién atiende. Probá de nuevo.");
    } catch {
      setAviso("No se pudo confirmar. Mirá quién atiende antes de probar de nuevo.");
    } finally {
      setPasando(false);
    }
  }

  /** En la ficha ya se está donde se marca: lleva a ese botón, que pide la frase con la que aceptó. */
  function irAMarcar() {
    const b = document.querySelector<HTMLElement>('[data-accion="captar"]');
    if (!b) return setAviso("Se marca en esta ficha, en «Marcar como captado».");
    alSalir();
    window.requestAnimationFrame(() => {
      b.scrollIntoView({ block: "center" });
      b.focus({ preventScroll: true });
    });
  }

  /** Con la ficha al lado, el botón solo descubría lo que ya estaba atrás: el foco va ahí para que se vea dónde seguir. */
  function irALaFicha() {
    alSalir();
    if (!window.matchMedia("(min-width: 1280px)").matches) return; // más chico, la ficha se abre como diálogo y toma el foco
    window.requestAnimationFrame(() => {
      const f = document.getElementById("cc-panel-ficha");
      f?.setAttribute("tabindex", "-1");
      f?.focus();
    });
  }

  const pasarPersona = (
    <Boton key="pasar_a_persona" variante={variante("pasar_a_persona")} cargando={pasando} onClick={pasarAPersona}>
      {NOMBRE_PASO.pasar_a_persona}
    </Boton>
  );

  const boton = (p: Paso) => {
    switch (p) {
      case "derivar":
        // No deriva: abre la ficha del chat, donde está «Marcar como derivado».
        return (
          <Link key={p} href={`${chat}?panel=derivar`} scroll={false} className={clasesBoton(variante(p))} onClick={irALaFicha}>
            {NOMBRE_PASO.derivar}
          </Link>
        );
      case "marcar_captado":
        return enHilo ? (
          <Link key={p} href={ficha} className={clasesBoton(variante(p))}>
            {NOMBRE_PASO.marcar_captado}
          </Link>
        ) : (
          <Boton key={p} variante={variante(p)} onClick={irAMarcar}>
            {NOMBRE_PASO.marcar_captado}
          </Boton>
        );
      case "plantilla":
        if (alVerSaludo)
          return (
            <Boton key={p} variante={variante(p)} onClick={alVerSaludo}>
              {NOMBRE_PASO.plantilla}
            </Boton>
          );
        return enHilo ? (
          <span key={p}>Si abajo no aparece la plantilla, tocá «Releer» en un minuto.</span>
        ) : (
          <Link key={p} href={chat} className={clasesBoton(variante(p))}>
            {NOMBRE_PASO.plantilla}
          </Link>
        );
      case "pasar_a_persona":
        return pasarPersona;
      default:
        return null;
    }
  };

  // «Responder» se hace con «Pasar al mensaje», abajo del texto.
  const principal = boton(lectura.paso);
  const otras = lectura.pasos.filter((p) => p !== lectura.paso).map(boton).filter(Boolean);

  return (
    <>
      <section data-parte="lectura">
        {lectura.detenido && lectura.paso !== "no_escribir" ? <p className="ja-frena">No escribirle: {lectura.detenido}.</p> : null}
        <h4>Qué pasó</h4>
        {lectura.aviso ? <p className="font-medium text-[var(--e-aviso)]">{lectura.aviso}</p> : null}
        {lectura.resumen ? <p>{lectura.resumen}</p> : null}
        {lectura.senales.length ? (
          <ul>
            {lectura.senales.map((s, i) => (
              <li key={i}>
                {s.que}:{" "}
                {alIrAlMensaje ? (
                  <button type="button" title="Ir al mensaje" onClick={() => alIrAlMensaje(s.cita.mensajeId)} className={`ja-cita tactil rounded text-left underline underline-offset-2 ${FOCO}`}>
                    «{s.cita.texto}»
                  </button>
                ) : (
                  <span>«{s.cita.texto}»</span>
                )}
              </li>
            ))}
          </ul>
        ) : null}
        {lectura.falta.length ? (
          <p className="ja-motivo">
            <strong className="font-semibold">Falta:</strong> {lectura.falta.join(" · ")}
          </p>
        ) : null}
      </section>

      <section data-parte="proximo-paso">
        <h4>Próximo paso</h4>
        <p className="ja-paso" data-paso={lectura.paso}>{NOMBRE_PASO[lectura.paso]}</p>
        <p className="ja-motivo">{lectura.paso === "no_escribir" && lectura.detenido ? `${lectura.detenido}.` : lectura.porQue}</p>
        {principal ? (
          <div data-parte="acciones" className="ja-principal">
            {principal}
          </div>
        ) : null}
      </section>

      {conRespuesta ? (
        <section data-parte="respuesta">
          <label htmlFor={idRespuesta} className="ja-rotulo">
            Respuesta lista para editar{novedad ? " (es de antes del último mensaje)" : ""}
          </label>
          <textarea id={idRespuesta} rows={4} value={respuesta} readOnly={novedad} onChange={(e) => setRespuesta(e.target.value)} className={`ja-papel w-full px-3 py-2 text-base ${FOCO}`} />
          {novedad ? null : alUsarTexto ? (
            <Boton className="ja-ancho mt-2" variante={lectura.paso === "responder" ? "primario" : "secundario"} deshabilitado={!respuesta.trim()} onClick={() => alUsarTexto(respuesta.trim())}>
              Pasar al mensaje
            </Boton>
          ) : (
            <Boton className="ja-ancho mt-2" deshabilitado={!respuesta.trim()} onClick={() => void copiar(respuesta.trim())}>
              Copiar
            </Boton>
          )}
        </section>
      ) : null}

      {lectura.pasos.includes("recordar") ? (
        <section data-parte="recordar" aria-label={NOMBRE_PASO.recordar}>
          <h4>{NOMBRE_PASO.recordar}</h4>
          <div className="ja-teclas">
            {[...momentosParaRecordar(new Date(), lectura.detenido !== null), { rotulo: "Otro momento", frase: lectura.fraseRecordatorio ?? "" }].map((m) => (
              <Boton key={m.rotulo} presionado={recordando === m.frase} onClick={() => setRecordando(recordando === m.frase ? null : m.frase)}>
                {m.rotulo}
              </Boton>
            ))}
          </div>
          {/* La tecla lo deja escrito; se guarda recién con «Guardar». */}
          {recordando !== null ? (
            <div className="mt-3">
              <AnotarRecordatorio key={recordando} perfil={perfil} contactId={lectura.contactId} conversationId={conversationId} origen={enHilo ? "chat" : "ficha"} fraseInicial={recordando} />
            </div>
          ) : null}
        </section>
      ) : null}

      <section data-parte="mas" className="space-y-2">
        <h4>Otras acciones</h4>
        <div className="ja-otras">
          {otras}
          {lectura.paso !== "no_escribir" ? (
            <Boton variante="fantasma" cargando={cargando === "derivar"} onClick={() => alPedir("derivar")}>
              Resumen para derivar
            </Boton>
          ) : null}
          <Boton variante="fantasma" onClick={preguntar}>
            Preguntarle más
          </Boton>
        </div>
        {nota ? (
          <div className="space-y-2">
            <p className="ja-papel whitespace-pre-wrap px-3 py-2">{nota}</p>
            <Boton onClick={() => void copiar(nota)}>Copiar resumen</Boton>
          </div>
        ) : null}
        <p role="status" aria-live="polite" className={aviso ? "font-medium" : "sr-only"}>
          {aviso}
        </p>
        <InterruptorRelevo />
      </section>
    </>
  );
}
