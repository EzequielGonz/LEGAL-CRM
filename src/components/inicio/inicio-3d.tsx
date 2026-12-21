"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { horaEnBuenosAires, saludoPorHora } from "@/lib/hoy/resumen-hoy";
import { CODIGO_MS } from "./recorrido";
import { CLAVE_INICIO_VISTO, FUNDIDO_LIVIANO_MS as FUNDIDO_MS, debeMostrarInicio, destinoDe, elegirModoInicio } from "@/lib/inicio/politica";
import { sondearEquipo } from "./sonda-equipo";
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

/** Presentación archivada de /perfiles. El ingreso usa el escritorio y el monitor en /login. */
export function Inicio3D({ saludoInicial }: { saludoInicial: string }) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const habitacion = useRef<HTMLDivElement>(null);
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
    const sala = habitacion.current!;
    const lienzo = canvas.current!;
    const boton = monitor.current!;
    const lineas = codigo.current!;
    const selector = destinos.current!;
    // Una vez por sesión del navegador. La Oficina puede mostrar Hoy en un iframe: no consumir la visita real.
    let yaVisto = false;
    let sinAlmacenamiento = false;
    try { yaVisto = sessionStorage.getItem(CLAVE_INICIO_VISTO) !== null; } catch { sinAlmacenamiento = true; }
    if (!debeMostrarInicio({ enMarco: window.top !== window.self, yaVisto: yaVisto && !primera.current, sinAlmacenamiento })) return;
    try {
      sessionStorage.setItem(CLAVE_INICIO_VISTO, "1");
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
      lienzo.removeEventListener("webglcontextlost", pasarALiviano);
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
    // Los dos botones. Se llega desde el viaje 3D o, en la versión liviana, directo desde la espera.
    function elegir() {
      if (estado !== "viaje" && estado !== "espera") return;
      estado = "selector";
      clearTimeout(salida);
      selector.hidden = false;
      // Auditoría ola 1: la habitación sale del árbol accesible ya (su botón del monitor quedaba debajo, obsoleto)
      // y se oculta del todo al terminar el fundido.
      sala.inert = true;
      selector.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FUNDIDO_MS, easing: "ease-out" });
      panel.current?.focus({ preventScroll: true });
      salida = window.setTimeout(() => {
        lineas.hidden = true;
        sala.hidden = true;
        liberarEscena();
      }, FUNDIDO_MS);
    }
    // WebGL no está, se perdió o la escena no bajó: la versión sin 3D, sin cortar el ingreso.
    function pasarALiviano() {
      lienzo.removeEventListener("webglcontextlost", pasarALiviano);
      if (estado === "cerrado" || estado === "fundido") return;
      if (estado === "selector") { liberarEscena(); return; }
      clearTimeout(salida);
      liberarEscena();
      sala.hidden = true;
      lineas.hidden = true;
      elegir();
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
      // Medir en el plano del vidrio antes de arrancar las animaciones.
      const filas = Array.from(lineas.querySelectorAll("code"));
      const activa = filas.find((fila) => fila.dataset.activo === "true") ?? filas[Math.floor(filas.length / 2)];
      const indice = filas.indexOf(activa);
      const ancho = lineas.clientWidth;
      const alto = lineas.clientHeight;
      const ultima = filas[filas.length - 1];
      const anchoBloque = Math.max(...filas.map((fila) => fila.offsetWidth));
      const altoBloque = ultima.offsetTop + ultima.offsetHeight - filas[0].offsetTop;
      const dx = (ancho - activa.offsetWidth) / 2 - activa.offsetLeft;
      const dy = (alto - activa.offsetHeight) / 2 - activa.offsetTop;
      const perspectiva = parseFloat(getComputedStyle(lineas).perspective);
      // Reservar 64 px a cada extremo mantiene el punto de fuga centrado
      // y las líneas fuera de la zona de Saltar, incluso en horizontal.
      const altoUtil = Math.max(1, alto - 2 * 64);
      const centrado = (alto - altoBloque) / 2 - filas[0].offsetTop;
      const tope = Math.min(ancho * 0.94 / anchoBloque, altoUtil / altoBloque);
      const lectura = Math.min(1.14, tope * 0.82);
      const frente = Math.min(lectura * 1.9, tope * 0.94);
      const final = Math.min(2.6, ancho * 0.86 / activa.offsetWidth);
      // Repartir el espacio libre a la máxima escala entre el paneo de
      // cámara y la separación de las filas, sin recortar ninguna.
      const margen = Math.max(0, (altoUtil / frente - altoBloque) / 2);
      const paneo = centrado + Math.max((dy - centrado) / 2, -margen / 2);
      const apertura = Math.min(activa.offsetHeight * 0.65, margen / 2 / (filas.length - 1));
      // Inversa de la proyección CSS. El avance en Z queda limitado por el
      // ancho del código y la salida por el de la única línea que sigue en foco.
      const plano = (escala: number, x = 0, y = 0, giro = 0) =>
        `translate3d(${x}px, ${y}px, ${perspectiva * (1 - 1 / escala)}px) rotateY(${giro}deg)`;

      lineas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 100, easing: "ease-out" });
      for (const [i, fila] of filas.entries()) {
        const foco = fila === activa;
        const entrada = 0.06 * i / (filas.length - 1);
        // Primero se endereza el bloque entero. La cámara sigue avanzando
        // mientras se leen las condiciones, todavía en el mismo plano.
        const cuadros: Keyframe[] = [
          { offset: 0, transform: plano(lectura * 0.71, -anchoBloque * 0.06, centrado, 12), opacity: 0, easing: "ease-out" },
          { offset: entrada, opacity: 0 },
          { offset: entrada + 0.1, opacity: foco ? 1 : 0.9 },
          { offset: 0.36, transform: plano(lectura, 0, centrado), easing: "ease-in" },
        ];
        if (foco) {
          cuadros.push(
            { offset: 0.71, transform: plano(Math.min(lectura * 1.23, frente), dx * 0.45, paneo), easing: "ease-out" },
            { offset: 0.88, transform: plano(final * 0.85, dx, dy), opacity: 1 },
            { offset: 1, transform: plano(final, dx, dy), opacity: 0 },
          );
        } else {
          // Los planos exteriores pasan primero. Separarlos en la dirección
          // opuesta al saludo deja libre su recorrido hacia el centro.
          const distancia = Math.abs(i - indice) / (filas.length - 1);
          const paso = 0.74 - distancia * 0.2;
          const escala = Math.min(lectura * (1.3 + distancia * 0.6), frente);
          const separar = (i - indice) * apertura;
          cuadros.push(
            { offset: paso - 0.16, opacity: 0.9 },
            { offset: paso, transform: plano(escala, 0, paneo + separar), opacity: 0 },
            { offset: 1, opacity: 0 },
          );
        }
        fila.animate(cuadros, { duration: CODIGO_MS, fill: "forwards" });
      }
      salida = window.setTimeout(elegir, CODIGO_MS);
    }
    // «Panel» y «Saltar» llevan a /hoy: ya estamos ahí, así que solo se cierra la entrada (sin perder el perfil).
    saltar.current = () => {
      const destino = destinoDe("saltar", location.pathname);
      if (destino) location.assign(destino); else fundir();
    };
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
    // Sin 3D (movimiento reducido, sin WebGL o equipo lento) no se descarga Three.js.
    if (elegirModoInicio(sondearEquipo()) === "liviano") {
      sala.hidden = true;
      elegir();
      return cerrar;
    }
    lienzo.addEventListener("webglcontextlost", pasarALiviano);
    import("./escena").then(({ montarEscena }) => {
      if (estado !== "espera") return;
      escena = montarEscena(lienzo, boton, pasarALiviano, ciudad.current!);
      if (pendiente) entrar.current();
    }).catch(pasarALiviano);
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
      <div ref={habitacion} className={styles.habitacion}>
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
            <a href={destinoDe("empresa", "/hoy") ?? "/oficina"}>Empresa autónoma <Flecha /></a>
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
