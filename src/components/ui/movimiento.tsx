"use client";

import { useEffect, useLayoutEffect } from "react";
import { usePathname } from "next/navigation";
import {
  RESCATE_MS,
  SELECTOR_EXCLUIDOS,
  SELECTOR_FILAS,
  SELECTOR_TARJETAS,
  VENTANA_LLEGADAS_MS,
  lugarEnCascada,
  type TipoAparece,
} from "@/lib/movimiento";

/**
 * Entrada de tarjetas y filas (12/12, DESIGN.md · R2). No cambia datos ni lógica: solo marca elementos que ya
 * existen con `data-aparece` y `data-visto`, y la hoja `movimiento.css` hace el resto con transform y opacity.
 *
 * - Un solo `IntersectionObserver` para todo el panel; nunca se escucha el scroll.
 * - Lo que ya está a la vista al navegar entra en cascada corta; lo que está más abajo entra al llegar.
 * - En la primera carga del documento no se repite la entrada de lo que ya se ve (la pantalla hizo su fundido).
 * - Con «reducir movimiento», o sin IntersectionObserver, no se marca nada: todo queda visible.
 * - Si algo no se revela (observador caído), pasados unos segundos se muestra lo que está a la vista.
 * - Al salir de la pantalla se revela cualquier pieza pendiente de un marco que no se desmonta.
 */
const useEfectoTemprano = typeof window === "undefined" ? useEffect : useLayoutEffect;

const reducido = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function aVista(el: Element): boolean {
  const r = el.getBoundingClientRect();
  return r.bottom > 0 && r.top < window.innerHeight && r.width > 0;
}

function tieneMarcadoAdentro(el: Element, marcados: Set<Element>): boolean {
  for (let p = el.parentElement; p; p = p.parentElement) {
    if (marcados.has(p) || p.hasAttribute("data-aparece")) return true;
  }
  return false;
}

export function Movimiento() {
  const ruta = usePathname();

  useEfectoTemprano(() => {
    if (typeof IntersectionObserver === "undefined" || reducido()) return;
    const raiz = document.body;
    // La primera pasada del documento no repite lo que ya se ve (esa entrada la hizo el fundido de la pantalla).
    const primera = !document.documentElement.hasAttribute("data-mv-listo");
    document.documentElement.setAttribute("data-mv-listo", "1");

    const pendientes = new Set<Element>();
    const observador = new IntersectionObserver(
      (entradas) => {
        for (const e of entradas) {
          if (!e.isIntersecting) continue;
          e.target.setAttribute("data-visto", "anima");
          pendientes.delete(e.target);
          observador.unobserve(e.target);
        }
      },
      { rootMargin: "0px 0px -6% 0px" },
    );

    const preparar = (nodos: Element[], animarVista: boolean) => {
      const candidatos = new Set<Element>();
      const sumar = (n: Element) => {
        if (n.matches(SELECTOR_TARJETAS + "," + SELECTOR_FILAS)) candidatos.add(n);
        n.querySelectorAll(SELECTOR_TARJETAS + "," + SELECTOR_FILAS).forEach((x) => candidatos.add(x));
      };
      nodos.forEach(sumar);
      const validos: Element[] = [];
      const marcados = new Set<Element>();
      for (const el of candidatos) {
        if (el.hasAttribute("data-aparece")) continue;
        if (el.closest(SELECTOR_EXCLUIDOS)) continue;
        if (tieneMarcadoAdentro(el, marcados)) continue;
        marcados.add(el);
        validos.push(el);
      }
      // Lectura de medidas de una vez, escritura después (sin ir y venir al layout).
      const vistos = validos.map(aVista);
      const contadores = new Map<Element, number>();
      validos.forEach((el, i) => {
        const tipo: TipoAparece = el.matches(SELECTOR_FILAS) ? "fila" : "tarjeta";
        const padre = el.parentElement ?? raiz;
        const n = contadores.get(padre) ?? 0;
        contadores.set(padre, n + 1);
        el.setAttribute("data-aparece", tipo);
        (el as HTMLElement).style.setProperty("--mv-i", String(lugarEnCascada(n, tipo)));
        if (vistos[i]) {
          el.setAttribute("data-visto", animarVista ? "anima" : "quieto");
        } else {
          pendientes.add(el);
          observador.observe(el);
        }
      });
    };

    preparar([raiz], !primera);

    // Piezas que llegan tarde (la pantalla carga en partes): se vigilan un rato después de navegar.
    let cola: Element[] = [];
    let cuadro = 0;
    const mutaciones = new MutationObserver((lista) => {
      for (const m of lista) m.addedNodes.forEach((n) => n instanceof Element && cola.push(n));
      if (!cuadro && cola.length) {
        cuadro = requestAnimationFrame(() => {
          cuadro = 0;
          const nodos = cola;
          cola = [];
          preparar(nodos.filter((n) => n.isConnected), true);
        });
      }
    });
    mutaciones.observe(raiz, { childList: true, subtree: true });
    const cierre = window.setTimeout(() => mutaciones.disconnect(), VENTANA_LLEGADAS_MS);
    const rescate = window.setTimeout(() => {
      pendientes.forEach((el) => {
        if (aVista(el)) {
          el.setAttribute("data-visto", "anima");
          pendientes.delete(el);
          observador.unobserve(el);
        }
      });
    }, RESCATE_MS);

    return () => {
      window.clearTimeout(cierre);
      window.clearTimeout(rescate);
      if (cuadro) cancelAnimationFrame(cuadro);
      mutaciones.disconnect();
      observador.disconnect();
      pendientes.forEach((el) => el.setAttribute("data-visto", "quieto"));
      pendientes.clear();
    };
  }, [ruta]);

  return null;
}
