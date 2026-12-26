"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { MENSAJE_SIN_CONEXION } from "@/lib/errores-ui";
import type { SlugPerfil } from "@/lib/marca";
import { avisoDerivado, avisoDescartado, CAMPOS_ACCION, type ClaveLista, type ItemLista } from "@/lib/resumen/lista-reglas";
import { PedirAJarvis } from "@/components/resumen/pedir-a-jarvis";
import { PropuestaEnLugar } from "@/components/resumen/propuesta-en-lugar";
import "./en-lugar.css";

type Estado = { fase: "cargando" } | { fase: "error"; mensaje: string } | { fase: "lista"; items: ItemLista[]; total: number | null };

/** Pide a una ruta del panel. Si el pedido no llegó, el texto es propio (el del navegador sale en inglés); lo que contesta el servidor se muestra como viene. */
export async function pedirAlPanel(url: string, opciones: RequestInit, respaldo: string) {
  const res = await fetch(url, opciones).catch(() => {
    throw new Error(MENSAJE_SIN_CONEXION);
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error ?? respaldo);
  return data;
}

/**
 * Lista corta de quiénes hay detrás de una cifra, con las acciones ahí mismo (22/11): responder (abre el
 * chat), tomar el chat, derivar, descartar con motivo, confirmar o descartar propuestas. Se carga al abrir,
 * de un perfil por vez. Cada acción usa las mismas rutas del panel de siempre (que validan todo en el
 * servidor); acá solo se pide el motivo o el destinatario antes de confirmar.
 */
export function ListaEnLugar({ slug, clave, pedido, hrefPantalla, alCambiar }: { slug: SlugPerfil; clave: ClaveLista; pedido: string; hrefPantalla: string; alCambiar?: (quedan: number) => void }) {
  const [estado, setEstado] = useState<Estado>({ fase: "cargando" });
  const [aviso, setAviso] = useState<string | null>(null);
  const aCargar = useRef(0);
  const caja = useRef<HTMLDivElement>(null);
  const cuidarFoco = useRef(false);

  const cargar = useCallback(async () => {
    const n = ++aCargar.current;
    setEstado({ fase: "cargando" });
    try {
      const data = await pedirAlPanel(`/api/resumen/lista?perfil=${encodeURIComponent(slug)}&clave=${clave}`, { cache: "no-store" }, "No se pudo leer la lista.");
      if (n !== aCargar.current) return;
      setEstado({ fase: "lista", items: data.items ?? [], total: data.total ?? null });
    } catch (e) {
      if (n === aCargar.current) setEstado({ fase: "error", mensaje: (e as Error).message });
    }
  }, [slug, clave]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  // El control que se usó desaparece (al cargar o al resolver la ficha) y el foco caía al principio de la página: queda en la lista.
  useEffect(() => {
    if (!cuidarFoco.current) return;
    cuidarFoco.current = false;
    if (document.activeElement === document.body) caja.current?.focus({ preventScroll: true });
  }, [estado]);

  const recargar = () => {
    cuidarFoco.current = true;
    void cargar();
  };

  const quitar = (id: string, mensaje: string) => {
    cuidarFoco.current = true;
    setAviso(mensaje);
    setEstado((e) => {
      if (e.fase !== "lista") return e;
      const items = e.items.filter((x) => x.id !== id);
      alCambiar?.(items.length);
      return { ...e, items, total: e.total === null ? null : Math.max(0, e.total - 1) };
    });
  };

  return (
    <div ref={caja} tabIndex={-1} className="rs-lista" aria-busy={estado.fase === "cargando"}>
      <p role="status" aria-live="polite" className={aviso ? "rs-aviso" : "sr-only"}>
        {aviso ?? ""}
      </p>
      {estado.fase === "cargando" ? (
        <ul className="rs-lista__items" aria-label="Cargando">
          {[0, 1, 2].map((i) => (
            <li key={i} className="rs-esqueleto" aria-hidden="true" />
          ))}
        </ul>
      ) : null}
      {estado.fase === "error" ? (
        <div className="rs-vacio" role="alert">
          <p>{estado.mensaje}</p>
          <button type="button" className="rs-btn" onClick={recargar}>
            Reintentar
          </button>
        </div>
      ) : null}
      {estado.fase === "lista" && estado.items.length === 0 ? <SinNadaALaVista clave={clave} total={estado.total} alCargar={recargar} /> : null}
      {estado.fase === "lista" && estado.items.length > 0 ? (
        <>
          <ul className="rs-lista__items">
            {estado.items.map((it, i) => (
              <li key={it.id} className="rs-item" style={{ ["--i" as string]: i }}>
                {clave === "propuestas" && it.propuesta ? <PropuestaEnLugar p={it.propuesta} alResolver={(m) => quitar(it.id, m)} /> : <Item it={it} slug={slug} clave={clave} alQuitar={quitar} />}
              </li>
            ))}
          </ul>
          {estado.total !== null && estado.total > estado.items.length ? <p className="rs-nota rs-nota--izq">Se muestran {estado.items.length} de {estado.total}. El resto está en la pantalla completa.</p> : null}
        </>
      ) : null}
      <div className="rs-lista__pie">
        <Link href={hrefPantalla} prefetch={false} className="rs-btn">
          Abrir pantalla completa
        </Link>
        <PedirAJarvis pedido={pedido} className="rs-btn rs-btn--jarvis">
          Pedile a Jarvis
        </PedirAJarvis>
        <button type="button" className="rs-btn" onClick={() => void cargar()}>
          Actualizar
        </button>
      </div>
    </div>
  );
}

/** Sin nada a la vista: «no queda nadie» solo si el total lo comprobó (null = no se pudo leer; más de cero = lista más larga que lo visible). */
export function SinNadaALaVista({ clave, total, alCargar }: { clave: ClaveLista; total: number | null; alCargar: () => void }) {
  const personas = clave === "esperan" || clave === "sinDerivar";
  if (total === 0) return <p className="rs-vacio rs-vacio--ok">No queda {personas ? "nadie" : "nada"} en esta lista.</p>;
  const sinComprobar = total === null;
  return (
    <div className="rs-vacio" role={sinComprobar ? "alert" : undefined}>
      <p>
        {sinComprobar
          ? `No se pudo comprobar si queda ${personas ? "alguien" : "algo"} en esta lista.`
          : `${total === 1 ? "Queda 1" : `Quedan ${total}`} en esta lista. Traé lo que sigue o abrí la pantalla completa.`}
      </p>
      <button type="button" className="rs-btn" onClick={alCargar}>
        {sinComprobar ? "Reintentar" : "Ver lo que sigue"}
      </button>
    </div>
  );
}

function Item({ it, slug, clave, alQuitar }: { it: ItemLista; slug: SlugPerfil; clave: ClaveLista; alQuitar: (id: string, mensaje: string) => void }) {
  const [modo, setModo] = useState<null | "descartar" | "derivar">(null);
  const [texto, setTexto] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tomado, setTomado] = useState(false);
  const idCampo = useId();
  const campo = modo && CAMPOS_ACCION[modo];
  const puedeAccionar = (clave === "esperan" || clave === "sinDerivar") && !!it.oportunidadId;

  /** Lo que contestó el servidor, o null si no se pudo (el motivo queda a la vista). */
  async function llamar(url: string, cuerpo: unknown): Promise<{ sin_cambios?: boolean } | null> {
    setOcupado(true);
    setError(null);
    try {
      return await pedirAlPanel(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) }, "No se pudo hacer. Probá de nuevo.");
    } catch (e) {
      setError((e as Error).message);
      return null;
    } finally {
      setOcupado(false);
    }
  }

  async function tomar() {
    if (!it.conversationId) return;
    if (await llamar(`/api/conversations/${it.conversationId}/toggle-ai`, { ai_enabled: false, perfil: slug })) setTomado(true);
  }
  async function confirmarDescarte() {
    if (texto.trim().length < 3) return setError("Escribí el motivo (unas palabras alcanzan).");
    const r = await llamar(`/api/oportunidades/${it.oportunidadId}`, { accion: "perder", motivo: texto.trim() });
    if (r) alQuitar(it.id, avisoDescartado(it.nombre, r.sin_cambios));
  }
  async function confirmarDerivar() {
    const r = await llamar(`/api/oportunidades/${it.oportunidadId}`, { accion: "derivar", destinatario: texto.trim() || undefined });
    if (r) alQuitar(it.id, avisoDerivado(it.nombre, r.sin_cambios));
  }

  return (
    <div className="rs-item__caja">
      <div className="rs-item__quien">
        <b>{it.nombre}</b>
        <span>{tomado ? "Chat tomado: la IA quedó apagada y vos atendés." : it.detalle}</span>
      </div>
      {campo === null ? (
        <div className="rs-item__acciones">
          {it.chatHref ? (
            <Link href={it.chatHref} prefetch={false} className="rs-btn rs-btn--jarvis">
              {clave === "sinDerivar" ? "Abrir chat" : "Responder"}
              <span className="sr-only"> a {it.nombre}</span>
            </Link>
          ) : null}
          {clave === "esperan" && it.conversationId && !tomado ? (
            <button type="button" className="rs-btn" disabled={ocupado} onClick={tomar}>
              {ocupado ? "Tomando…" : "Tomar el chat"}
              <span className="sr-only"> de {it.nombre}</span>
            </button>
          ) : null}
          {clave === "sinDerivar" && puedeAccionar ? (
            <button type="button" className="rs-btn" onClick={() => { setModo("derivar"); setTexto(""); setError(null); }}>
              Marcar como derivado<span className="sr-only"> a {it.nombre}</span>
            </button>
          ) : null}
          {puedeAccionar ? (
            <button type="button" className="rs-btn rs-btn--suave" onClick={() => { setModo("descartar"); setTexto(""); setError(null); }}>
              Descartar<span className="sr-only"> a {it.nombre}</span>
            </button>
          ) : null}
          {it.fichaHref ? (
            <Link href={it.fichaHref} prefetch={false} className="rs-btn rs-btn--suave">
              {clave === "alertas" ? "Ver" : "Ficha"}
              <span className="sr-only"> de {it.nombre}</span>
            </Link>
          ) : null}
        </div>
      ) : (
        <div className="rs-item__form">
          <label htmlFor={idCampo} className="rs-etq">
            {campo.etiqueta}
          </label>
          <input id={idCampo} className="rs-input" value={texto} maxLength={campo.tope} onChange={(e) => setTexto(e.target.value)} autoFocus placeholder={campo.ejemplo} aria-describedby={campo.nota ? `${idCampo}-nota` : undefined} />
          {campo.nota ? (
            <p id={`${idCampo}-nota`} className="rs-nota rs-nota--izq">
              {campo.nota}
            </p>
          ) : null}
          <div className="rs-item__acciones">
            <button type="button" className="rs-btn rs-btn--jarvis" disabled={ocupado} onClick={modo === "descartar" ? confirmarDescarte : confirmarDerivar}>
              {ocupado ? "Guardando…" : campo.confirmar}
            </button>
            <button type="button" className="rs-btn" disabled={ocupado} onClick={() => { setModo(null); setError(null); }}>
              Cancelar
            </button>
          </div>
        </div>
      )}
      {error ? (
        <p role="alert" className="rs-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
