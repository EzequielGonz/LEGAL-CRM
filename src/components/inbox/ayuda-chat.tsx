"use client";

import { useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { leerRelevo } from "@/components/ia/interruptor-relevo";
import { Boton } from "@/components/premium/boton";
import { Lente } from "@/components/jarvis/lente";
import { TarjetaJarvis } from "@/components/inbox/tarjeta-jarvis";
import type { TareaChat } from "@/lib/inbox/atencion";
import type { LecturaDeChat, TareaLectura } from "@/lib/jarvis/lectura-chat-servidor";
import type { SlugPerfil } from "@/lib/marca";

/**
 * «Jarvis» adentro del chat y de la ficha (plano 02, 3.7). Lee la charla solo cuando se toca y abre la tarjeta en el
 * lugar. Desde acá no se envía nada.
 */
export interface PropsAyudaChat {
  perfil: SlugPerfil;
  id: string;
  /** De quién es la charla, para decirlo en la cabecera. */
  nombre?: string | null;
  accion: TareaChat;
  /** Lo del hilo abierto. En la ficha no hay hilo y no viene. */
  estado?: { ventanaCerrada: boolean; ultimoMensajeId: string | null };
  /** Suma el texto al cuadro de escribir. Nunca lo manda. */
  alUsarTexto?: (texto: string) => void;
  /** Lleva al mensaje de una cita. */
  alIrAlMensaje?: (mensajeId: string) => void;
  /** Lleva al saludo con plantilla (ventana cerrada). */
  alVerSaludo?: () => void;
  /** Se pasó a una persona desde la tarjeta. */
  alTomar?: () => void;
}

/** La `key` hace que al cambiar de chat no quede nada del anterior. */
export function AyudaChat(props: PropsAyudaChat) {
  return <AyudaDeUnChat key={`${props.perfil}:${props.id}`} {...props} />;
}

async function pedirLectura(perfil: SlugPerfil, id: string, tarea: TareaLectura, signal: AbortSignal): Promise<LecturaDeChat> {
  const res = await fetch(`/api/jarvis/chat/${id}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ perfil, turnoId: crypto.randomUUID(), tarea, relevo: leerRelevo() }),
    signal,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.lectura) throw new Error(data?.error ?? "No se pudo leer el chat. Probá de nuevo.");
  return data.lectura as LecturaDeChat;
}

/** En celular y tableta, o con Jarvis abierto al costado, la tarjeta ocupa el lugar de la charla (jarvis-aparato.css). */
const tapaLaCharla = () => !window.matchMedia("(min-width: 1280px)").matches || document.documentElement.dataset.jarvis === "ficha";

function AyudaDeUnChat({ perfil, id, nombre, estado, alUsarTexto, alIrAlMensaje, alVerSaludo, alTomar }: PropsAyudaChat) {
  const [abierta, setAbierta] = useState(false);
  const [cargando, setCargando] = useState<TareaLectura | null>(null);
  const [error, setError] = useState<{ tarea: TareaLectura; texto: string } | null>(null);
  /** `visto` es el último mensaje del hilo al PEDIR: el servidor saltea fotos y audios sin texto. */
  const [leido, setLeido] = useState<{ lectura: LecturaDeChat; visto: string | null } | null>(null);
  const [nota, setNota] = useState<string | null>(null);
  const corte = useRef<AbortController | null>(null);
  const idTarjeta = useId();
  const idBoton = useId();

  // Al irse de este chat, lo que venga tarde se descarta.
  useEffect(() => () => corte.current?.abort(), []);

  async function pedir(tarea: TareaLectura) {
    if (corte.current) return;
    const este = new AbortController();
    corte.current = este;
    const visto = estado?.ultimoMensajeId ?? null;
    setCargando(tarea);
    setError(null);
    try {
      const lectura = await pedirLectura(perfil, id, tarea, este.signal);
      if (este.signal.aborted) return;
      if (tarea === "derivar") setNota(lectura.notaParaDerivar ?? "No pude armar el resumen. Probá de nuevo.");
      else {
        setLeido({ lectura, visto });
        setNota(null);
      }
    } catch (e) {
      if (!este.signal.aborted) setError({ tarea, texto: (e as Error).message });
    } finally {
      if (corte.current === este) corte.current = null;
      if (!este.signal.aborted) setCargando(null);
    }
  }

  const cerrar = () => {
    // Ya mismo: mientras la tarjeta tapa la charla, el botón está escondido y no recibiría el foco.
    flushSync(() => setAbierta(false));
    document.getElementById(idBoton)?.focus();
  };

  /** Lo que se hace en la charla se tiene que ver: si la tarjeta la tapa, primero se corre. En el mismo toque, para que el celular abra el teclado. */
  const enLaCharla = <A extends unknown[]>(hacer?: (...a: A) => void) =>
    hacer &&
    ((...a: A) => {
      if (tapaLaCharla()) flushSync(() => setAbierta(false));
      hacer(...a);
    });

  return (
    <>
      <span className="inline-flex">
        <Boton
          id={idBoton}
          variante="secundario"
          tamano="sm"
          className="tactil ja-boton"
          data-tutorial="jarvis"
          icono={<Lente className="ja-lente--chica" />}
          aria-expanded={abierta}
          aria-controls={abierta ? idTarjeta : undefined}
          title="Jarvis lee la charla y te dice qué sigue. Nada se le envía a la persona."
          onClick={() => {
            setAbierta(!abierta);
            if (!abierta && !leido) void pedir("leer");
          }}
        >
          Jarvis
        </Boton>
      </span>
      {/* Cerrada queda montada: lo que editaste sigue ahí al reabrir. */}
      {abierta || leido ? (
        <TarjetaJarvis
          oculta={!abierta}
          idTarjeta={idTarjeta}
          perfil={perfil}
          conversationId={id}
          nombre={nombre?.trim() || null}
          lectura={leido?.lectura ?? null}
          novedad={!!leido && !!estado && estado.ultimoMensajeId !== leido.visto}
          cargando={cargando}
          error={error}
          nota={nota}
          enHilo={!!estado}
          ventanaCerrada={!!estado?.ventanaCerrada}
          alPedir={pedir}
          alCerrar={cerrar}
          alSalir={() => setAbierta(false)}
          alUsarTexto={enLaCharla(alUsarTexto)}
          alIrAlMensaje={enLaCharla(alIrAlMensaje)}
          alVerSaludo={enLaCharla(alVerSaludo)}
          alTomar={alTomar}
        />
      ) : null}
    </>
  );
}
