"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { useDialogo } from "@/components/ui/use-dialogo";
import { abrirAsistente } from "@/lib/asistente/eventos";
import { aplicarModo, leerModo as leerModoColor } from "@/components/ui/selector-modo";
import { EVENTO_BUSCAR, modoTutorialActual, cambiarModoTutorial, menuDeLaPantalla, perfilDeLaPantalla, verRecorrido } from "@/components/ayuda/eventos";
import {
  agruparResultados,
  anuncioResultados,
  cambioDeAncla,
  debeBuscarEnServidor,
  destinoDeResultado,
  esAtajoBuscar,
  filtrarLocales,
  indiceActivo,
  itemsLocales,
  moverIndice,
  ordenVisible,
  type ResultadoPaleta,
} from "@/lib/paleta-busqueda";
import type { SlugPerfil } from "@/lib/marca";
import type { MenuPersonal } from "@/lib/personalizacion/menu";
import { irAlAncla } from "@/lib/ancla";

/**
 * Búsqueda con Ctrl+K o Cmd+K (B1). Diálogo accesible: el campo es un `combobox` que maneja una `listbox`
 * con las flechas (la opción activa se anuncia con aria-activedescendant), Enter abre, Escape cierra y el
 * foco vuelve a donde estaba. Pantallas y acciones salen del menú del perfil (en el navegador); contactos,
 * chats y campañas los busca el servidor, filtrados por el rubro del perfil.
 */
