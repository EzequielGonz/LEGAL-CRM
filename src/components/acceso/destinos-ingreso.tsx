"use client";

import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { destinosDeIngreso } from "@/lib/inicio/politica";
import estilos from "./destinos-ingreso.module.css";

type Cual = "panel" | "empresa";

/**
 * Los dos destinos que aparecen en el monitor con el PIN validado (24/12, pedido del dueño). Es la misma
 * pantalla con escena y sin ella. Son enlaces comunes: recargan la página para que el servidor lea la sesión
 * recién abierta. No hay salida automática: se elige siempre.
 */
export function DestinosIngreso({ destino }: { destino: string }) {
  const { panel, empresa } = destinosDeIngreso(destino);
  const primero = useRef<HTMLAnchorElement>(null);
  const [yendo, setYendo] = useState<Cual | null>(null);

  useEffect(() => {
    primero.current?.focus({ preventScroll: true });
    // Al volver con «Atrás», el navegador puede mostrar esta misma página: que no quede en «Abriendo».
    const alVolver = (evento: PageTransitionEvent) => { if (evento.persisted) setYendo(null); };
    window.addEventListener("pageshow", alVolver);
    return () => window.removeEventListener("pageshow", alVolver);
  }, []);

  function elegir(cual: Cual) {
    return (evento: MouseEvent) => {
      // Con Ctrl, Cmd o Mayús se abre aparte y esta pantalla sigue igual.
      if (!evento.ctrlKey && !evento.metaKey && !evento.shiftKey) setYendo(cual);
    };
  }

  const opcion = (cual: Cual, nombre: string, icono: ReactNode, datos: { href: string; detalle: string }, estado?: string) => (
    <a
      ref={cual === "panel" ? primero : undefined}
      href={datos.href}
      onClick={elegir(cual)}
      className={`${estilos.destino} ${estilos[cual]}`}
      data-yendo={yendo === cual || undefined}
      aria-labelledby={`destino-${cual}`}
      aria-describedby={`destino-${cual}-detalle`}
    >
      <svg aria-hidden="true" viewBox="0 0 32 32" className={estilos.icono}>{icono}</svg>
      <span className={estilos.textos}>
        <span id={`destino-${cual}`} className={estilos.nombre}>{nombre}</span>
        <span id={`destino-${cual}-detalle`} className={estilos.detalle}>
          {estado && <span className={estilos.estado}>{estado}. </span>}
          {datos.detalle}
        </span>
      </span>
    </a>
  );

  return (
    <main className={estilos.monitor}>
      <nav aria-labelledby="destinos-titulo" className={estilos.contenido}>
        <h1 id="destinos-titulo" className={estilos.titulo}>¿A dónde querés entrar?</h1>
        <div className={estilos.destinos}>
          {opcion("panel", "Panel", <path d="M4 6h24v20H4zM4 12h24M13 12v14" />, panel)}
          {opcion("empresa", "Empresa autónoma", <path d="M6 28V6h13v22M19 13h7v15M3 28h26M10.5 11h4M10.5 16h4M10.5 21h4" />, empresa, "En preparación")}
        </div>
        <p role="status" className="sr-only">
          {yendo ? `Abriendo ${yendo === "panel" ? "el Panel" : "Empresa autónoma"}…` : "Listo, ya ingresaste."}
        </p>
      </nav>
    </main>
  );
}
