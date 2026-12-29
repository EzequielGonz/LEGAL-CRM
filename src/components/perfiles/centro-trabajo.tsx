"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Boton } from "@/components/premium/boton";
import { MAX_CONSULTA_CENTRAL, VISTAS_CENTRAL, hashDeVista, pedidoCentral, vistaDeHash, type LecturaCentral, type VistaCentral } from "@/lib/cerebro/central";
import { DESTINOS_BORRADOR, MAX_BORRADOR, direccionDeBorrador, prepararBorrador, type DestinoBorrador } from "@/lib/cerebro/traspaso";
import { avisoTextoLargo } from "@/lib/jarvis/largo";
import { SLUGS_PERFIL, esSlugPerfil, marcaDe, type SlugPerfil } from "@/lib/marca";
import "./centro-trabajo.css";

/** 20/12 (ola 2): el error dice qué hacer, y el botón «Actualizar» está a la vista junto al aviso. */
const MENSAJE_SIN_CONSULTA = "No se pudo consultar el Cerebro. Revisá la conexión y tocá Actualizar.";

const FECHA = new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "America/Argentina/Buenos_Aires" });
const TEXTO_DESTINO: Record<DestinoBorrador, string> = { Jarvis: "Seguir en Jarvis", Claude: "Seguir en Claude", Oficina: "Preparar tarea en la Oficina" };
const INTRO: Record<Exclude<VistaCentral, "manual">, string> = {
  asistido: "Buscá en la memoria y en el mapa del código de un negocio. Después elegí con quién seguir: se abre con el pedido escrito y nada se envía solo.",
  empresa: "Lo que hicieron solos los agentes de la empresa en un negocio y qué quedó pendiente.",
};
const NEGOCIO_GUARDADO = "central:negocio";

/**
 * Centro de trabajo de /perfiles (19/12, rescate de la rama de Codex). «Mi trabajo» muestra las
 * tarjetas de cada negocio; «Con IA» busca en la memoria y el mapa de Graphify (solo lectura, sin
 * créditos) y deja un borrador editable para Jarvis, Claude o la Oficina; «Empresa» lista lo que
 * hicieron los agentes. Rubros separados: sin negocio elegido no se busca ni se lee actividad.
 */
