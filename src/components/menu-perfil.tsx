"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { EnlaceAlPasar } from "@/components/enlace-al-pasar";
import { usePathname, useSearchParams } from "next/navigation";
import { LogoutButton } from "@/components/acceso/logout-button";
import { marcaDe, type SlugPerfil } from "@/lib/marca";
import { seccionActiva, seccionesDePerfil } from "@/lib/menu";
import type { MenuPersonal } from "@/lib/personalizacion/menu";
import { Icono } from "@/components/ui/icono-seccion";
import { LogoPerfil } from "@/components/ui/logo-perfil";
import { HojaMas } from "@/components/menu-mas";
import { SelectorModo } from "@/components/ui/selector-modo";
import { InterruptorTutorial } from "@/components/ayuda/interruptor-tutorial";
import { abrirBuscador } from "@/components/ayuda/eventos";
import { cookiePlegado } from "@/lib/menu-plegado";

/**
 * Menú de los cuatro perfiles (renovado 18/10; 24/10: grupos «Trabajo» y
 * «Configurar», modo oscuro o claro), igual en todos los perfiles. Cambia la marca (logo, nombre y
 * color del acento). Las vistas de cada sección se eligen con las pestañas
 * de arriba del contenido. En pantallas chicas se pliega en una barra con
 * botón «Menú». Abajo: Cerebro, modo oscuro, modo tutorial (10/12, B1), cambiar de perfil y salir.
 * Barra del menú (10/12, B1): Hoy · Chats · Contactos · Campañas · Resultados · Más (11/12: Salud entra al
 * menú principal en la computadora y arriba en el celular, con contador rojo). Jarvis y la Bandeja
 * son los dos asistentes (Jarvis en el encabezado, la Bandeja en «Más»).
 */
const CLAVE_PLEGADO = "menu-plegado";

