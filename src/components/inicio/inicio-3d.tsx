"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { horaEnBuenosAires, saludoPorHora } from "@/lib/hoy/resumen-hoy";
import { CLAVE_INICIO, CODIGO_MS, FUNDIDO_MS } from "./recorrido";
import styles from "./inicio-3d.module.css";

type Escena = ReturnType<typeof import("./escena").montarEscena>;

// Fragmentos públicos de resumen-hoy.ts y de esta pantalla. Nunca se
// interpolan los datos del perfil ni se envía código del servidor al cliente.
function Codigo() {
  return (
    <>
      <code><b>const</b> ahora = <b>new</b> Date();</code>
      <code><b>const</b> hora = horaEnBuenosAires(ahora);</code>
      <code><b>if</b> (hora &gt;= 5 &amp;&amp; hora &lt; 12)</code>
      <code><b>return</b> <em>&quot;Buen día&quot;</em>;</code>
      <code><b>if</b> (hora &gt;= 12 &amp;&amp; hora &lt; 20)</code>
      <code><b>return</b> <em>&quot;Buenas tardes&quot;</em>;</code>
      <code><b>return</b> <em>&quot;Buenas noches&quot;</em>;</code>
    </>
  );
}

export function Inicio3D({ saludoInicial }: { saludoInicial: string }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const monitor = useRef<HTMLButtonElement>(null);
  const codigo = useRef<HTMLDivElement>(null);
  const primera = useRef(false);
  const entrar = useRef<() => void>(() => {});
  const saltar = useRef<() => void>(() => {});
  const [saludo, setSaludo] = useState(saludoInicial);

  useLayoutEffect(() => {
    const modal = dialogo.current!;
    const lienzo = canvas.current!;
    const boton = monitor.current!;
    const lineas = codigo.current!;
    try {
      // El segundo montaje de StrictMode pertenece a la misma visita.
      if (!primera.current && sessionStorage.getItem(CLAVE_INICIO)) return;
      sessionStorage.setItem(CLAVE_INICIO, "1");
      primera.current = true;
      if (!lienzo.getContext("webgl2") || !modal.showModal) return;
      modal.showModal();
    } catch {
      return;
    }

    let escena: Escena | undefined;
    let estado: "espera" | "viaje" | "fundido" | "cerrado" = "espera";
    let reloj: number;
    let salida: number;
    const reducir = matchMedia("(prefers-reduced-motion: reduce)");

    function actualizar() {
      const ahora = new Date();
      const hora = horaEnBuenosAires(ahora);
      setSaludo(saludoPorHora(hora));
      reloj = window.setTimeout(actualizar, 3600000 - (ahora.getTime() % 3600000));
    }
    function cerrar() {
      if (estado === "cerrado") return;
      estado = "cerrado";
      clearTimeout(reloj);
      clearTimeout(salida);
      reducir.removeEventListener("change", cambiarMovimiento);
      lienzo.removeEventListener("webglcontextlost", cerrar);
      modal.close();
      escena?.desmontar();
    }
    function terminar() {
      cerrar();
      document.getElementById("contenido")?.focus({ preventScroll: true });
    }
    function fundir() {
      if (estado === "cerrado" || estado === "fundido") return;
      estado = "fundido";
      clearTimeout(salida);
      modal.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FUNDIDO_MS, easing: "ease-out" });
      salida = window.setTimeout(terminar, FUNDIDO_MS);
    }
    function cambiarMovimiento() {
      if (reducir.matches && estado === "viaje") fundir();
    }
    function sumergir() {
      if (estado !== "viaje") return;
      lineas.hidden = false;
      // Cada renglón ocupa una altura distinta. Los más externos avanzan
      // más rápido para abrir un espacio en el centro, sin cruzarse.
      for (const [i, linea] of Array.from(lineas.children).entries()) {
        const distancia = Math.abs(i - 3);
        linea.animate([
          { transform: "translateZ(-130px)", opacity: 0 },
          { opacity: 1, offset: 0.2 },
          { transform: "translateZ(" + (60 + distancia * 48) + "px)", opacity: 1 },
        ], { duration: CODIGO_MS, easing: "ease-out", fill: "forwards" });
      }
      salida = window.setTimeout(fundir, CODIGO_MS);
    }
    saltar.current = fundir;
    entrar.current = () => {
      if (estado !== "espera") return;
      if (reducir.matches || !escena) return fundir();
      estado = "viaje";
      escena.entrar(sumergir);
    };
    actualizar();
    reducir.addEventListener("change", cambiarMovimiento);
    lienzo.addEventListener("webglcontextlost", cerrar);
    import("./escena").then(({ montarEscena }) => {
      if (estado !== "espera") return;
      escena = montarEscena(lienzo, boton, terminar);
    }).catch(terminar);
    return cerrar;
  }, []);

  return (
    <dialog
      ref={dialogo} aria-label="Entrada al panel" data-sin-entrada="" className={styles.inicio}
      onCancel={(e) => { e.preventDefault(); saltar.current(); }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") { e.preventDefault(); saltar.current(); }
        if (e.key === "Tab") e.currentTarget.dataset.teclado = "";
      }}
    >
      <div className={styles.habitacion}>
        <canvas ref={canvas} aria-hidden="true" />
        <button type="button" ref={monitor} className={styles.monitor} onClick={() => entrar.current()} aria-keyshortcuts="Enter">
          <svg aria-hidden="true" viewBox="0 0 80 48" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M4 38h72M17 44h46M23 38a17 17 0 0 1 34 0" />
            {Array.from({ length: 13 }, (_, i) => (
              <path key={i} transform={`rotate(${(i - 6) * 13} 40 38)`} d={i % 2 ? "M40 10v5" : "M40 4v11"} />
            ))}
          </svg>
          <span className={styles.saludo}>{saludo}<span>.</span></span>
          <span className={styles.invitacion}>Tocá la pantalla para entrar</span>
        </button>
      </div>
      <div hidden ref={codigo} className={styles.codigo} aria-hidden="true"><Codigo /></div>
      <button type="button" className={styles.saltar} onClick={() => saltar.current()} aria-keyshortcuts="Escape">
        Saltar
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="m4 3 5 5-5 5M12 3v10" />
        </svg>
      </button>
    </dialog>
  );
}
