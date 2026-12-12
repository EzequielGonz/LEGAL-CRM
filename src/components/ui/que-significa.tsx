"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";

/**
 * «Qué significa» (11/12 tarde, modo didáctico): un «?» chico al lado de una cifra que explica, en
 * palabras simples, qué cuenta. Se abre al tocarlo, con Enter o Espacio, y al pasar el mouse; se
 * cierra con Escape, al tocar afuera o al salir el foco. El texto se anuncia por lectores de pantalla
 * (región en vivo). El botón mide 44 × 44 en el celular aunque el círculo se vea chico.
 */
export function QueSignifica({ tema, texto, className }: { tema: string; texto: string; className?: string }) {
  const [abierto, setAbierto] = useState(false);
  const id = useId();
  const raiz = useRef<HTMLSpanElement>(null);
  // Abierto solo por pasar el mouse: el clic lo deja fijo en vez de cerrarlo.
  const porMouse = useRef(false);
  const globo = useRef<HTMLSpanElement>(null);
  // Corrimiento horizontal para que el globo no se salga de la pantalla ni de la tarjeta que lo recorta.
  const [corrido, setCorrido] = useState(0);

  useLayoutEffect(() => {
    if (!abierto || !globo.current) {
      setCorrido(0);
      return;
    }
    const r = globo.current.getBoundingClientRect();
    const base = r.left - corrido;
    let min = 0;
    let max = window.innerWidth;
    for (let el = raiz.current?.parentElement; el; el = el.parentElement) {
      if (getComputedStyle(el).overflowX !== "visible") {
        const b = el.getBoundingClientRect();
        min = Math.max(min, b.left);
        max = Math.min(max, b.right);
        break;
      }
    }
    const margen = 8;
    let dx = 0;
    if (base < min + margen) dx = min + margen - base;
    else if (base + r.width > max - margen) dx = max - margen - (base + r.width);
    setCorrido(Math.round(dx));
    // Solo al abrir: medir de nuevo con cada corrimiento haría un bucle.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto]);

  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: PointerEvent) => {
      if (raiz.current && !raiz.current.contains(e.target as Node)) {
        porMouse.current = false;
        setAbierto(false);
      }
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        porMouse.current = false;
        setAbierto(false);
      }
    };
    document.addEventListener("pointerdown", fuera);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("pointerdown", fuera);
      document.removeEventListener("keydown", tecla);
    };
  }, [abierto]);

  return (
    <span
      ref={raiz}
      className={`qs${className ? ` ${className}` : ""}`}
      data-abierto={abierto ? "1" : "0"}
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse" && !abierto) {
          porMouse.current = true;
          setAbierto(true);
        }
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === "mouse" && porMouse.current) {
          porMouse.current = false;
          setAbierto(false);
        }
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          porMouse.current = false;
          setAbierto(false);
        }
      }}
    >
      <button type="button" className="qs__boton" aria-expanded={abierto} aria-controls={id} aria-label={`Qué significa: ${tema}`} onClick={() => {
          if (porMouse.current) {
            porMouse.current = false;
            return;
          }
          setAbierto((a) => !a);
        }}
      >
        <span aria-hidden="true">?</span>
      </button>
      <span id={id} ref={globo} role="status" className="qs__globo" style={corrido ? { ["--qs-x" as string]: `${corrido}px` } : undefined}>
        {abierto ? texto : ""}
      </span>
    </span>
  );
}
