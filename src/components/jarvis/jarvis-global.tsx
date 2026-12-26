"use client";

import dynamic from "next/dynamic";
import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { marcaDe, type SlugPerfil } from "@/lib/marca";
import { EVENTO_ASISTENTE, leerApertura, type AperturaJarvis } from "@/lib/asistente/eventos";
import { ETIQUETA_ALCANCE } from "@/lib/jarvis/alcance";
import { lugarDeJarvis, type LugarJarvis } from "@/lib/jarvis/lugar";
import { anchoReservado, esPantallaDeCharla, hayBurbuja, negocioDeJarvis, seDibujaJarvis } from "@/lib/jarvis/visibilidad";
import { cambiarAviso, guardarAbierto, useAvisoNegocio } from "@/components/jarvis/almacen";
import { JarvisEntrada } from "@/components/jarvis/jarvis-entrada";
import "./jarvis.css";
import "./jarvis-vivo.css";

/**
 * La hoja (charla, acciones rápidas, historial, voz) pesa casi todo el código de Jarvis: se baja recién la
 * primera vez que se abre. El orbe, el atajo y el aviso del parte quedan livianos en cada pantalla.
 */
const cargarHoja = () => import("@/components/jarvis/jarvis-hoja").then((m) => m.JarvisHoja);
const JarvisHoja = dynamic(cargarHoja, {
  ssr: false,
  loading: () => (
    <div className="jv-modo jv-aparato jv-modo-cargando" aria-label="Jarvis">
      <p role="status" className="jv-modo-estado">
        Abriendo Jarvis…
      </p>
    </div>
  ),
});

function medirLugar(): LugarJarvis {
  // Lo que ocupa el menú es donde empieza el contenido; no cambia con el lugar que Jarvis se reserva.
  const menu = document.getElementById("contenido")?.getBoundingClientRect().left ?? 0;
  return lugarDeJarvis({ anchoPantalla: window.innerWidth, anchoContenido: document.documentElement.clientWidth - menu, conFicha: !!document.getElementById("cc-panel-ficha") });
}

function enfocarCaja() {
  document.querySelector<HTMLTextAreaElement>("[data-asistente] textarea, main textarea")?.focus();
}

/**
 * Jarvis, uno solo para todo el panel (plano 02, 3.3): se monta una vez en el diseño raíz. Decide dónde se
 * dibuja, de qué negocio es, dónde entra (al costado, en el lugar de la ficha, encima o a pantalla entera) y
 * cómo se abre y se cierra. Ctrl/Cmd+J abre y cierra.
 */
export function JarvisGlobal() {
  return (
    <Suspense fallback={null}>
      <Jarvis />
    </Suspense>
  );
}

