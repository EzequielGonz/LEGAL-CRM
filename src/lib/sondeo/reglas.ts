/**
 * Reglas puras de los sondeos del panel (11/12 noche, auditoría C8).
 *
 * El chat abierto, la lista de Chats, la Oficina y la barra del Cerebro se ponen al día preguntando
 * cada tantos segundos. Con la base corta de CPU, cada consulta que no trae nada nuevo pesa. Por eso:
 *  - con la pestaña oculta no se consulta;
 *  - al volver, se consulta una vez si ya tocaba;
 *  - si no hubo cambios, el ritmo afloja (base → quieto → dormido) y vuelve a la base con el primer cambio.
 */
export interface RitmoSondeo {
  /** Intervalo mientras hay movimiento (hubo cambios hace menos de 2 minutos). */
  baseMs: number;
  /** Intervalo sin cambios entre 2 y 10 minutos. Por defecto, el doble de la base. */
  quietoMs?: number;
  /** Intervalo sin cambios hace más de 10 minutos. Por defecto, cuatro veces la base. */
  dormidoMs?: number;
}

export const QUIETO_DESDE_MS = 2 * 60_000;
export const DORMIDO_DESDE_MS = 10 * 60_000;

/** Cuánto esperar hasta la próxima consulta, según hace cuánto que no hay cambios. Pura. */
export function intervaloSondeo(ritmo: RitmoSondeo, msSinCambios: number): number {
  if (!(msSinCambios >= QUIETO_DESDE_MS)) return ritmo.baseMs;
  if (msSinCambios < DORMIDO_DESDE_MS) return ritmo.quietoMs ?? ritmo.baseMs * 2;
  return ritmo.dormidoMs ?? ritmo.baseMs * 4;
}

/** Al volver a la pestaña: ¿ya tocaba consultar? (si nunca se consultó, sí). Pura. */
export function tocaAlVolver(ultimaMs: number | null, ahoraMs: number, intervaloMs: number): boolean {
  return ultimaMs === null || ahoraMs - ultimaMs >= intervaloMs;
}

/**
 * Firma corta de un valor (FNV-1a de 32 bits sobre su JSON). Sirve para saber si una respuesta cambió sin
 * redibujar ni mandar todo de nuevo. No es una firma de seguridad. Pura.
 */
export function firmaDe(valor: unknown): string {
  const texto = JSON.stringify(valor) ?? "";
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `${h.toString(36)}-${texto.length.toString(36)}`;
}
