"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { Boton, clasesBoton } from "@/components/premium/boton";
import { AnotarRecordatorio } from "@/components/recordatorios/anotar-recordatorio";
import { abrirAsistente } from "@/lib/asistente/eventos";
import { listaDeChats } from "@/lib/hoy/piden-persona";
import { pedidoParaPreguntar } from "@/lib/inbox/atencion";
import { NOMBRE_PASO, type Paso } from "@/lib/jarvis/lectura-chat";
import type { LecturaDeChat, TareaLectura } from "@/lib/jarvis/lectura-chat-servidor";
import type { SlugPerfil } from "@/lib/marca";
import { fichaDe } from "@/lib/navegacion";

export interface PropsTarjetaJarvis {
  idTarjeta: string;
  oculta: boolean;
  perfil: SlugPerfil;
  conversationId: string;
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
  alUsarTexto?: (texto: string) => void;
  alIrAlMensaje?: (mensajeId: string) => void;
  alVerSaludo?: () => void;
}

const FOCO = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]";
const hora = (iso: string) => new Date(iso).toLocaleTimeString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** Las partes van con `data-parte` para vestirlas sin tocar la lógica. */
export function TarjetaJarvis(props: PropsTarjetaJarvis) {
  const { lectura, cargando, error, novedad, oculta } = props;
  const titulo = useRef<HTMLHeadingElement>(null);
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
  return (
    <section
      id={props.idTarjeta}
      hidden={oculta}
      data-parte="tarjeta-jarvis"
      aria-labelledby={idTitulo}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.stopPropagation();
        props.alCerrar();
      }}
      className="w-full basis-full space-y-3 rounded-xl border border-[var(--e-borde)] bg-[var(--e-superficie)] p-3 pt-0 text-sm text-[var(--e-texto)] [box-shadow:var(--e-sombra)] [overflow-wrap:anywhere]"
    >
      {/* El alto lo pone el lugar donde está; al desplazarse, «Releer» y «Cerrar» quedan a mano. */}
      <header data-parte="encabezado" className="sticky top-0 z-10 -mx-3 rounded-t-xl bg-[var(--e-superficie)] px-3 pt-2 flex flex-wrap items-center justify-between gap-2">
        <h3 id={idTitulo} ref={titulo} tabIndex={-1} className={`rounded text-sm font-semibold ${FOCO}`}>
          Jarvis{lectura ? ` · leyó hasta las ${hora(lectura.leidoA)}` : ""}
        </h3>
        <span className="flex gap-2">
          {lectura ? (
            <Boton variante="fantasma" cargando={cargando === "leer"} onClick={() => alPedir("leer")}>
              Releer
            </Boton>
          ) : null}
          <Boton variante="fantasma" onClick={props.alCerrar}>
            Cerrar
          </Boton>
        </span>
      </header>

      <p role="status" aria-live="polite" className={cargando || novedad ? "font-medium" : "sr-only"}>
        {cargando === "leer" ? "Leyendo la charla…" : cargando === "derivar" ? "Armando el resumen…" : novedad ? "Llegó algo nuevo. Tocá «Releer»." : lectura ? "Lectura lista." : ""}
      </p>
      {error ? (
        <div role="alert" className="flex flex-wrap items-center gap-2">
          <p className="font-medium text-[var(--e-error)]">{error.texto}</p>
          <Boton onClick={() => alPedir(error.tarea)}>Reintentar</Boton>
        </div>
      ) : null}
      {/* La `key` es la hora: al releer, el texto editado y el recordatorio abierto son los de la lectura nueva. */}
      {lectura ? <Lectura key={lectura.leidoA} {...props} alPedir={alPedir} lectura={lectura} /> : null}
    </section>
  );
}

