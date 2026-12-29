/**
 * Resultado de «Cerrar como perdidos» en «Hoy» (21/12, ola 3). Antes el servidor respondía «Se cerraron N» aunque
 * algunos fallaran; ahora informa cerradas y fallidas por separado y la pantalla lo dice tal cual.
 * Pura: la usan la ruta `/api/hoy/descartar` y el botón del navegador.
 */

export interface ResultadoDescartar {
  /** Cuántos quedaron como perdidos. */
  cerrados: number;
  /** Cuántos se intentaron cerrar y no se pudo. */
  fallidos: number;
}

export type TonoDescartar = "ok" | "parcial" | "error" | "nada";

export interface AvisoDescartar {
  tono: TonoDescartar;
  texto: string;
}

const n = (x: unknown) => (typeof x === "number" && Number.isFinite(x) && x > 0 ? Math.floor(x) : 0);

/** Lee la respuesta del servidor sin confiar en su forma: lo que falta cuenta como cero. */
export function leerResultadoDescartar(j: unknown): ResultadoDescartar {
  const o = (j ?? {}) as Record<string, unknown>;
  return { cerrados: n(o.cerrados), fallidos: n(o.fallidos) };
}

/** Qué se le dice a la persona después de cerrar. Nunca «se cerraron N» si alguno falló. */
export function avisoDescartar(r: ResultadoDescartar): AvisoDescartar {
  const cerrados = n(r.cerrados);
  const fallidos = n(r.fallidos);
  if (cerrados === 0 && fallidos === 0) return { tono: "nada", texto: "No había descartes para cerrar: la lista ya cambió." };
  if (fallidos === 0) return { tono: "ok", texto: cerrados === 1 ? "Se cerró 1 como perdido." : `Se cerraron ${cerrados} como perdidos.` };
  const noSe = fallidos === 1 ? "1 no se pudo cerrar" : `${fallidos} no se pudieron cerrar`;
  if (cerrados === 0) return { tono: "error", texto: `${fallidos === 1 ? "No se pudo cerrar" : `No se pudo cerrar ninguno de los ${fallidos}`}. No se cambió nada: probá de nuevo.` };
  const hechos = cerrados === 1 ? "Se cerró 1 como perdido" : `Se cerraron ${cerrados} como perdidos`;
  return { tono: "parcial", texto: `${hechos}; ${noSe}. Probá de nuevo con los que quedan.` };
}