export function PaletaBusqueda() {
  const [abierta, setAbierta] = useState(false);
  const [slug, setSlug] = useState<SlugPerfil | null>(null);
  const [menu, setMenu] = useState<MenuPersonal | null>(null);
  const [q, setQ] = useState("");
  const [remotos, setRemotos] = useState<ResultadoPaleta[]>([]);
  const [buscando, setBuscando] = useState(false);
  const [intento, setIntento] = useState(0);
  const [error, setError] = useState(false);
  // 11/12: la opción activa por id (ver indiceActivo).
  const [activoId, setActivoId] = useState<string | null>(null);
  const [tutorial, setTutorial] = useState(false);
  const router = useRouter();
  const idLista = useId();
  const idTitulo = useId();
  const cerrar = useCallback(() => setAbierta(false), []);
  const ref = useDialogo<HTMLDivElement>(abierta, cerrar, { enfocarPrimero: true });

  const abrir = useCallback(() => {
    setSlug(perfilDeLaPantalla());
    setMenu(menuDeLaPantalla());
    setTutorial(modoTutorialActual());
    setQ("");
    setRemotos([]);
    setError(false);
    setActivoId(null);
    setAbierta(true);
  }, []);

  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      if (!esAtajoBuscar(e)) return;
      e.preventDefault();
      if (abierta) cerrar();
      else abrir();
    };
    window.addEventListener("keydown", alTeclear);
    window.addEventListener(EVENTO_BUSCAR, abrir);
    return () => {
      window.removeEventListener("keydown", alTeclear);
      window.removeEventListener(EVENTO_BUSCAR, abrir);
    };
  }, [abierta, abrir, cerrar]);

  // Contactos, chats y campañas: al servidor, con una pausa corta y cancelando el pedido anterior.
  useEffect(() => {
    if (!abierta || !slug || !debeBuscarEnServidor(q)) {
      setRemotos([]);
      setBuscando(false);
      return;
    }
    const control = new AbortController();
    setBuscando(true);
    const t = window.setTimeout(() => {
      fetch(`/api/buscar?perfil=${encodeURIComponent(slug)}&q=${encodeURIComponent(q)}`, { signal: control.signal, cache: "no-store" })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
        .then((d) => {
          setRemotos(Array.isArray(d?.resultados) ? d.resultados : []);
          setError(false);
        })
        .catch((e) => {
          if (e?.name === "AbortError") return;
          setRemotos([]);
          setError(true);
        })
        .finally(() => {
          if (!control.signal.aborted) setBuscando(false);
        });
    }, 200);
    return () => {
      window.clearTimeout(t);
      control.abort();
    };
  }, [abierta, slug, q, intento]);

  // 11/12: el modo de color actual, para que la acción diga «Pasar a modo claro» u «oscuro».
  const modoColor = useMemo(() => (abierta && typeof document !== "undefined" && document.documentElement.dataset.modo === "claro" ? "claro" : "oscuro"), [abierta]);
  const locales = useMemo(() => filtrarLocales(itemsLocales(slug, tutorial, modoColor, menu), q, q.trim() ? 8 : 10), [slug, tutorial, modoColor, menu, q]);
  const grupos = useMemo(() => agruparResultados([...remotos, ...locales], q.trim().length > 0), [remotos, locales, q]);
  const lista = useMemo(() => ordenVisible(grupos), [grupos]);
  const indice = indiceActivo(lista, activoId);
  const actual = indice >= 0 ? lista[indice] : null;
  const idOpcion = (r: ResultadoPaleta) => `${idLista}-${r.id.replace(/[^a-zA-Z0-9_-]/g, "_")}`;

  const listaRef = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (!actual) return;
    document.getElementById(idOpcion(actual))?.scrollIntoView({ block: "nearest" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actual?.id]);

  const elegir = (r: ResultadoPaleta) => {
    setAbierta(false);
    if (r.accion === "jarvis") return window.setTimeout(() => abrirAsistente(), 0);
    if (r.accion === "tutorial") {
      const nuevo = !modoTutorialActual();
      cambiarModoTutorial(nuevo);
      if (nuevo) window.setTimeout(verRecorrido, 0);
      return;
    }
    if (r.accion === "recorrido") return window.setTimeout(verRecorrido, 0);
    if (r.accion === "modo") return aplicarModo(leerModoColor() === "oscuro" ? "claro" : "oscuro");
    if (r.href && r.externo) {
      window.open(r.href, "_blank", "noopener,noreferrer");
      return;
    }
    if (r.href) {
      // Misma página y solo cambia el ancla (p. ej. /perfiles → /perfiles#central): router.push no avisaría
      // «hashchange» y la vista elegida por el ancla no cambiaría. Se salta como el navegador, con aviso.
      const ancla = cambioDeAncla(r.href, window.location.href);
      if (ancla !== null) irAlAncla(ancla);
      else router.push(destinoDeResultado(r, window.location.pathname + window.location.search));
    }
  };

  const alTeclearCampo = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp" || ((e.key === "Home" || e.key === "End") && e.ctrlKey)) {
      e.preventDefault();
      setActivoId(lista[moverIndice(indice, lista.length, e.key)]?.id ?? null);
    } else if (e.key === "Enter" && actual) {
      e.preventDefault();
      elegir(actual);
    }
  };

  if (!abierta) return null;
  const hayTexto = q.trim().length > 0;
  return createPortal(
    <div data-portal-dialogo="" className="paleta-capa">
      <div data-no-inerte="" className="paleta-velo" aria-hidden="true" onClick={cerrar} />
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={idTitulo} className="paleta" tabIndex={-1}>
        <h2 id={idTitulo} className="sr-only">
          {slug ? "Buscar en este perfil" : "Buscar en el panel"}
        </h2>
        <div className="paleta-campo">
          <svg aria-hidden="true" viewBox="0 0 20 20" className="paleta-lupa">
            <circle cx="9" cy="9" r="6" fill="none" stroke="currentColor" strokeWidth="1.8" />
            <path d="M13.5 13.5 17 17" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          <input
            type="text"
            role="combobox"
            aria-expanded={lista.length > 0}
            aria-controls={idLista}
            aria-autocomplete="list"
            aria-activedescendant={actual ? idOpcion(actual) : undefined}
            aria-label={slug ? "Buscar contactos, chats, campañas y pantallas de este perfil" : "Buscar pantallas y acciones"}
            placeholder={slug ? "Buscá un nombre, un teléfono, una campaña o una pantalla…" : "Buscá una pantalla o una acción…"}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setActivoId(null);
            }}
            onKeyDown={alTeclearCampo}
            autoComplete="off"
            spellCheck={false}
            className="paleta-input"
          />
          {/* 11/12: en el celular no hay tecla Esc: el botón dice «Cerrar». */}
          <button type="button" onClick={cerrar} className="paleta-cerrar" aria-label="Cerrar la búsqueda">
            <span className="paleta-cerrar-tecla" aria-hidden="true">Esc</span>
            <span className="paleta-cerrar-texto" aria-hidden="true">Cerrar</span>
          </button>
        </div>
        <ul ref={listaRef} id={idLista} role="listbox" aria-label="Resultados" className="paleta-lista">
          {grupos.map((g) => (
            <li key={g.tipo} role="presentation">
              <div role="presentation" className="paleta-grupo" aria-hidden="true">
                {g.titulo}
              </div>
              <ul role="group" aria-label={g.titulo}>
                {g.items.map((r) => (
                  <li
                    key={r.id}
                    id={idOpcion(r)}
                    role="option"
                    aria-selected={actual?.id === r.id}
                    className="paleta-opcion"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => elegir(r)}
                    onMouseMove={() => setActivoId(r.id)}
                  >
                    <span className="paleta-opcion-titulo">{r.titulo}</span>
                    {r.detalle && <span className="paleta-opcion-detalle">{r.detalle}</span>}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
        {!lista.length && !buscando && !error && <p className="paleta-vacio">{hayTexto ? "No encontré nada con eso. Probá con otra palabra." : "Escribí para buscar."}</p>}
        {error && (
          <p className="paleta-vacio" role="alert">
            No pude buscar contactos ahora.{" "}
            <button type="button" className="underline" disabled={buscando} onClick={() => setIntento(n => n + 1)}>Reintentar</button>
          </p>
        )}
        {slug && hayTexto && !debeBuscarEnServidor(q) && <p className="paleta-pie">Escribí dos letras o más para buscar personas, chats y campañas.</p>}
        <p className="paleta-pie paleta-pie-teclas" aria-hidden="true">
          ↑ ↓ para moverte · Enter para abrir · Esc para cerrar
        </p>
        <p className="sr-only" role="status" aria-live="polite">
          {anuncioResultados(lista.length, buscando, error)}
        </p>
      </div>
    </div>,
    document.body,
  );
}
