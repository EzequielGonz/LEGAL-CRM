"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { SLUGS_PERFIL, marcaDe, type SlugPerfil } from "@/lib/marca";
import { DESTINOS, prepararBorrador } from "@/lib/cerebro/traspaso";
import type { LecturaCentral } from "@/lib/cerebro/nucleo/vinculos";
import { OrbitaCentral } from "@/components/ui/orbita-central";

const VISTAS = { manual: "Mi trabajo", asistido: "Con IA", empresa: "Empresa" };
type Vista = keyof typeof VISTAS;
const FECHA = new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "America/Argentina/Buenos_Aires" });

export function CentroTrabajo({ children, nombres, beta }: {
  children: ReactNode;
  nombres: Partial<Record<SlugPerfil, string>>;
  beta: boolean;
}) {
  const [vista, cambiar] = useState<Vista>("manual");
  const [perfil, filtrar] = useState<SlugPerfil | null>(null);
  const [texto, editar] = useState("");
  const [consulta, buscar] = useState("");
  const [datos, actualizar] = useState<LecturaCentral | null>(null);
  const [error, avisar] = useState("");
  const [intento, repetir] = useState(0);
  const caja = useRef<HTMLInputElement>(null);
  const nombre = (p: SlugPerfil | null) => p ? nombres[p] ?? marcaDe(p).nombre : "Todo el panel";
  useEffect(() => {
    const alNavegar = () => {
      const hash = location.hash;
      cambiar(hash === "#empresa" ? "empresa" : hash === "#central" ? "asistido" : "manual");
    };
    alNavegar();
    window.addEventListener("hashchange", alNavegar);
    return () => window.removeEventListener("hashchange", alNavegar);
  }, []);

  const leer = vista !== "manual" || !!consulta;
  useEffect(() => {
    if (!leer) return;
    const abortar = new AbortController();
    actualizar(null);
    avisar("");
    fetch("/api/cerebro/central", {
      method: "POST", signal: abortar.signal, cache: "no-store",
      headers: { "Content-Type": "application/json" }, body: JSON.stringify({ texto: consulta, perfil }),
    }).then(async res => {
      const cuerpo = await res.json();
      if (!res.ok) throw new Error(cuerpo.error || "No se pudo consultar el panel.");
      if (!abortar.signal.aborted) actualizar(cuerpo);
    }).catch(e => {
      if (!abortar.signal.aborted) avisar(e instanceof SyntaxError ? "Volvé a ingresar al panel." : "No se pudo leer el panel. " + e.message);
    });
    return () => abortar.abort();
  }, [leer, perfil, consulta, intento]);

  function abrir(v: Vista) {
    cambiar(v);
    if (v !== "asistido") {
      buscar("");
      editar("");
    }
    history.replaceState(history.state, "", location.pathname + location.search + ({ manual: "", empresa: "#empresa", asistido: "#central" })[v]);
  }
  function delegar(destino: keyof typeof DESTINOS, tarea: string, rubro: SlugPerfil | null) {
    // Solo referencias, sin copiar el contenido de la memoria ni enviar ninguna orden.
    const pedido = (rubro ? "Perfil " + nombre(rubro) + ". " : "") + tarea;
    if (!prepararBorrador(destino, { texto: pedido, perfil: rubro })) {
      avisar("No se pudo preparar el borrador. Quitá datos personales y claves, y revisá el almacenamiento del navegador.");
      return;
    }
    window.location.assign(DESTINOS[destino] + "#borrador-central");
  }
  const actividad = datos?.actividad.filter(e => e.origen === vista) ?? [];
  return (
    <>
      <section id="central" className="central" aria-labelledby="titulo-central">
        <div className="central-intro">
          <div>
            <p className="central-etiqueta">Panel central {beta && <span>Vista previa · Solo lectura</span>}</p>
            <h1 id="titulo-central">{vista === "manual" ? "Atención de hoy" : vista === "asistido" ? "Asistente del panel" : "Actividad de la empresa"}</h1>
            <p>{vista === "manual" ? "Elegí un negocio para responder, revisar captaciones o derivar." : vista === "asistido" ? "Buscá en la memoria y el mapa del proyecto. Después elegí con quién seguir." : "Revisá lo que hicieron los agentes y qué quedó pendiente."}</p>
          </div>
          <OrbitaCentral />
        </div>
        <div className="central-barra">
          <div role="group" aria-label="Área de trabajo" className="central-vistas">
            {(Object.keys(VISTAS) as Vista[]).map(v => <button key={v} type="button" aria-pressed={v === vista} onClick={() => abrir(v)}>{VISTAS[v]}</button>)}
          </div>
          {vista === "manual" ? <button className="central-lupa" type="button" onClick={() => { abrir("asistido"); requestAnimationFrame(() => caja.current?.focus()); }}>
            <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><circle cx="8" cy="8" r="6"/><path d="m13 13 5 5"/></svg>
            Buscar en el Cerebro
          </button> :
            <select aria-label="Filtrar por negocio" className="central-filtro" value={perfil ?? ""} onChange={e => { actualizar(null); filtrar((e.target.value || null) as SlugPerfil | null); }}>
              <option value="">Todos los negocios</option>
              {SLUGS_PERFIL.filter(p => nombres[p]).map(p => <option key={p} value={p}>{nombre(p)}</option>)}
            </select>}
        </div>
        {vista === "asistido" && (
          <div className="central-pedido">
            <form role="search" onSubmit={e => { e.preventDefault(); if (!texto.trim()) return; actualizar(null); buscar(texto.trim()); repetir(n => n+1); }}>
              <input ref={caja} type="search" value={texto} maxLength={320} aria-label="Consultar memoria y código" placeholder="Ej. ¿Cómo se registra una captación?" onChange={e => { editar(e.target.value); if (!e.target.value.trim()) buscar(""); }} />
              <button className="pm-boton pm-boton--primario" disabled={!texto.trim()}>Buscar</button>
            </form>
            <p>La búsqueda no consume créditos. {datos?.piezas != null && <span>{datos.piezas.toLocaleString("es-AR")} referencias indexadas.</span>}</p>
            {consulta && datos && <>
              <h2>Resultados para «{consulta}»</h2>
              {!datos.resultados.length && <p>No hay coincidencias. Probá con una palabra o el nombre de un archivo.</p>}
              <ul className="central-fuentes">
                {datos.resultados.map((r,i) => <li key={i}>
                  <a href={r.href} target={r.externo ? "_blank" : undefined} rel={r.externo ? "noopener noreferrer" : undefined}>
                    <span className="central-etiqueta">{r.tipo} {r.externo ? "↗" : "→"}</span><strong>{r.nombre}</strong>
                    <small>{r.referencia}</small>{r.extracto && <p>{r.extracto}</p>}
                  </a>
                </li>)}
              </ul>
            </>}
            <div className="central-destinos">
              {(Object.keys(DESTINOS) as Array<keyof typeof DESTINOS>).map(d => <button key={d} type="button" className="pm-boton" disabled={!texto.trim()} onClick={() => delegar(d, texto.trim(), perfil)}>{d === "Oficina" ? "Preparar tarea" : "Seguir en " + d} <span aria-hidden="true">→</span></button>)}
            </div>
            <p>Se abre un borrador editable. Revisalo antes de enviar.</p>
          </div>
        )}
        {vista !== "manual" && (
          <div className="central-historia">
            <div className="central-top"><h2>Actividad reciente</h2><button type="button" className="pm-boton pm-boton--fantasma" onClick={() => repetir(n => n+1)}>Actualizar</button></div>
            {error ? <p role="alert">{error}</p> : !datos ? <p role="status">Consultando el Cerebro…</p> : <>
              {datos.avisos.map(a => <p key={a} role="status">{a}</p>)}
              {!actividad.length && !datos.avisos.length && <p>No hay actividad de esta sección entre las últimas 60 anotaciones.</p>}
              {actividad.slice(0,12).map((a,i) => <article key={i}>
                <div><strong>{a.pieza}</strong><small>{nombre(a.perfil)} · {FECHA.format(new Date(a.fecha))}</small></div>
                <div><p>{a.detalle}</p>{a.pendiente && <small>{a.pendiente}</small>}</div>
                <button type="button" className="pm-boton" onClick={() => delegar("Jarvis", "Revisá esta anotación y proponé el siguiente paso. " + a.detalle, a.perfil)}>Ver con Jarvis</button>
              </article>)}
            </>}
            <nav><Link href="/oficina" prefetch={false}>Ir a la Oficina →</Link><Link href="/cerebro" prefetch={false}>Abrir el Cerebro →</Link></nav>
          </div>
        )}
      </section>
      <div hidden={vista !== "manual"} className="central-negocios">{children}</div>
    </>
  );
}
