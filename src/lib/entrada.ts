/* ───────────── Entrada 3D del ingreso (10/12, retoque visual plan C) ─────────────
 * Reemplaza la escena de la lámpara (archivada). Las cuatro placas de los perfiles giran en 3D
 * (CSS, sin librerías) y se acomodan en fila; la tarjeta del PIN sube detrás. Reglas:
 * - dura como máximo 2 s y el PIN se puede escribir desde el primer momento;
 * - se muestra una vez por sesión (sessionStorage);
 * - se salta con un clic o una tecla;
 * - con «reducir movimiento» queda solo un fundido corto.
 * Puro y con pruebas; el componente y el CSS leen estos números.
 */

/** Clave de sessionStorage y atributo de <html> que marcan que la entrada ya se vio. */
export const CLAVE_ENTRADA = "panel-entrada-vista";
export const ATRIBUTO_ENTRADA = "data-entrada-vista";

/** Tiempos de la entrada, en milisegundos. */
export const TIEMPOS_ENTRADA = {
  /** Giro de cada placa. */
  placaMs: 780,
  /** Separación entre placas. */
  escalonMs: 110,
  /** Cuándo empieza a subir la tarjeta del PIN. */
  tarjetaDesdeMs: 320,
  tarjetaMs: 720,
  /** Fundido con «reducir movimiento». */
  fundidoMs: 280,
} as const;

export const MAXIMO_ENTRADA_MS = 2000;

/** Cuánto dura la entrada completa con `placas` placas (la última en terminar marca el final). */
export function duracionEntrada(placas = 4): number {
  const t = TIEMPOS_ENTRADA;
  const ultimaPlaca = Math.max(0, placas - 1) * t.escalonMs + t.placaMs;
  return Math.max(ultimaPlaca, t.tarjetaDesdeMs + t.tarjetaMs);
}

export type ModoEntrada = "completa" | "fundido" | "nada";

/** Qué entrada corresponde: nada si ya se vio en la sesión; fundido si se pidió menos movimiento. */
export function modoEntrada(opciones: { yaVista: boolean; reducido: boolean }): ModoEntrada {
  if (opciones.yaVista) return "nada";
  return opciones.reducido ? "fundido" : "completa";
}

/** Toda tecla salta la entrada, menos las modificadoras solas (Mayús, Ctrl, Alt, Cmd). */
export function esTeclaSaltar(tecla: string): boolean {
  return !["Shift", "Control", "Alt", "Meta", "CapsLock"].includes(tecla);
}

/**
 * Se corre antes de pintar la pantalla: si la entrada ya se vio en esta sesión, marca <html> para
 * que el CSS no la anime (sin parpadeo). Si sessionStorage no existe, no se anima.
 */
export const SCRIPT_ENTRADA = `(function(){try{if(sessionStorage.getItem("${CLAVE_ENTRADA}")==="1")document.documentElement.setAttribute("${ATRIBUTO_ENTRADA}","");}catch(e){document.documentElement.setAttribute("${ATRIBUTO_ENTRADA}","");}})();`;

/** Variables CSS de la escena, para que el CSS use los mismos números que las pruebas. */
export function variablesEntrada(): Record<string, string> {
  const t = TIEMPOS_ENTRADA;
  return {
    "--ent-placa": `${t.placaMs}ms`,
    "--ent-escalon": `${t.escalonMs}ms`,
    "--ent-tarjeta-desde": `${t.tarjetaDesdeMs}ms`,
    "--ent-tarjeta": `${t.tarjetaMs}ms`,
    "--ent-fundido": `${t.fundidoMs}ms`,
  };
}