export function CentroTrabajo({ children, nombres }: { children: ReactNode; nombres: Partial<Record<SlugPerfil, string>> }) {
  const [vista, setVista] = useState<VistaCentral>("manual");
  const [perfil, setPerfil] = useState<SlugPerfil | null>(null);
  const [texto, setTexto] = useState("");
  const [consulta, setConsulta] = useState("");
  const [datos, setDatos] = useState<LecturaCentral | null>(null);
  const [error, setError] = useState("");
  const [avisoBorrador, setAvisoBorrador] = useState("");
  const [intento, setIntento] = useState(0);
  const caja = useRef<HTMLInputElement>(null);
  const negocios = SLUGS_PERFIL.filter((p) => nombres[p]);
  const nombre = (p: SlugPerfil) => nombres[p] ?? marcaDe(p).nombre;

  // La vista sale de la dirección (/perfiles#central, /perfiles#empresa) y el negocio, de esta pestaña.
  // «hashchange» llega con los saltos al ancla (también los de la paleta, que avisa a mano) y «popstate»,
  // con atrás y adelante, aunque el navegador no avise el cambio de ancla (19/12, revisión).
  useEffect(() => {
    const alNavegar = () => setVista(vistaDeHash(window.location.hash));
    alNavegar();
    window.addEventListener("hashchange", alNavegar);
    window.addEventListener("popstate", alNavegar);
    try {
      const guardado = window.sessionStorage.getItem(NEGOCIO_GUARDADO);
      if (esSlugPerfil(guardado)) setPerfil(guardado);
    } catch {
      /* sin almacenamiento: se elige cada vez */
    }
    return () => {
      window.removeEventListener("hashchange", alNavegar);
      window.removeEventListener("popstate", alNavegar);
    };
  }, []);

  const leer = vista !== "manual" && perfil !== null;
  useEffect(() => {
    if (!leer) return;
    const corte = new AbortController();
    setDatos(null);
    setError("");
    fetch("/api/cerebro/central", {
      method: "POST",
      signal: corte.signal,
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ texto: consulta, perfil }),
    })
      .then(async (res) => {
        const cuerpo = await res.json().catch(() => null);
        if (!cuerpo) throw new Error(res.status === 401 ? "Volvé a ingresar al panel." : MENSAJE_SIN_CONSULTA);
        if (!res.ok) throw new Error(cuerpo.error || MENSAJE_SIN_CONSULTA);
        if (!corte.signal.aborted) setDatos(cuerpo as LecturaCentral);
      })
      .catch((e) => {
        if (!corte.signal.aborted) setError(e instanceof Error && e.message ? e.message : MENSAJE_SIN_CONSULTA);
      });
    return () => corte.abort();
  }, [leer, perfil, consulta, intento]);

  function abrir(v: VistaCentral) {
    setVista(v);
    setAvisoBorrador("");
    if (v !== "asistido") {
      setConsulta("");
      setTexto("");
    }
    // Con estado nulo, Next adopta la dirección nueva; con el suyo la tomaba por propia y en su próxima
    // actualización volvía a escribir la anterior, sin el ancla.
    history.replaceState(null, "", window.location.pathname + window.location.search + hashDeVista(v));
  }

  function elegir(valor: string) {
    const p = esSlugPerfil(valor) ? valor : null;
    setPerfil(p);
    setDatos(null);
    setAvisoBorrador("");
    try {
      if (p) window.sessionStorage.setItem(NEGOCIO_GUARDADO, p);
    } catch {
      /* sin almacenamiento */
    }
    // Con IA: elegido el negocio, el cursor va a la búsqueda.
    if (p && vista === "asistido") window.requestAnimationFrame(() => caja.current?.focus());
  }

  function buscar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const t = texto.trim();
    const largo = avisoTextoLargo(t, MAX_CONSULTA_CENTRAL);
    setAvisoBorrador(largo);
    if (!t || largo) return;
    setConsulta(t);
    setIntento((n) => n + 1);
  }

  // Solo prepara el borrador y abre la pantalla: allá queda escrito para revisarlo. Nada se envía solo.
  function delegar(destino: DestinoBorrador, tarea: string) {
    if (!perfil || !tarea.trim()) return;
    const pedido = pedidoCentral(nombre(perfil), tarea);
    const largo = avisoTextoLargo(pedido, MAX_BORRADOR);
    if (largo) return setAvisoBorrador(largo);
    if (!prepararBorrador(destino, { texto: pedido, perfil })) {
      setAvisoBorrador("No se pudo preparar el borrador. Quitá datos personales y claves, o revisá que el navegador permita guardar en esta pestaña.");
      return;
    }
    window.location.assign(direccionDeBorrador(destino, perfil));
  }

  const actividad = vista === "manual" ? [] : (datos?.actividad ?? []).filter((a) => a.origen === vista);

  return (
    <>
      <section id="central" className="central" aria-label="Centro de trabajo">
        <div className="central-barra">
          <div role="group" aria-label="Cómo querés trabajar" className="central-vistas">
            {(Object.keys(VISTAS_CENTRAL) as VistaCentral[]).map((v) => (
              <button key={v} type="button" aria-pressed={v === vista} onClick={() => abrir(v)}>
                {VISTAS_CENTRAL[v]}
              </button>
            ))}
          </div>
          {vista !== "manual" ? (
            <label className="central-negocio">
              <span>Negocio</span>
              <select value={perfil ?? ""} onChange={(e) => elegir(e.target.value)}>
                <option value="" disabled>
                  Elegí un negocio
                </option>
                {negocios.map((p) => (
                  <option key={p} value={p}>
                    {nombre(p)}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </div>

        {vista !== "manual" ? (
          <div className="central-intro">
            <h2>{vista === "asistido" ? "Con IA" : "Actividad de la empresa"}</h2>
            <p>{INTRO[vista]}</p>
          </div>
        ) : null}

        {vista !== "manual" && !perfil ? (
          <p className="central-aviso" role="status">
            Elegí un negocio para {vista === "asistido" ? "buscar en su memoria y su código" : "ver su actividad"}. Los negocios no se mezclan.
          </p>
        ) : null}

        {(vista !== "manual" && perfil && error) || avisoBorrador ? (
          <p className="central-aviso central-aviso--error" role="alert">
            {avisoBorrador || error}
            {/* 20/12 (ola 2): la solución a la vista; antes «Actualizar» solo estaba dentro del panel de actividad. */}
            {error && !avisoBorrador ? (
              <Boton variante="secundario" tamano="sm" className="ml-3" onClick={() => setIntento((n) => n + 1)}>
                Actualizar
              </Boton>
            ) : null}
          </p>
        ) : null}

        {vista === "asistido" && perfil ? (
          <div className="central-panel">
            <form role="search" className="central-busqueda" onSubmit={buscar}>
              <label className="sr-only" htmlFor="central-consulta">
                Buscar en la memoria y el código de {nombre(perfil)}
              </label>
              <input
                id="central-consulta"
                ref={caja}
                type="search"
                value={texto}
                placeholder="Ej.: ¿Cómo se registra una captación?"
                onChange={(e) => {
                  setTexto(e.target.value);
                  if (!e.target.value.trim()) setConsulta("");
                }}
              />
              <Boton variante="primario" tipo="submit" deshabilitado={!texto.trim()}>
                Buscar
              </Boton>
            </form>
            <p className="central-nota">
              Buscar no gasta créditos ni llama a ningún modelo.
              {datos?.piezas != null ? ` ${datos.piezas.toLocaleString("es-AR")} referencias en el mapa del código.` : ""}
            </p>
            {consulta && datos ? (
              <>
                <h3>Resultados para «{consulta}»</h3>
                {datos.resultados.length === 0 ? <p className="central-nota">No hay coincidencias en {nombre(perfil)}. Probá con una palabra o el nombre de un archivo.</p> : null}
                <ul className="central-fuentes">
                  {datos.resultados.map((r, i) => (
                    <li key={`${i}:${r.referencia}`}>
                      {r.externo ? (
                        <a href={r.href} target="_blank" rel="noopener noreferrer">
                          <span className="central-etiqueta">{r.tipo}</span>
                          <strong>{r.nombre}</strong>
                          <small>{r.referencia}</small>
                          <span className="sr-only"> (se abre en una pestaña nueva)</span>
                        </a>
                      ) : (
                        <Link href={r.href} prefetch={false}>
                          <span className="central-etiqueta">{r.tipo}</span>
                          <strong>{r.nombre}</strong>
                          <small>{r.referencia}</small>
                          {r.extracto ? <p>{r.extracto}</p> : null}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
            <div className="central-destinos">
              {DESTINOS_BORRADOR.map((d) => (
                <Boton key={d} deshabilitado={!texto.trim()} onClick={() => delegar(d, texto)}>
                  {TEXTO_DESTINO[d]} <span aria-hidden="true">→</span>
                </Boton>
              ))}
            </div>
            <p className="central-nota">Se abre con el pedido escrito para que lo revises antes de enviarlo.</p>
          </div>
        ) : null}

        {vista !== "manual" && perfil ? (
          <div className="central-panel">
            <div className="central-top">
              <h3>Actividad reciente · {nombre(perfil)}</h3>
              <Boton variante="fantasma" tamano="sm" onClick={() => setIntento((n) => n + 1)}>
                Actualizar
              </Boton>
            </div>
            {!datos ? (
              error ? null : (
                <p role="status" className="central-nota">
                  Consultando el Cerebro…
                </p>
              )
            ) : (
              <>
                {datos.avisos.map((a) => (
                  <p key={a} role="status" className="central-nota">
                    {a}
                  </p>
                ))}
                {actividad.length === 0 && datos.avisos.length === 0 ? (
                  <p className="central-nota">No hay actividad de esta vista entre las últimas 60 anotaciones de {nombre(perfil)}.</p>
                ) : null}
                <ul className="central-actividad">
                  {actividad.slice(0, 12).map((a, i) => (
                    <li key={`${a.fecha}-${i}`}>
                      <div>
                        <strong>{a.pieza}</strong>
                        <small>
                          {a.perfil ? nombre(a.perfil) : "General del panel"} · <time dateTime={a.fecha}>{FECHA.format(new Date(a.fecha))}</time>
                        </small>
                      </div>
                      <div>
                        <p>{a.detalle}</p>
                        {a.pendiente ? <small>Pendiente: {a.pendiente}</small> : null}
                      </div>
                      <Boton tamano="sm" onClick={() => delegar("Jarvis", `Revisá esta anotación y proponé el siguiente paso, sin cambiar nada todavía: «${a.detalle}»`)}>
                        Seguir con Jarvis
                      </Boton>
                    </li>
                  ))}
                </ul>
              </>
            )}
            <nav aria-label="Más herramientas" className="central-enlaces">
              <Link href="/oficina" prefetch={false}>
                Ir a la Oficina <span aria-hidden="true">→</span>
              </Link>
              <Link href="/cerebro" prefetch={false}>
                Abrir el Cerebro <span aria-hidden="true">→</span>
              </Link>
            </nav>
          </div>
        ) : null}
      </section>
      <div hidden={vista !== "manual"} className="central-negocios">
        {children}
      </div>
    </>
  );
}
