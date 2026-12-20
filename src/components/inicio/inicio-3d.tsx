"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { horaEnBuenosAires, saludoPorHora } from "@/lib/hoy/resumen-hoy";
import { CLAVE_INICIO, CODIGO_MS, FUNDIDO_MS } from "./recorrido";
import styles from "./inicio-3d.module.css";

type Escena = ReturnType<typeof import("./escena").montarEscena>;

function Horizonte({ saludo }: { saludo: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 80 50" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
      <path d="M4 40h72M18 46h44" />
      {saludo === "Buenas noches" ? (
        <path d="M44 4a17 17 0 1 0 13 24A20 20 0 0 1 44 4ZM61 7v10m-5-5h10M20 19v6m-3-3h6" />
      ) : (
        <g transform={saludo === "Buen día" ? undefined : "translate(10 -1) scale(.75)"}>
          <path d={saludo === "Buen día" ? "M24 40a16 16 0 0 1 32 0" : "M24 40a16 16 0 1 1 32 0q-16 24-32 0"} />
          {Array.from({ length: 13 }, (_, i) => (
            <path key={i} transform={`rotate(${(i - 6) * 13} 40 40)`} d={i % 2 ? "M40 12v5" : "M40 6v11"} />
          ))}
        </g>
      )}
    </svg>
  );
}

function Flecha() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true" stroke="currentColor" strokeWidth="1.5">
      <path d="M3 12h17m-7-7 7 7-7 7" />
    </svg>
  );
}

// Solo fragmentos públicos de resumen-hoy.ts y de esta pantalla. La rama
// iluminada coincide con el saludo que acaba de mostrar el monitor.
function Codigo({ saludo }: { saludo: string }) {
  return (
    <>
      <code><b>const</b> ahora = <b>new</b> Date();</code>
      <code><b>const</b> hora = horaEnBuenosAires(ahora);</code>
      <code><b>if</b> (hora &gt;= 5 &amp;&amp; hora &lt; 12)</code>
      <code data-activo={saludo === "Buen día"}><b>return</b> <em>&quot;Buen día&quot;</em>;</code>
      <code><b>if</b> (hora &gt;= 12 &amp;&amp; hora &lt; 20)</code>
      <code data-activo={saludo === "Buenas tardes"}><b>return</b> <em>&quot;Buenas tardes&quot;</em>;</code>
      <code data-activo={saludo === "Buenas noches"}><b>return</b> <em>&quot;Buenas noches&quot;</em>;</code>
    </>
  );
}

