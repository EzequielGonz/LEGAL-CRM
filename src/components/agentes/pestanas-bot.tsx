"use client";

import { clasesBoton } from "@/components/premium/boton";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import "./pestanas-bot.css";

export interface PestanaBot {
  id: string;
  titulo: string;
  /** Una línea: qué es esta pestaña y qué se hace acá. */
  ayuda: string;
  contenido: ReactNode;
}

/**
 * 05/12 · Pestañas de «Bot IA» (A5). Cada pestaña se monta recién cuando se abre (no pide datos
 * de más) y queda en la dirección (?pestana=) para poder compartirla o volver. Teclado: flechas,
 * Inicio y Fin; foco visible; lector de pantalla con role tablist/tab/tabpanel.
 */
export function PestanasBot({ pestanas, inicial, etiqueta }: { pestanas: PestanaBot[]; inicial?: string | null; etiqueta: string }) {
  const base = useId();
  const valida = (x: string | null | undefined) => (x && pestanas.some((p) => p.id === x) ? x : pestanas[0]?.id);
  const [activa, setActiva] = useState<string>(valida(inicial) ?? "");
  const [abiertas, setAbiertas] = useState<Set<string>>(() => new Set([valida(inicial) ?? ""]));
  const botones = useRef<Record<string, HTMLButtonElement | null>>({});

  // Un enlace del panel (?pestana=…) que vuelve a pintar la página trae otra pestaña inicial.
  useEffect(() => {
    const p = valida(inicial);
    if (p) {
      setActiva(p);
      setAbiertas((s) => new Set(s).add(p));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inicial]);

  // Atrás/adelante del navegador y enlaces internos que cambian ?pestana=.
  useEffect(() => {
    const leer = () => {
      const p = valida(new URLSearchParams(window.location.search).get("pestana"));
      if (p) {
        setActiva(p);
        setAbiertas((s) => new Set(s).add(p));
      }
    };
    // Enlaces viejos con ancla (#probar-bot, #agentes-config) abren la pestaña que corresponde.
    const ancla: Record<string, string> = { "#probar-bot": "probar", "#agentes-probar": "configuracion", "#agentes-config": "configuracion", "#agentes": "como-anda" };
    const deAncla = valida(ancla[window.location.hash]);
    if (deAncla && !new URLSearchParams(window.location.search).get("pestana")) {
      setActiva(deAncla);
      setAbiertas((s) => new Set(s).add(deAncla));
    }
    window.addEventListener("popstate", leer);
    window.addEventListener("bot-pestana", leer);
    return () => {
      window.removeEventListener("popstate", leer);
      window.removeEventListener("bot-pestana", leer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function elegir(id: string, foco = false) {
    setActiva(id);
    setAbiertas((s) => new Set(s).add(id));
    const url = new URL(window.location.href);
    url.searchParams.set("pestana", id);
    window.history.replaceState(window.history.state, "", url.toString());
    if (foco) botones.current[id]?.focus();
  }

  function teclas(e: React.KeyboardEvent, i: number) {
    const n = pestanas.length;
    const j = e.key === "ArrowRight" ? (i + 1) % n : e.key === "ArrowLeft" ? (i + n - 1) % n : e.key === "Home" ? 0 : e.key === "End" ? n - 1 : null;
    if (j === null) return;
    e.preventDefault();
    elegir(pestanas[j].id, true);
  }

  const actual = pestanas.find((p) => p.id === activa) ?? pestanas[0];

  return (
    <div className="bot-pestanas">
      <div role="tablist" aria-label={etiqueta} className="bot-pestanas__lista">
        {pestanas.map((p, i) => (
          <button
            key={p.id}
            ref={(el) => { botones.current[p.id] = el; }}
            type="button"
            role="tab"
            id={`${base}-tab-${p.id}`}
            aria-selected={p.id === activa}
            aria-controls={`${base}-panel-${p.id}`}
            tabIndex={p.id === activa ? 0 : -1}
            className={`bot-pestanas__tab ${clasesBoton("fantasma", "sm")}`}
            onClick={() => elegir(p.id)}
            onKeyDown={(e) => teclas(e, i)}
          >
            {p.titulo}
          </button>
        ))}
      </div>
      {pestanas.map((p) =>
        abiertas.has(p.id) ? (
          <div
            key={p.id}
            role="tabpanel"
            id={`${base}-panel-${p.id}`}
            aria-labelledby={`${base}-tab-${p.id}`}
            tabIndex={0}
            hidden={p.id !== actual?.id}
            className="bot-pestanas__panel"
          >
            <p className="bot-pestanas__ayuda">{p.ayuda}</p>
            <div className="space-y-6">{p.contenido}</div>
          </div>
        ) : null
      )}
    </div>
  );
}

/** Abre otra pestaña de Bot IA desde adentro de una pestaña (por ejemplo «Probar la propuesta» → Comparar). */
export function irAPestana(id: string) {
  const url = new URL(window.location.href);
  url.searchParams.set("pestana", id);
  window.history.replaceState(window.history.state, "", url.toString());
  window.dispatchEvent(new Event("bot-pestana"));
  window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}
