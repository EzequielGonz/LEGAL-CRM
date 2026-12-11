"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { EVENTO_RECORRIDO, cambiarModoTutorial, useModoTutorial } from "@/components/ayuda/eventos";
import { NOMBRE_PANTALLA, type PantallaTutorial, type PasoTutorial } from "@/lib/tutorial/pasos";
import { CLAVE_VISTOS, debeArrancar, leerVistos, marcarVisto, moverPaso, pantallaTutorialDeRuta, pasosDe, primerSelector, textoProgreso, tituloRecorrido } from "@/lib/tutorial/reglas";

const SIN_RECORRIDO: PasoTutorial = {
  donde: [],
  titulo: "Esta pantalla no tiene recorrido",
  texto: `Hay recorridos en ${Object.values(NOMBRE_PANTALLA).join(", ")}. Entrá a una de esas pantallas con el modo tutorial prendido.`,
};

interface Caja {
  top: number;
  left: number;
  width: number;
  height: number;
}

function leerVistosGuardados(): PantallaTutorial[] {
  try {
    return leerVistos(localStorage.getItem(CLAVE_VISTOS));
  } catch {
    return [];
  }
}

function guardarVisto(p: PantallaTutorial) {
  try {
    localStorage.setItem(CLAVE_VISTOS, JSON.stringify(marcarVisto(leerVistosGuardados(), p)));
  } catch {
    /* sin almacenamiento */
  }
}

/**
 * Modo tutorial (B1): una tarjeta chica que señala el elemento real de la pantalla y lo explica en una o
 * dos frases, con Anterior, Siguiente y Saltar. No bloquea el panel (no es modal: se puede seguir usando
 * todo), se maneja con teclado (Escape cierra) y respeta «reducir movimiento». Arranca solo la primera vez
 * que entrás a cada pantalla con el modo prendido; después, desde «Ver el recorrido» o Ctrl+K.
 */