function Jarvis() {
  const pathname = usePathname() ?? "/";
  const consulta = useSearchParams()?.toString();
  const ruta = consulta ? `${pathname}?${consulta}` : pathname;
  const router = useRouter();
  const aviso = useAvisoNegocio();
  const dibuja = seDibujaJarvis(pathname);

  const [abierto, setAbierto] = useState(false);
  const [lugar, setLugar] = useState<LugarJarvis>("hoja");
  /** Negocios con la charla montada desde que se abrió: al ir y volver no se pierde lo escrito ni la respuesta en viaje. */
  const [montadas, setMontadas] = useState<string[]>([]);
  const [apertura, setApertura] = useState<(AperturaJarvis & { n: number; clave: string }) | null>(null);

  // El mismo objeto mientras sea el mismo pedido: si cambiara, la hoja volvería a pisar lo escrito.
  const pedido = useMemo(
    () => (apertura?.texto ? { texto: apertura.texto, n: apertura.n } : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [apertura?.n]
  );
  const negocio = negocioDeJarvis({ avisado: aviso?.slug ?? null, ruta, pedido: apertura?.perfil });
  const clave = negocio ?? "todos";
  const delMarco = aviso && aviso.slug === negocio ? aviso : null;
  const nombres = useRef<Record<string, string>>({});
  nombres.current[clave] = delMarco?.nombrePerfil ?? (negocio ? (marcaDe(negocio).nombre ?? "") : ETIQUETA_ALCANCE.todos);
  if (abierto && !montadas.includes(clave)) setMontadas([...montadas, clave]);

  // Foco: al abrir se guarda dónde estaba; al cerrar vuelve ahí o a la burbuja (WCAG 2.4.3).
  const previo = useRef<HTMLElement | null>(null);
  const burbuja = useRef<HTMLButtonElement>(null);
  const focoAdentro = useRef<HTMLElement | null>(null);
  /** Hay una entrada nuestra en el historial para que «atrás» cierre Jarvis (celular). */
  const marcado = useRef(false);
  const ignorarAtras = useRef(false);
  const ahora = useRef({ abierto, lugar, clave, negocio: null as SlugPerfil | null });
  ahora.current = { abierto, lugar, clave, negocio: negocioDeJarvis({ avisado: aviso?.slug ?? null, ruta }) };

  const cerrar = useCallback((o: { sinFoco?: boolean } = {}) => {
    if (!ahora.current.abierto) return;
    ahora.current.abierto = false;
    setAbierto(false);
    setMontadas([]);
    setApertura(null);
    guardarAbierto(false);
    if (marcado.current) {
      marcado.current = false;
      ignorarAtras.current = true;
      window.history.back();
    }
    if (o.sinFoco) return;
    window.setTimeout(() => {
      const p = previo.current;
      if (p && p.isConnected && p !== document.body) p.focus();
      else burbuja.current?.focus();
    }, 60);
  }, []);

  const abrir = useCallback((a: Partial<AperturaJarvis> = {}) => {
    if (!ahora.current.abierto) {
      if (document.activeElement instanceof HTMLElement) previo.current = document.activeElement;
      setLugar(medirLugar());
    }
    ahora.current.abierto = true;
    setAbierto(true);
    guardarAbierto(true);
    if (a.texto || a.objeto || a.perfil) {
      const clave = ahora.current.negocio ?? a.perfil ?? "todos";
      setApertura((p) => ({ texto: a.texto ?? null, objeto: a.objeto ?? null, perfil: a.perfil ?? null, n: (p?.n ?? 0) + 1, clave }));
    }
  }, []);

  // ---- atajo y pedidos de otras partes del panel
  useEffect(() => {
    const alEvento = (e: Event) => {
      const a = leerApertura((e as CustomEvent).detail);
      if (esPantallaDeCharla(pathname)) {
        // Sin texto, la caja de esta pantalla ya es Jarvis; con texto, que lo escriba la pantalla completa.
        if (!a.texto) {
          e.preventDefault();
          enfocarCaja();
        }
        return;
      }
      // Un pedido de otro negocio no se escribe en este: sin atender, va a la pantalla completa.
      const deAca = ahora.current.negocio;
      if (!dibuja || (a.perfil && deAca && a.perfil !== deAca)) return;
      e.preventDefault(); // atendido: `abrirAsistente` no lleva a otra pantalla
      abrir(a);
    };
    const alTeclado = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.key.toLowerCase() !== "j") return;
      if (esPantallaDeCharla(pathname)) {
        e.preventDefault();
        enfocarCaja();
      } else if (dibuja) {
        e.preventDefault();
        if (ahora.current.abierto) cerrar();
        else abrir();
      }
    };
    window.addEventListener(EVENTO_ASISTENTE, alEvento);
    window.addEventListener("keydown", alTeclado);
    return () => {
      window.removeEventListener(EVENTO_ASISTENTE, alEvento);
      window.removeEventListener("keydown", alTeclado);
    };
  }, [pathname, dibuja, abrir, cerrar]);

  // Borrador del centro de trabajo: abre y queda escrito.
  const traspaso = aviso?.traspaso ?? null;
  useEffect(() => {
    if (traspaso && dibuja) abrir({ texto: traspaso });
  }, [traspaso, dibuja, abrir]);

  // Cambiar de pantalla: lo que trajo el botón ya no vale, y en las pantallas sin Jarvis se cierra.
  const anterior = useRef(pathname);
  useEffect(() => {
    if (anterior.current === pathname) return;
    anterior.current = pathname;
    marcado.current = false;
    setApertura((a) => (a ? { ...a, objeto: null, perfil: null } : a));
    if (!seDibujaJarvis(pathname)) cerrar({ sinFoco: true });
  }, [pathname, cerrar]);

  // ---- lugar: se vuelve a decidir al cambiar el tamaño, plegar el menú o aparecer la ficha
  useEffect(() => {
    if (!abierto) return;
    let cuadro = 0;
    let mirado: Element | null = null;
    const tamano = new ResizeObserver(() => pedir());
    const medir = () => {
      cuadro = 0;
      const contenido = document.getElementById("contenido");
      if (contenido !== mirado) {
        if (mirado) tamano.unobserve(mirado);
        if (contenido) tamano.observe(contenido);
        mirado = contenido;
      }
      const nuevo = medirLugar();
      if (nuevo === ahora.current.lugar) return;
      const foco = document.activeElement;
      focoAdentro.current = foco instanceof HTMLElement && foco.closest("[data-asistente]") ? foco : null;
      setLugar(nuevo);
    };
    const pedir = () => {
      if (!cuadro) cuadro = requestAnimationFrame(medir);
    };
    const cambios = new MutationObserver(pedir);
    cambios.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("resize", pedir);
    medir();
    return () => {
      cancelAnimationFrame(cuadro);
      tamano.disconnect();
      cambios.disconnect();
      window.removeEventListener("resize", pedir);
    };
  }, [abierto, pathname]);
  // Pasar de encima al costado no le saca el foco a lo que se estaba escribiendo.
  useEffect(() => {
    if (focoAdentro.current?.isConnected) focoAdentro.current.focus({ preventScroll: true });
    focoAdentro.current = null;
  }, [lugar]);

  // El lugar se marca en la raíz: jarvis.css achica el contenido de verdad.
  useLayoutEffect(() => {
    if (!abierto) return;
    const raiz = document.documentElement;
    const ancho = anchoReservado(lugar);
    raiz.dataset.jarvis = lugar;
    if (ancho) raiz.style.setProperty("--jarvis-ancho", `${ancho}px`);
    return () => {
      delete raiz.dataset.jarvis;
      raiz.style.removeProperty("--jarvis-ancho");
    };
  }, [abierto, lugar]);

  // ---- celular: el teclado no tapa «Enviar» (la hoja usa el alto visible) y «atrás» cierra Jarvis
  useEffect(() => {
    const vista = window.visualViewport;
    if (!abierto || lugar !== "entera" || !vista) return;
    const raiz = document.documentElement;
    const ajustar = () => {
      raiz.style.setProperty("--jarvis-alto", `${vista.height}px`);
      raiz.style.setProperty("--jarvis-arriba", `${vista.offsetTop}px`);
    };
    ajustar();
    vista.addEventListener("resize", ajustar);
    vista.addEventListener("scroll", ajustar);
    return () => {
      vista.removeEventListener("resize", ajustar);
      vista.removeEventListener("scroll", ajustar);
      raiz.style.removeProperty("--jarvis-alto");
      raiz.style.removeProperty("--jarvis-arriba");
    };
  }, [abierto, lugar]);
  useEffect(() => {
    if (!abierto) return;
    if (lugar === "entera" && !marcado.current) {
      marcado.current = true;
      // Con el estado de Next adentro: si no, al volver recargaría la página.
      window.history.pushState({ ...window.history.state, jarvis: true }, "");
    } else if (lugar !== "entera" && marcado.current) {
      marcado.current = false;
      ignorarAtras.current = true;
      window.history.back();
    }
  }, [abierto, lugar]);
  useEffect(() => {
    const alVolver = () => {
      if (ignorarAtras.current) {
        ignorarAtras.current = false;
        return;
      }
      if (!marcado.current || window.history.state?.jarvis) return;
      marcado.current = false;
      cerrar();
    };
    window.addEventListener("popstate", alVolver);
    return () => window.removeEventListener("popstate", alVolver);
  }, [cerrar]);

  if (!dibuja) return null;

  /** En el celular, ir a otra pantalla pliega Jarvis y reemplaza su entrada del historial. */
  const alTocarEnlace = (e: React.MouseEvent) => {
    if (lugar !== "entera" || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const a = (e.target as Element).closest?.("a[href]");
    const href = a?.getAttribute("href");
    if (!href?.startsWith("/") || a?.getAttribute("target")) return;
    e.preventDefault();
    const conMarca = marcado.current;
    marcado.current = false;
    cerrar({ sinFoco: true });
    if (conMarca) router.replace(href);
    else router.push(href);
  };

  const datosParte = delMarco?.datosParte ?? null;
  const avisos = datosParte ? datosParte.parte.decisiones.length + datosParte.pendientes.length : 0;
  const tema = negocio ?? (abierto ? "neutro" : undefined);

  return (
    <div className="contents" data-tema={tema} style={delMarco?.estilo as React.CSSProperties | undefined} onClickCapture={alTocarEnlace}>
      {!abierto && hayBurbuja(pathname) && (
        <JarvisEntrada
          key={clave}
          ref={burbuja}
          avisos={avisos}
          hayParte={!!delMarco?.parteVisible && datosParte !== null}
          alAbrir={() => abrir()}
          // Al acercarse se adelanta la descarga del modo Jarvis: al tocar ya está.
          alAcercarse={() => void cargarHoja()}
        />
      )}
      {abierto &&
        montadas.map((c, i) => {
          const activa = c === clave;
          return (
            <JarvisHoja
              key={c}
              slug={c === "todos" ? null : (c as SlugPerfil)}
              nombrePerfil={nombres.current[c]}
              activa={activa}
              lugar={lugar}
              enfocarAlMontar={i === 0}
              ruta={ruta}
              pedido={apertura?.clave === c ? pedido : null}
              objetoPedido={activa ? (apertura?.objeto ?? null) : null}
              alRecibirPedido={(t: string) => delMarco?.acusar(t)}
              datosParte={activa ? datosParte : null}
              alCerrar={() => cerrar()}
              alVerFicha={() => {
                cerrar({ sinFoco: true });
                window.setTimeout(() => {
                  const ficha = document.getElementById("cc-panel-ficha");
                  ficha?.setAttribute("tabindex", "-1");
                  ficha?.focus();
                }, 60);
              }}
              alLeerParte={() => negocio && cambiarAviso(negocio, () => ({ parteVisible: false }))}
              alCambiarPendiente={(p) =>
                negocio && cambiarAviso(negocio, (a) => (a.datosParte ? { datosParte: { ...a.datosParte, pendientes: a.datosParte.pendientes.map((x) => (x.id === p.id ? p : x)) } } : {}))
              }
            />
          );
        })}
    </div>
  );
}
