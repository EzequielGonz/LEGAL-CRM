export const CLAVE_INICIO = "panel-inicio-3d-visto";
export const ACERCAMIENTO_MS = 1100;
export const CODIGO_MS = 1100;
export const FUNDIDO_MS = 200;

export const limitar = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

export function calidadReducida(equipo: { tactil: boolean; ancho: number; nucleos: number; memoria?: number }) {
  return equipo.tactil || equipo.ancho <= 768 || equipo.nucleos <= 4 || (equipo.memoria ?? 8) <= 4;
}

export function encuadre(aspecto: number) {
  // Una misma distancia de trabajo. En retrato se abre el ángulo vertical
  // y se reserva lugar para el marco completo a ambos lados.
  const tangente = Math.max(0.365, 0.403 / aspecto);
  return {
    vertical: aspecto < 1.1,
    fov: 2 * Math.atan(tangente) * 180 / Math.PI,
    distanciaFinal: 0.96 * Math.min(0.405 / 2, 0.72 / (2 * aspecto)) / tangente,
  };
}

// Dos punteros miden la distancia entre dedos. Al soltar uno, el otro
// puede seguir moviendo la mirada, pero el gesto ya no es un toque.
export function gestos(zona: HTMLElement, mover: (dx: number, dy: number) => void, zoom: (factor: number) => void) {
  const puntos = new Map<number, PointerEvent>();
  let inicio: PointerEvent | undefined;
  let arrastre = false;
  const distancia = () => {
    const [a, b] = puntos.values();
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  };
  function bajar(e: PointerEvent) {
    if (e.button !== 0) return;
    if (puntos.size === 0) {
      arrastre = false;
      inicio = e;
    } else arrastre = true;
    puntos.set(e.pointerId, e);
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  }
  function desplazar(e: PointerEvent) {
    const anterior = puntos.get(e.pointerId);
    if (!anterior || !inicio) return;
    const previa = puntos.size === 2 ? distancia() : 0;
    puntos.set(e.pointerId, e);
    if (puntos.size === 2 && previa > 0) {
      zoom(distancia() / previa);
    } else if (puntos.size === 1) {
      if (Math.hypot(e.clientX - inicio.clientX, e.clientY - inicio.clientY) > 5) arrastre = true;
      if (arrastre) mover(e.clientX - anterior.clientX, e.clientY - anterior.clientY);
    }
  }
  function soltar(e: PointerEvent) {
    puntos.delete(e.pointerId);
  }
  function filtrarClick(e: MouseEvent) {
    if (arrastre && e.detail) e.stopPropagation();
  }
  function rueda(e: WheelEvent) {
    e.preventDefault();
    zoom(Math.exp(-limitar(e.deltaY * (e.deltaMode === 0 ? 1 : 16), -180, 180) * 0.0015));
  }

  const eventos = new AbortController();
  const { signal } = eventos;
  zona.addEventListener("pointerdown", bajar, { signal });
  zona.addEventListener("pointermove", desplazar, { signal });
  zona.addEventListener("lostpointercapture", soltar, { signal });
  zona.addEventListener("pointerup", soltar, { signal });
  zona.addEventListener("pointercancel", soltar, { signal });
  zona.addEventListener("click", filtrarClick, { capture: true, signal });
  zona.addEventListener("wheel", rueda, { passive: false, signal });
  return () => eventos.abort();
}