export function RecorridoTutorial() {
  const pathname = usePathname() ?? "/";
  const [modo] = useModoTutorial();
  const [hash, setHash] = useState("");
  const [abierto, setAbierto] = useState(false);
  const [indice, setIndice] = useState(0);
  const [caja, setCaja] = useState<Caja | null>(null);
  const tarjeta = useRef<HTMLDivElement>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  const previo = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const leer = () => setHash(window.location.hash);
    leer();
    window.addEventListener("hashchange", leer);
    return () => window.removeEventListener("hashchange", leer);
  }, [pathname]);

  const pantalla = pantallaTutorialDeRuta(pathname, hash);
  const pasos = pantalla ? pasosDe(pantalla) : [SIN_RECORRIDO];
  const paso = pasos[Math.min(indice, pasos.length - 1)];

  const empezar = useCallback(() => {
    // 11/12 (Dirección): router.push("/cerebro#mapa") desde /cerebro no dispara «hashchange»: se relee al abrir.
    setHash(window.location.hash);
    previo.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setIndice(0);
    setAbierto(true);
  }, []);

  const terminar = useCallback(() => {
    if (pantalla) guardarVisto(pantalla);
    setAbierto(false);
    setCaja(null);
    const volver = previo.current;
    if (volver && document.contains(volver)) volver.focus({ preventScroll: true });
  }, [pantalla]);

  // Al cambiar de pantalla se cierra el recorrido de la anterior.
  const abiertoRef = useRef(false);
  abiertoRef.current = abierto;
  useEffect(() => {
    setAbierto(false);
    setCaja(null);
  }, [pantalla]);

  // Arranque automático: solo con el modo prendido y la primera vez en cada pantalla.
  useEffect(() => {
    if (!debeArrancar(modo, leerVistosGuardados(), pantalla)) return;
    const t = window.setTimeout(() => {
      if (!abiertoRef.current) empezar();
    }, 700);
    return () => window.clearTimeout(t);
  }, [modo, pantalla, empezar]);

  useEffect(() => {
    window.addEventListener(EVENTO_RECORRIDO, empezar);
    return () => window.removeEventListener(EVENTO_RECORRIDO, empezar);
  }, [empezar]);

  // Ubicar el resaltado sobre el elemento real del paso.
  useLayoutEffect(() => {
    if (!abierto) return;
    const quieto = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // 11/12: el primer elemento VISIBLE (con caja en pantalla). En el celular, el menú del costado y la franja de
    // arriba existen pero están ocultos: antes el paso salía centrado y sin señalar nada.
    const visible = (s: string) => Array.from(document.querySelectorAll<HTMLElement>(s)).find((e) => e.getClientRects().length > 0) ?? null;
    const selector = primerSelector(paso.donde, (s) => visible(s) !== null);
    const el = selector ? visible(selector) : null;
    if (el) el.scrollIntoView({ block: "center", behavior: quieto ? "auto" : "smooth" });
    const medir = () => {
      if (!el || !document.contains(el)) return setCaja(null);
      const r = el.getBoundingClientRect();
      setCaja(r.width || r.height ? { top: r.top, left: r.left, width: r.width, height: r.height } : null);
    };
    medir();
    const t = window.setTimeout(medir, quieto ? 0 : 400);
    window.addEventListener("resize", medir);
    window.addEventListener("scroll", medir, true);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("resize", medir);
      window.removeEventListener("scroll", medir, true);
    };
  }, [abierto, paso]);

  // El foco va al título al abrir, para que el lector de pantalla lea el paso. 11/12 (Dirección): al pasar de paso
  // el foco se queda en el botón que se apretó (así no hay que volver con Tab 3 o 4 veces) y el paso nuevo se
  // anuncia en la región «tutorial-anuncio».
  useEffect(() => {
    if (abierto) titulo.current?.focus({ preventScroll: true });
  }, [abierto]);
  useEffect(() => {
    if (!abierto) return;
    const enTarjeta = tarjeta.current?.contains(document.activeElement);
    if (!enTarjeta) titulo.current?.focus({ preventScroll: true });
  }, [abierto, indice]);

  // 11/12 (Dirección): la tarjeta no es modal. Escape la cierra desde cualquier lugar (si no hay un diálogo modal
  // abierto encima) y F6 devuelve el foco a la tarjeta, para quien salió a la página con Tab.
  useEffect(() => {
    if (!abierto) return;
    const alTeclear = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      if (document.querySelector('[aria-modal="true"]')) return;
      if (e.key === "Escape") {
        e.preventDefault();
        terminar();
      } else if (e.key === "F6" && !tarjeta.current?.contains(document.activeElement)) {
        e.preventDefault();
        titulo.current?.focus({ preventScroll: true });
      }
    };
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [abierto, terminar]);

  if (!abierto) return null;
  const ultimo = indice >= pasos.length - 1;
  const estiloTarjeta: React.CSSProperties = (() => {
    if (!caja || typeof window === "undefined") return {};
    const ancho = Math.min(340, window.innerWidth - 24);
    const left = Math.min(Math.max(12, caja.left), window.innerWidth - ancho - 12);
    const abajo = caja.top + caja.height + 12;
    const cabeAbajo = abajo + 180 < window.innerHeight;
    return cabeAbajo ? { top: abajo, left, width: ancho } : { top: Math.max(12, caja.top - 12), left, width: ancho, transform: "translateY(-100%)" };
  })();

  return (
    <>
      {caja && (
        <div
          aria-hidden="true"
          className="tutorial-foco"
          style={{ top: caja.top - 6, left: caja.left - 6, width: caja.width + 12, height: caja.height + 12 }}
        />
      )}
      <div
        ref={tarjeta}
        role="dialog"
        aria-modal="false"
        aria-labelledby="tutorial-titulo"
        aria-describedby="tutorial-progreso tutorial-texto"
        className="tutorial-tarjeta"
        data-centrada={caja ? undefined : "1"}
        style={estiloTarjeta}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            terminar();
          }
        }}
      >
        <p id="tutorial-progreso" className="tutorial-progreso">
          {pantalla ? tituloRecorrido(pantalla) : "Modo tutorial"}
          {pasos.length > 1 && <span> · {textoProgreso(indice, pasos.length)}</span>}
        </p>
        <h2 id="tutorial-titulo" ref={titulo} tabIndex={-1} className="tutorial-titulo">
          {paso.titulo}
        </h2>
        <p id="tutorial-texto" className="tutorial-texto">
          {paso.texto}
        </p>
        <p className="sr-only" role="status" aria-live="polite">
          {indice > 0 ? `${textoProgreso(indice, pasos.length)}. ${paso.titulo}. ${paso.texto}` : ""}
        </p>
        <p className="sr-only">Escape cierra el recorrido. F6 vuelve a esta tarjeta.</p>
        <div className="tutorial-botones">
          <button type="button" className="tutorial-saltar" onClick={terminar}>
            {ultimo ? "Cerrar" : "Saltar"}
          </button>
          {modo && (
            <button type="button" className="tutorial-saltar" onClick={() => (cambiarModoTutorial(false), terminar())}>
              Apagar el tutorial
            </button>
          )}
          <span className="tutorial-espacio" />
          {indice > 0 && (
            <button type="button" className="tutorial-boton" onClick={() => setIndice((i) => moverPaso(i, pasos.length, -1))}>
              Anterior
            </button>
          )}
          <button
            type="button"
            className="tutorial-boton tutorial-boton--principal"
            onClick={() => (ultimo ? terminar() : setIndice((i) => moverPaso(i, pasos.length, 1)))}
          >
            {ultimo ? "Listo" : "Siguiente"}
          </button>
        </div>
      </div>
    </>
  );
}
