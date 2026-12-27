"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { sondearEquipo } from "@/components/inicio/sonda-equipo";
import type { Motor } from "@/components/sala/motor";
import type { NegocioSala } from "@/lib/portada/sala";

export type EstadoMotor = "cargando" | "3d" | "sin-3d";
/** Preferencia guardada: «si» abre el 3D aunque el equipo no tenga placa de video. */
export const CLAVE_3D = "sala-3d";
export const CLAVE_VISTA = "panel-sala-vista";
/** En esta pestaña el 3D anduvo trabado: no se vuelve a intentar hasta que lo pidan. */
export const CLAVE_TRABA = "sala-3d-trabada";

/** Sin placa la sala anda a los saltos: se queda la foto, que hace lo mismo. */
function tieneVideo(): boolean {
  const e = sondearEquipo();
  let forzado = false;
  try {
    if (sessionStorage.getItem(CLAVE_TRABA)) return false;
    forzado = localStorage.getItem(CLAVE_3D) === "si";
  } catch {}
  return e.webgl && (forzado || (!e.gpuSoftware && !e.ahorroDatos));
}

async function cargarLogo(propio: string | null | undefined, slug: string): Promise<HTMLImageElement> {
  const abrir = async (src: string) => {
    const i = new Image();
    i.crossOrigin = "anonymous"; // sin permiso de origen, el 3D no puede usar la imagen
    i.src = src;
    await i.decode();
    return i;
  };
  const deFabrica = `/logos/${slug}-panel.png`;
  return (propio ? abrir(propio).catch(() => abrir(deFabrica)) : abrir(deFabrica)).catch(() => new Image());
}

/** Hora de Argentina, la misma del saludo y de la foto. */
const horaDe = (d: Date) => {
  const [h, m] = d.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "America/Argentina/Buenos_Aires" }).split(":").map(Number);
  return h + m / 60;
};

/**
 * Carga la sala después de que la pantalla ya se puede usar y le pasa los datos cada vez que cambian. Si el equipo no
 * abre 3D, quedan las mismas pantallas dibujadas en 2D para la vista de lista.
 */
export function useMotor({ mundo, negocios, logos, quieto, tapada, listo }: { mundo: RefObject<HTMLElement | null>; negocios: NegocioSala[]; logos: Partial<Record<string, string | null>>; quieto: boolean; /** La vista de lista la cubre: no se dibuja. */ tapada: boolean; /** Ya hay cifras (o se sabe que no): recién ahí se arma, para no demorarlas. */ listo: boolean }) {
  const [estado, setEstado] = useState<EstadoMotor>("cargando");
  const [motor, setMotor] = useState<Motor | null>(null);
  const [trabado, setTrabado] = useState(false);
  /** El motor guarda este arreglo: se le cambian los valores, nunca el arreglo. */
  const datos = useRef(negocios.map((n) => ({ ...n })));
  const logosAlAbrir = useRef(logos);
  const quietoAlAbrir = useRef(quieto);

  useEffect(() => {
    const nodo = mundo.current;
    if (!nodo || !listo) return;
    const corte = new AbortController();
    const { signal } = corte;
    const corte3d = new AbortController();
    signal.addEventListener("abort", () => corte3d.abort());
    const stage = document.createElement("canvas");
    stage.className = "sv-escena";
    stage.setAttribute("aria-hidden", "true");
    const letra = getComputedStyle(nodo).fontFamily;
    let m: Motor | null = null;

    const en2d = (plano: Motor) => {
      corte3d.abort();
      for (const a of m?.sala?.anclas ?? []) a.style.transform = "";
      stage.remove();
      setMotor(plano);
      setEstado("sin-3d");
    };
    const abrir = async () => {
      const [modulo, imagenes] = await Promise.all([import("@/components/sala/motor"), Promise.all(datos.current.map((n) => cargarLogo(logosAlAbrir.current[n.slug], n.slug)))]);
      if (signal.aborted) return;
      // Las cifras de la pared salen ya, sobre la foto; el 3D la reemplaza cuando está.
      const plano = modulo.soloPantallas({ negocios: datos.current, logos: imagenes, letra, senal: signal });
      if (!tieneVideo()) return en2d(plano);
      setMotor(plano);
      nodo.prepend(stage);
      // Si la placa corta el 3D, también mientras se arma, queda la foto con las mismas funciones.
      stage.addEventListener("webglcontextlost", () => { if (!signal.aborted) en2d(plano); }, { signal: corte3d.signal });
      try {
        m = await modulo.montarMotor({ negocios: datos.current, logos: imagenes, letra, nodos: { stage, mundo: nodo }, senal: corte3d.signal });
      } catch (e) {
        if (signal.aborted) return;
        console.warn("[sala] sin 3D:", e);
        return en2d(plano);
      }
      const sala = m.sala!;
      sala.siSeTraba(() => {
        if (signal.aborted) return;
        try {
          sessionStorage.setItem(CLAVE_TRABA, "1");
          localStorage.removeItem(CLAVE_3D);
        } catch {}
        setTrabado(true);
        en2d(plano);
      });
      sala.quieto(quietoAlAbrir.current);
      sala.ponerHora(horaDe(new Date()));
      const cada = setInterval(() => sala.ponerHora(horaDe(new Date())), 600_000);
      corte3d.signal.addEventListener("abort", () => clearInterval(cada));
      setMotor(m);
      setEstado("3d");
    };
    abrir().catch((e) => {
      if (signal.aborted) return;
      console.warn("[sala] no se pudo cargar:", e);
      stage.remove();
      setEstado("sin-3d");
    });
    return () => {
      corte.abort();
      stage.remove();
    };
  }, [mundo, listo]);

  useEffect(() => {
    negocios.forEach((n, i) => Object.assign(datos.current[i], n));
    if (!motor?.sala) return; // sin 3D, los escritorios se dibujan recién al abrir la lista
    datos.current.forEach((_, i) => motor.Puesto.dibujar(i, false));
    motor.sala.repintar();
  }, [motor, negocios]);

  useEffect(() => {
    quietoAlAbrir.current = quieto;
    motor?.sala?.quieto(quieto);
  }, [motor, quieto]);

  // Un minuto sin tocar nada: la escena se detiene y sigue al primer movimiento.
  useEffect(() => {
    const sala = motor?.sala;
    if (!sala) return;
    sala.pausar(tapada);
    if (tapada) return;
    let espera: ReturnType<typeof setTimeout>;
    let dormida = false;
    const despertar = () => {
      clearTimeout(espera);
      if (dormida) sala.pausar((dormida = false));
      espera = setTimeout(() => sala.pausar((dormida = true)), 60_000);
    };
    despertar();
    const eventos = ["pointermove", "pointerdown", "keydown", "focusin"] as const;
    eventos.forEach((e) => window.addEventListener(e, despertar, { passive: true }));
    return () => {
      clearTimeout(espera);
      eventos.forEach((e) => window.removeEventListener(e, despertar));
    };
  }, [motor, tapada]);

  return { estado, motor, trabado };
}
