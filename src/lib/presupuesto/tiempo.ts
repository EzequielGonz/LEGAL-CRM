/**
 * Tiempo máximo de una llamada a la IA (11/12, auditoría B: C1, C2 y P2).
 * Sin red ni base: se prueba solo. Corta de verdad (aborta el pedido) y
 * rechaza con `TiempoAgotadoIAError`, así el latido no queda colgado hasta
 * que Vercel corta la función a los 60 s.
 */

export class TiempoAgotadoIAError extends Error {
  constructor(public readonly ms: number) {
    super(`La IA tardó más de ${Math.round(ms / 1000)} segundos.`);
    this.name = "TiempoAgotadoIAError";
  }
}

/**
 * Corre `tarea` con una señal que se aborta a los `ms` (o antes, si se
 * aborta `externa`). Si vence el plazo, rechaza con TiempoAgotadoIAError
 * aunque la tarea no respete la señal.
 */
export async function conTiempoMaximo<T>(tarea: (senal: AbortSignal) => Promise<T>, ms: number, externa?: AbortSignal | null): Promise<T> {
  const corte = new AbortController();
  const alAbortarAfuera = () => corte.abort(externa?.reason);
  if (externa) {
    if (externa.aborted) corte.abort(externa.reason);
    else externa.addEventListener("abort", alAbortarAfuera, { once: true });
  }
  let reloj: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      tarea(corte.signal),
      new Promise<never>((_, rechazar) => {
        reloj = setTimeout(() => {
          corte.abort();
          rechazar(new TiempoAgotadoIAError(ms));
        }, Math.max(1, ms));
      }),
    ]);
  } finally {
    if (reloj) clearTimeout(reloj);
    externa?.removeEventListener("abort", alAbortarAfuera);
  }
}
