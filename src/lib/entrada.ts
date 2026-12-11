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

/** Placas de la escena: formas abstractas del panel, sin logos ni nombres de marcas (el ingreso es público). */
export const PLACAS_ENTRADA = 4;

/**
 * Todo lo que se mueve al entrar, también adentro de la tarjeta del PIN (motion.css y vivo.css):
 * con la entrada vista o saltada, retoque.css corta estas animaciones de una vez. Quedan fuera a
 * propósito las respuestas a lo que hace la persona (error, sacudida, salida, rueda de carga).
 */
export const PIEZAS_ENTRADA = [
  ".entrada-placa",
  ".entrada-placas",
  ".entrada-tarjeta",
  ".lampara-tarjeta",
  ".pin-tarjeta > :not(.pin-error):not([role=\"alert\"])",
  ".pin-tarjeta > div > *",
  ".vv-paralaje",
  ".vv-paralaje__sol",
  ".vv-trazo rect",
  ".vv-p",
  ".marca-maestra--anima svg",
] as const;

/** Cuánto dura la entrada completa con `placas` placas (la última en terminar marca el final). */
export function duracionEntrada(placas: number = PLACAS_ENTRADA): number {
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
 * Script que se corre antes de pintar: si la entrada ya se vio en esta sesión, marca <html> para que
 * el CSS no la anime (sin parpadeo). Si sessionStorage no existe, también la marca: no se anima.
 */
export function scriptEntrada(clave: string, atributo: string): string {
  return `(function(){try{if(sessionStorage.getItem("${clave}")==="1")document.documentElement.setAttribute("${atributo}","");}catch(e){document.documentElement.setAttribute("${atributo}","");}})();`;
}

export const SCRIPT_ENTRADA = scriptEntrada(CLAVE_ENTRADA, ATRIBUTO_ENTRADA);

/**
 * Perfiles (11/12, orden del 27/11 «lo mismo en Perfiles»): las tarjetas entran con el mismo giro 3D
 * liviano, una vez por sesión, se salta con clic o tecla y con «reducir movimiento» es un fundido.
 * Tiene su propia marca para que ver el ingreso no apague la de Perfiles.
 */
export const CLAVE_ENTRADA_PERFILES = "panel-entrada-perfiles-vista";
export const ATRIBUTO_ENTRADA_PERFILES = "data-entrada-perfiles-vista";
export const SCRIPT_ENTRADA_PERFILES = scriptEntrada(CLAVE_ENTRADA_PERFILES, ATRIBUTO_ENTRADA_PERFILES);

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
