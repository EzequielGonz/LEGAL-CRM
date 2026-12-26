/**
 * Confirmación en dos pasos de «Publicar» (11/12, ORDENES 20). Pura.
 *
 * Paso 1: la pantalla muestra qué se publica y el commit actual de main.
 * Paso 2: el dueño escribe PUBLICAR y confirma; el servidor exige que main
 * siga en el mismo commit que vio (si alguien lo movió, se vuelve a mirar).
 */

export const PALABRA_PUBLICAR = "PUBLICAR";

export type Confirmacion = { ok: true } | { ok: false; error: string; status: number };

export function validarConfirmacionPublicar(body: unknown, mainShaActual: string): Confirmacion {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  if (b.confirmo !== true) return { ok: false, error: "Falta confirmar la publicación.", status: 400 };
  if (typeof b.texto !== "string" || b.texto.trim().toUpperCase() !== PALABRA_PUBLICAR) return { ok: false, error: `Escribí ${PALABRA_PUBLICAR} para confirmar.`, status: 400 };
  if (typeof b.mainSha !== "string" || !/^[0-9a-f]{40}$/.test(b.mainSha)) return { ok: false, error: "Falta el commit de main que viste. Volvé a abrir «Publicar».", status: 400 };
  if (b.mainSha !== mainShaActual) return { ok: false, error: "main cambió desde que lo miraste. Revisá de nuevo antes de publicar.", status: 409 };
  return { ok: true };
}