function Lectura({ lectura, perfil, conversationId, novedad, cargando, nota, enHilo, ventanaCerrada, alPedir, alUsarTexto, alIrAlMensaje, alVerSaludo }: PropsTarjetaJarvis & { lectura: LecturaDeChat }) {
  const [respuesta, setRespuesta] = useState(lectura.respuesta ?? "");
  const [recordando, setRecordando] = useState(false);
  const [aviso, setAviso] = useState("");
  const [pasando, setPasando] = useState(false);
  const idRespuesta = useId();
  const chat = `${listaDeChats(perfil)}/${conversationId}`;
  const ficha = fichaDe(lectura.contactId, perfil);
  const conRespuesta = lectura.respuesta !== null && !ventanaCerrada;
  const variante = (p: Paso) => (lectura.paso === p ? "primario" : "secundario");
  const preguntar = () => {
    const pedido = pedidoParaPreguntar(perfil, conversationId);
    if (pedido) abrirAsistente(pedido, { objeto: { tipo: "chat", id: conversationId }, perfil });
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
      setAviso(res.ok ? "Listo: atendés vos, el asistente no escribe." : data.error ?? "No se pudo cambiar quién atiende. Probá de nuevo.");
    } catch {
      setAviso("No se pudo confirmar. Mirá quién atiende antes de probar de nuevo.");
    } finally {
      setPasando(false);
    }
  }

  const pasarPersona = (
    <Boton variante={variante("pasar_a_persona")} cargando={pasando} onClick={pasarAPersona}>
      {NOMBRE_PASO.pasar_a_persona}
    </Boton>
  );

  const boton = (p: Paso) => {
    switch (p) {
      case "derivar":
        // No deriva: abre la ficha del chat, que es donde se anota.
        return (
          <Link key={p} href={`${chat}?panel=derivar`} scroll={false} className={clasesBoton(variante(p))} onClick={() => setAviso("En la ficha, tocá «Marcar como derivado».")}>
            {NOMBRE_PASO.derivar}
          </Link>
        );
      case "marcar_captado":
        // En la ficha ya se está donde se marca.
        return !enHilo ? (
          <span key={p}>Se marca acá mismo, en la ficha.</span>
        ) : (
          <Link key={p} href={ficha} className={clasesBoton(variante(p))}>
            {NOMBRE_PASO.marcar_captado}
          </Link>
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
      case "recordar":
        return (
          <Boton key={p} variante={variante(p)} aria-expanded={recordando} onClick={() => setRecordando(!recordando)}>
            {NOMBRE_PASO.recordar}
          </Boton>
        );
      default:
        return null;
    }
  };

  return (
    <>
      <div data-parte="lectura" className="space-y-2">
        {lectura.detenido ? <p className="rounded-lg border border-[var(--e-aviso)] p-2 font-medium">No escribirle: {lectura.detenido}.</p> : null}
        {lectura.aviso ? <p className="font-medium text-[var(--e-aviso)]">{lectura.aviso}</p> : null}
        {lectura.resumen ? <p>{lectura.resumen}</p> : null}
        {lectura.senales.length ? (
          <ul className="space-y-1">
            {lectura.senales.map((s, i) => (
              <li key={i}>
                {s.que}:{" "}
                {alIrAlMensaje ? (
                  <button type="button" title="Ir al mensaje" onClick={() => alIrAlMensaje(s.cita.mensajeId)} className={`tactil rounded text-left underline ${FOCO}`}>
                    «{s.cita.texto}»
                  </button>
                ) : (
                  <q>{s.cita.texto}</q>
                )}
              </li>
            ))}
          </ul>
        ) : null}
        {lectura.falta.length ? <p>Falta: {lectura.falta.join(" · ")}</p> : null}
      </div>

      <p data-parte="proximo-paso">
        <strong className="font-semibold">Próximo paso: {NOMBRE_PASO[lectura.paso]}.</strong> {lectura.porQue}
      </p>

      {conRespuesta ? (
        <div data-parte="respuesta">
          <label htmlFor={idRespuesta} className="block font-medium">
            Respuesta sugerida{novedad ? " (es de antes del último mensaje)" : ""}
          </label>
          <textarea
            id={idRespuesta}
            rows={3}
            value={respuesta}
            readOnly={novedad}
            onChange={(e) => setRespuesta(e.target.value)}
            className={`mt-1 w-full rounded-lg border border-[var(--e-control)] bg-[var(--e-superficie-2)] p-2 text-base text-[var(--e-texto)] ${FOCO}`}
          />
        </div>
      ) : null}

      <div data-parte="acciones" className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          {conRespuesta && !novedad ? (
            alUsarTexto ? (
              <Boton variante={lectura.paso === "responder" || lectura.paso === "esperar" ? "primario" : "secundario"} deshabilitado={!respuesta.trim()} onClick={() => alUsarTexto(respuesta.trim())}>
                Pasarla al cuadro
              </Boton>
            ) : (
              <Boton deshabilitado={!respuesta.trim()} onClick={() => void copiar(respuesta.trim())}>
                Copiar
              </Boton>
            )
          ) : null}
          {lectura.pasos.map(boton)}
          {lectura.paso === "pasar_a_persona" ? pasarPersona : null}
        </div>

        <details>
          <summary className={`tactil inline-flex cursor-pointer items-center rounded font-medium ${FOCO}`}>Más</summary>
          <div className="mt-1 flex flex-wrap gap-2">
            {lectura.paso !== "pasar_a_persona" && lectura.pasos.includes("pasar_a_persona") ? pasarPersona : null}
            <Boton cargando={cargando === "derivar"} onClick={() => alPedir("derivar")}>
              Resumen para derivar
            </Boton>
            <Boton onClick={preguntar}>Preguntarle más</Boton>
          </div>
        </details>

        {nota ? (
          <div className="rounded-lg bg-[var(--e-superficie-2)] p-2">
            <p className="whitespace-pre-wrap">{nota}</p>
            <Boton onClick={() => void copiar(nota)}>Copiar resumen</Boton>
          </div>
        ) : null}
        <p role="status" aria-live="polite" className={aviso ? "font-medium" : "sr-only"}>
          {aviso}
        </p>
        {recordando ? <AnotarRecordatorio perfil={perfil} contactId={lectura.contactId} conversationId={conversationId} origen={enHilo ? "chat" : "ficha"} fraseInicial={lectura.fraseRecordatorio ?? ""} /> : null}
      </div>
    </>
  );
}
