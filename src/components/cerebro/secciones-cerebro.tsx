"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { pantallaDeAncla, type IdPantalla } from "@/lib/cerebro/anillo";

export interface SeccionCerebroVista {
  id: IdPantalla;
  titulo: string;
  /** Una línea con la cifra y el contexto, visible con la sección cerrada. */
  resumen: string;
  contenido: ReactNode;
}

/**
 * Todas las funciones del Cerebro en una lista plegable (11/12). Son las mismas que abría el anillo 3D
 * (tablero de pendientes, Jarvis, lo aprendido, el mapa…): nada se perdió. Cada una se abre con su
 * ancla (#pendientes, #aprendido, #mapa y las viejas #alertas, #preguntas…), que es adonde llevan las
 * tarjetas de arriba. El contenido se monta recién al abrirla: una sección cerrada no pide nada a la base.
 */
export function SeccionesCerebro({ secciones }: { secciones: SeccionCerebroVista[] }) {
  const [abiertas, setAbiertas] = useState<Set<IdPantalla>>(() => new Set());

  const abrir = useCallback((id: IdPantalla, desplazar: boolean) => {
    setAbiertas((a) => (a.has(id) ? a : new Set(a).add(id)));
    if (desplazar) window.requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: "start" }));
  }, []);

  useEffect(() => {
    const leer = () => {
      const id = pantallaDeAncla(window.location.hash);
      if (id) abrir(id, true);
    };
    leer();
    window.addEventListener("hashchange", leer);
    return () => window.removeEventListener("hashchange", leer);
  }, [abrir]);

  return (
    <ul className="czf-secciones">
      {secciones.map((s) => {
        const abierta = abiertas.has(s.id);
        return (
          <li key={s.id}>
            <details
              id={s.id}
              className="czf-seccion"
              open={abierta}
              onToggle={(e) => {
                const ahora = (e.currentTarget as HTMLDetailsElement).open;
                setAbiertas((a) => {
                  if (ahora === a.has(s.id)) return a;
                  const b = new Set(a);
                  if (ahora) b.add(s.id);
                  else b.delete(s.id);
                  return b;
                });
              }}
            >
              <summary className="czf-seccion__cab">
                <span className="czf-seccion__tit">{s.titulo}</span>
                <span className="czf-seccion__res">{s.resumen}</span>
              </summary>
              <div className="czf-seccion__cuerpo">{abierta ? s.contenido : null}</div>
            </details>
          </li>
        );
      })}
    </ul>
  );
}