export function Inicio3D({ saludoInicial }: { saludoInicial: string }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const monitor = useRef<HTMLButtonElement>(null);
  const codigo = useRef<HTMLDivElement>(null);
  const destinos = useRef<HTMLElement>(null);
  const panel = useRef<HTMLButtonElement>(null);
  const ciudad = useRef<HTMLCanvasElement>(null);
  const primera = useRef(false);
  const entrar = useRef<() => void>(() => {});
  const saltar = useRef<() => void>(() => {});
  const [saludo, setSaludo] = useState(saludoInicial);
  const [horaLocal, setHoraLocal] = useState("");

  useLayoutEffect(() => {
    const modal = dialogo.current!;
    const lienzo = canvas.current!;
    const boton = monitor.current!;
    const lineas = codigo.current!;
    const selector = destinos.current!;
    // La Oficina puede mostrar Hoy en un iframe. No consumir la visita real.
    if (window.top !== window.self) return;
    try {
      if (!primera.current && sessionStorage.getItem(CLAVE_INICIO)) return;
      sessionStorage.setItem(CLAVE_INICIO, "1");
      primera.current = true;
      modal.showModal();
    } catch {
      return;
    }

    let escena: Escena | undefined;
    let estado: "espera" | "viaje" | "selector" | "fundido" | "cerrado" = "espera";
    let pendiente = false;
    let reloj: number;
    let salida: number;
    const reducir = matchMedia("(prefers-reduced-motion: reduce)");
    const horaArgentina = new Intl.DateTimeFormat("es-AR", {
      timeZone: "America/Argentina/Buenos_Aires", hourCycle: "h23", hour: "2-digit", minute: "2-digit",
    });

    function actualizar() {
      const ahora = new Date();
      setSaludo(saludoPorHora(horaEnBuenosAires(ahora)));
      setHoraLocal(horaArgentina.format(ahora));
      reloj = window.setTimeout(actualizar, 60000 - (ahora.getTime() % 60000));
    }
    function liberarEscena() {
      lienzo.removeEventListener("webglcontextlost", terminar);
      escena?.desmontar();
      escena = undefined;
    }
    function cerrar() {
      if (estado === "cerrado") return;
      estado = "cerrado";
      clearTimeout(reloj);
      clearTimeout(salida);
      reducir.removeEventListener("change", cambiarMovimiento);
      modal.close();
      liberarEscena();
    }
    function terminar() {
      if (estado === "cerrado") return;
      cerrar();
      document.getElementById("contenido")?.focus({ preventScroll: true });
    }
    function fundir() {
      if (estado === "cerrado" || estado === "fundido") return;
      estado = "fundido";
      clearTimeout(salida);
      modal.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FUNDIDO_MS, easing: "ease-in", fill: "forwards" });
      salida = window.setTimeout(terminar, FUNDIDO_MS);
    }
    function elegir() {
      if (estado !== "viaje") return;
      estado = "selector";
      clearTimeout(salida);
      selector.hidden = false;
      selector.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FUNDIDO_MS, easing: "ease-out" });
      panel.current?.focus({ preventScroll: true });
      salida = window.setTimeout(() => {
        lineas.hidden = true;
        liberarEscena();
      }, FUNDIDO_MS);
    }
    function cambiarMovimiento() {
      if (reducir.matches && estado === "viaje") {
        escena?.detener();
        lineas.getAnimations({ subtree: true }).forEach((a) => a.pause());
        elegir();
      }
    }
    function sumergir() {
      if (estado !== "viaje") return;
      lineas.hidden = false;
      // Medir una vez, antes de proyectar. El punto de fuga sigue al saludo real.
      const filas = Array.from(lineas.querySelectorAll("code"));
      const activa = filas.find((fila) => fila.dataset.activo === "true") ?? filas[Math.floor(filas.length / 2)];
      const indice = filas.indexOf(activa);
      const ancho = lineas.clientWidth;
      const dx = (ancho - activa.offsetWidth) / 2 - activa.offsetLeft;
      const dy = (lineas.clientHeight - activa.offsetHeight) / 2 - activa.offsetTop;
      const perspectiva = parseFloat(getComputedStyle(lineas).perspective);
      const base = Math.min(1, ancho * 0.66 / Math.max(...filas.map((fila) => fila.offsetWidth)));
      const final = Math.min(2.5, ancho * 0.88 / activa.offsetWidth);
      // Inversa de la proyección CSS para acotar el ancho incluso al acercarnos.
      const plano = (escala: number, x = 0, y = 0) =>
        `translate3d(${x}px, ${y}px, ${perspectiva * (1 - 1 / escala)}px)`;

      lineas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: "ease-out" });
      for (const [i, fila] of filas.entries()) {
        const radio = Math.abs(i - (filas.length - 1) / 2);
        const foco = fila === activa;
        const entrada = i * 0.02;
        // La mirada sube o baja con todo el bloque. Los planos más cercanos
        // se abren primero y recién cuando pasan se centra la línea dorada.
        const cuadros: Keyframe[] = [
          { offset: 0, transform: plano(base * (0.64 + radio * 0.04)), opacity: 0 },
          { offset: entrada, opacity: 0 },
          { offset: entrada + 0.14, opacity: foco ? 1 : 0.9 },
          { offset: 0.36, transform: plano(base * (0.96 + radio * 0.04)) },
        ];
        if (!foco) {
          const apagar = 0.66 - Math.abs(i - indice) * 0.024;
          cuadros.push({ offset: apagar - 0.15, opacity: 0.9 }, { offset: apagar, opacity: 0 });
        }
        cuadros.push({
          offset: 0.66, transform: plano(base * (1.13 + radio * 0.07), foco ? dx * 0.3 : 0, dy * 0.3),
          easing: "cubic-bezier(.22,.13,.42,1)",
        });
        if (foco) {
          cuadros.push(
            { offset: 0.86, transform: plano(Math.min(1.72, final), dx, dy), opacity: 1 },
            { offset: 1, transform: plano(final, dx, dy), opacity: 0 },
          );
        } else cuadros.push({ offset: 1, opacity: 0 });
        fila.animate(cuadros, { duration: CODIGO_MS, fill: "forwards" });
      }
      salida = window.setTimeout(elegir, CODIGO_MS);
    }
    saltar.current = fundir;
    entrar.current = () => {
      if (estado !== "espera") return;
      if (!escena) { pendiente = true; return; }
      estado = "viaje";
      modal.focus({ preventScroll: true });
      boton.disabled = true;
      if (reducir.matches) elegir();
      else escena.entrar(sumergir);
    };
    actualizar();
    reducir.addEventListener("change", cambiarMovimiento);
    lienzo.addEventListener("webglcontextlost", terminar);
    import("./escena").then(({ montarEscena }) => {
      if (estado !== "espera") return;
      escena = montarEscena(lienzo, boton, terminar, ciudad.current!);
      if (pendiente) entrar.current();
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
        if (e.key === "Enter" && (e.repeat || e.target === e.currentTarget)) {
          e.preventDefault();
          if (!e.repeat) entrar.current();
        }
      }}
    >
      <div className={styles.habitacion}>
        <span className={styles.cargando} role="status">Preparando el escritorio…</span>
        <canvas ref={canvas} aria-hidden="true" />
        <button type="button" ref={monitor} className={styles.monitor} onClick={() => entrar.current()} aria-keyshortcuts="Enter">
          <Horizonte saludo={saludo} />
          <span className={styles.saludo}>{saludo}<span>.</span></span>
          <span className={styles.invitacion}>Tocá la pantalla para entrar</span>
        </button>
      </div>
      <div hidden ref={codigo} className={styles.codigo} aria-hidden="true"><Codigo saludo={saludo} /></div>
      <section hidden ref={destinos} className={styles.destinos} aria-labelledby="inicio-destino">
        <canvas ref={ciudad} aria-hidden="true" />
        <div className={styles.eleccion}>
          <span className={styles.hora}>Buenos Aires <time>{horaLocal}</time></span>
          <h2 id="inicio-destino">¿A dónde querés entrar?</h2>
          <div className={styles.acciones}>
            <button type="button" ref={panel} onClick={() => saltar.current()}>Panel <Flecha /></button>
            <a href="/oficina">Empresa autónoma <Flecha /></a>
          </div>
        </div>
      </section>
      <button type="button" className={styles.saltar} onClick={() => saltar.current()} aria-keyshortcuts="Escape">
        Saltar
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="m4 3 5 5-5 5M12 3v10" />
        </svg>
      </button>
    </dialog>
  );
}