export function MenuPerfil({
  slug,
  nombre,
  logo,
  menu = null,
  plegadoInicial = false,
  contadorSalud = null,
}: {
  slug: SlugPerfil;
  nombre?: string | null;
  logo?: string | null;
  menu?: MenuPersonal | null;
  /** 11/12 (revisión Emil #6): lo lee el servidor de la cookie, para que el menú no se abra y se cierre al cargar. */
  plegadoInicial?: boolean;
  /** 11/12: contador rojo de «Salud» (problemas que frenan la operación), armado en el servidor y transmitido aparte. */
  contadorSalud?: React.ReactNode;
}) {
  const pathname = usePathname() ?? "/";
  const search = useSearchParams();
  const marca = marcaDe(slug);
  const secciones = seccionesDePerfil(slug, menu);
  const activa = seccionActiva(secciones, pathname, search?.toString() ?? null);
  const principales = secciones.filter((s) => s.grupo === "trabajo" && !s.oculta);
  // 11/12: Salud pasa al menú principal. En el celular la barra de abajo sigue con cinco destinos y «Más»;
  // Salud va arriba, a la vista, en el lugar del ícono de Jarvis (Jarvis queda en la burbuja).
  const seccionSalud = principales.find((s) => s.clave === "salud") ?? null;
  const principalesMovil = principales.filter((s) => s.clave !== "salud");
  const enMas = activa?.seccion.grupo === "mas";
  // 22/11: «Más» es una hoja (diálogo) en computadora y celular; ya no hay menú lateral desplegable en el celular.
  const [masAbierto, setMasAbierto] = useState(false);
  const botonMas = useRef<HTMLButtonElement | null>(null);
  // 13/11: en la computadora el menú se pliega a una barra de íconos. Se recuerda en el navegador.
  // 11/12 (revisión Emil #6): arranca con lo que leyó el servidor de la cookie; ya no salta al cargar.
  const [plegado, setPlegado] = useState(plegadoInicial);
  useEffect(() => {
    // Quien lo había plegado antes de la cookie lo tiene solo en localStorage: se pasa a la cookie una vez.
    try {
      if (!plegadoInicial && localStorage.getItem(CLAVE_PLEGADO) === "1") {
        document.cookie = cookiePlegado(true);
        setPlegado(true);
      }
    } catch {
      // sin almacenamiento: queda como vino del servidor
    }
  }, [plegadoInicial]);
  const plegar = () =>
    setPlegado((v) => {
      try {
        localStorage.setItem(CLAVE_PLEGADO, v ? "0" : "1");
        document.cookie = cookiePlegado(!v);
      } catch {
        // no se recuerda, pero funciona
      }
      return !v;
    });
  const titulo = nombre?.trim() || marca.nombre;
  const logoUrl = logo?.trim() || marca.logo;

  useEffect(() => setMasAbierto(false), [pathname]);

  // 13/11: la opción activa es una píldora que se desliza. El menú se vuelve a montar al
  // cambiar de sección, así que la posición anterior se recuerda en la pestaña y la píldora
  // arranca desde ahí.
  const navRef = useRef<HTMLElement | null>(null);
  const pildoraRef = useRef<HTMLSpanElement | null>(null);
  const claveActiva = activa?.seccion.clave ?? null;
  const usarEfecto = typeof window === "undefined" ? useEffect : useLayoutEffect;
  usarEfecto(() => {
    const nav = navRef.current;
    const pildora = pildoraRef.current;
    const aside = nav?.closest<HTMLElement>("#menu-perfil");
    if (!nav || !pildora || !aside) return;
    const item = nav.querySelector<HTMLElement>('a.menu-item[aria-current="page"]');
    if (!item) {
      pildora.dataset.lista = "0";
      aside.dataset.pildora = "0";
      return;
    }
    const y = item.getBoundingClientRect().top - nav.getBoundingClientRect().top + nav.scrollTop;
    const alto = item.offsetHeight;
    const CLAVE = `menu-pildora:${slug}`;
    let previa: { y: number; alto: number } | null = null;
    try {
      previa = JSON.parse(sessionStorage.getItem(CLAVE) ?? "null");
    } catch {
      previa = null;
    }
    const poner = (p: { y: number; alto: number }) => {
      pildora.style.transform = `translate3d(0, ${p.y}px, 0)`;
      pildora.style.height = `${p.alto}px`;
    };
    aside.dataset.pildora = "1";
    if (previa && typeof previa.y === "number" && Math.abs(previa.y - y) > 1 && pildora.dataset.lista !== "1") {
      pildora.dataset.animar = "0";
      poner(previa);
      pildora.dataset.lista = "1";
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          pildora.dataset.animar = "1";
          poner({ y, alto });
        })
      );
    } else {
      pildora.dataset.animar = pildora.dataset.lista === "1" ? "1" : "0";
      poner({ y, alto });
      pildora.dataset.lista = "1";
    }
    try {
      sessionStorage.setItem(CLAVE, JSON.stringify({ y, alto }));
    } catch {
      // sin almacenamiento: la píldora aparece en su lugar, sin recorrido
    }
  }, [claveActiva, slug, secciones.length, plegado]);

  // Título de la pestaña del navegador: «Vista · Marca».
  const pantalla = activa ? (activa.seccion.tabs.length > 1 ? activa.tab.label : activa.seccion.label) : "Panel";
  useEffect(() => {
    document.title = `${pantalla} · ${titulo}`;
  }, [pantalla, titulo]);

  return (
    <>
      {/* Barra superior en teléfono y tablet: marca y Jarvis. Las secciones van abajo. */}
      <div data-no-inerte="" className="barra-movil sticky top-0 z-30 flex items-center justify-between gap-2 px-3 py-2.5 sm:px-4 lg:hidden">
        <div className="flex min-w-0 items-center gap-2.5">
          <LogoPerfil slug={slug} src={logoUrl} tamano="sm" />
          <p className="truncate text-sm font-semibold text-slate-950">{titulo}</p>
        </div>
        <div className="flex items-center gap-1">
          {/* 10/12 (B1): buscar en el perfil desde el celular. */}
          <button type="button" onClick={abrirBuscador} data-tutorial="buscar" className="tactil inline-flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100" aria-label="Buscar en este perfil">
            <svg aria-hidden="true" viewBox="0 0 20 20" className="h-5 w-5">
              <circle cx="9" cy="9" r="6" fill="none" stroke="currentColor" strokeWidth="1.8" />
              <path d="M13.5 13.5 17 17" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </button>
          {/* 11/12: Salud a la vista en el celular, con el contador rojo cuando algo frena la operación.
              Jarvis ya no va acá: queda en un solo lugar, la burbuja de abajo a la derecha. */}
          {seccionSalud ? (
            <EnlaceAlPasar
              href={seccionSalud.href}
              aria-current={activa?.seccion.clave === "salud" ? "page" : undefined}
              className="menu-salud-movil tactil relative inline-flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100"
            >
              <Icono nombre="salud" className="h-5 w-5" />
              <span className="sr-only">{seccionSalud.label}</span>
              {contadorSalud}
            </EnlaceAlPasar>
          ) : null}
        </div>
      </div>

      {/* 22/11: barra inferior del celular con los cinco destinos y «Más». La activa muestra su nombre. */}
      <nav aria-label="Secciones principales" className="barra-inferior lg:hidden">
        <ul>
          {principalesMovil.map((s) => {
            const esActiva = activa?.seccion.clave === s.clave;
            return (
              <li key={s.clave}>
                <EnlaceAlPasar href={s.href} aria-current={esActiva ? "page" : undefined} aria-label={s.label} className="barra-inferior-item">
                  <Icono nombre={s.icono} className="h-5 w-5 shrink-0" />
                  <span className="barra-inferior-nombre" aria-hidden="true">
                    {s.label}
                  </span>
                </EnlaceAlPasar>
              </li>
            );
          })}
          <li>
            <button type="button" onClick={() => setMasAbierto(true)} aria-haspopup="dialog" aria-expanded={masAbierto} aria-controls="hoja-mas" aria-label="Más secciones" data-activa={enMas ? "1" : undefined} className="barra-inferior-item">
              <Icono nombre="puntos" className="h-5 w-5 shrink-0" />
              <span className="barra-inferior-nombre" aria-hidden="true">
                Más
              </span>
            </button>
          </li>
        </ul>
      </nav>

      <HojaMas abierto={masAbierto} alCerrar={() => setMasAbierto(false)} secciones={secciones.filter((s) => s.grupo === "mas" && !s.oculta)} activaClave={activa?.seccion.clave ?? null} slug={slug} plegado={plegado} />

      <aside
        id="menu-perfil"
        aria-label="Menú del perfil"
        data-plegado={plegado ? "1" : "0"}
        className="menu-estudio z-20 hidden h-screen w-[16rem] shrink-0 flex-col lg:sticky lg:top-0 lg:flex"
      >
        <EnlaceAlPasar href="/perfiles" className="menu-marca mx-3 mt-4 flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-slate-50" title="Cambiar de perfil">
          <LogoPerfil slug={slug} src={logoUrl} tamano="sm" />
          <span className="menu-texto min-w-0">
            <span className="block truncate text-sm font-semibold text-slate-950">{titulo}</span>
            <span className="block truncate text-xs text-slate-500">{marca.bajada}</span>
          </span>
        </EnlaceAlPasar>
        <button
          type="button"
          onClick={plegar}
          aria-expanded={!plegado}
          aria-controls="menu-perfil"
          aria-label={plegado ? "Desplegar el menú" : "Plegar el menú a íconos"}
          title={plegado ? "Desplegar el menú" : "Plegar el menú"}
          className="menu-plegar hidden lg:grid"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" aria-hidden="true" focusable="false">
            <path d="M14.5 6 8.5 12l6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>

        <nav ref={navRef} aria-label="Secciones del perfil" className="flex-1 overflow-y-auto px-3 py-4">
          <span ref={pildoraRef} aria-hidden="true" className="menu-pildora" />
          <ul className="space-y-0.5">
            {principales.map((s) => {
              const esActiva = activa?.seccion.clave === s.clave;
              return (
                <li key={s.clave}>
                  <EnlaceAlPasar href={s.href} aria-current={esActiva ? "page" : undefined} title={plegado ? s.label : undefined} className="menu-item flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium">
                    <Icono nombre={s.icono} className="h-[18px] w-[18px] shrink-0" />
                    <span className="menu-texto">{s.label}</span>
                    {s.clave === "salud" ? contadorSalud : null}
                  </EnlaceAlPasar>
                </li>
              );
            })}
            <li>
              <button
                ref={botonMas}
                type="button"
                onClick={() => setMasAbierto((v) => !v)}
                aria-haspopup="dialog"
                aria-expanded={masAbierto}
                aria-controls="hoja-mas"
                data-activa={enMas ? "1" : undefined}
                title={plegado ? "Más" : undefined}
                className="menu-item menu-mas flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium"
              >
                <Icono nombre="puntos" className="h-[18px] w-[18px] shrink-0" />
                <span className="menu-texto">Más</span>
              </button>
            </li>
          </ul>
        </nav>

        <div className="menu-pie border-t border-slate-100 px-3 py-2">
          <Link href="/cerebro" prefetch={false} target="_blank" rel="noopener" title={plegado ? "Cerebro (se abre en una pestaña nueva)" : undefined} className="menu-item menu-pie-cerebro flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium">
            <Icono nombre="cerebro" className="h-[18px] w-[18px] shrink-0" />
            <span className="menu-texto">
              Cerebro<span className="sr-only"> (se abre en una pestaña nueva)</span>
            </span>
          </Link>
          {/* 11/12 (ORDENES 19): Claude, al lado del Cerebro y aparte de Jarvis: chat con modelo y esfuerzo. */}
          <Link href="/claude" prefetch={false} target="_blank" rel="noopener" title={plegado ? "Claude (se abre en una pestaña nueva)" : undefined} className="menu-item menu-pie-claude flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium">
            <Icono nombre="claude" className="h-[18px] w-[18px] shrink-0" />
            <span className="menu-texto">
              Claude<span className="sr-only"> (se abre en una pestaña nueva)</span>
            </span>
          </Link>
          {/* 11/12 (ORDENES 20): Claude Code dentro del panel, debajo de Claude (la versión web está en /perfiles, Ctrl+K y la pantalla misma). */}
          <Link href="/claude-code" prefetch={false} target="_blank" rel="noopener" title={plegado ? "Claude Code (se abre en una pestaña nueva)" : undefined} className="menu-item menu-pie-claude menu-pie-claudecode flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium">
            <Icono nombre="claudecode" className="h-[18px] w-[18px] shrink-0" />
            <span className="menu-texto">
              Claude Code<span className="sr-only"> (se abre en una pestaña nueva)</span>
            </span>
          </Link>
          <div className="menu-texto">
            <SelectorModo />
            <InterruptorTutorial />
            <EnlaceAlPasar href="/perfiles" className="block min-h-[2.75rem] content-center rounded-lg px-3 py-1.5 text-xs font-medium lg:min-h-0">
              Cambiar de perfil
            </EnlaceAlPasar>
            <LogoutButton className="block min-h-[2.75rem] w-full rounded-lg px-3 py-1.5 text-left text-xs font-medium lg:min-h-0" />
          </div>
        </div>
      </aside>
    </>
  );
}
