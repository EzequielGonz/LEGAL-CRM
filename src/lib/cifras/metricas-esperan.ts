/**
 * «Esperan a una persona» dentro de las cifras del perfil (11/12 noche, auditoría C, crítico 7). Pura.
 *
 * `profile_metrics` (la función de la base) cuenta todo lo que está en `requiere_humano`, incluidos perdidos y
 * detenciones. La definición única del panel (`ESPERAN_A_UNA_PERSONA`, en `definiciones/cifras.ts`) se cuenta
 * aparte y pisa esa cifra. Desde el 11/12 las dos lecturas se piden en paralelo (`src/lib/metrics.ts`) y esta
 * función las junta.
 *
 * Regla: si el conteo no se pudo leer (error o sin número), queda la cifra de la base. No se inventa un cero.
 * No confundir con `cifras/esperan.ts`, que arma la lista única de «Esperan respuesta».
 */
import type { ProfileMetrics } from "@/lib/metrics";

/** Resultado del conteo aparte: `count` en null o `error` con algo quiere decir que no se pudo leer. */
export interface ConteoEsperan {
  count: number | null;
  error: unknown;
}

/** Devuelve las cifras con «esperan a una persona» corregido. No modifica el objeto que recibe. */
export function conEsperan(m: ProfileMetrics, esperan: ConteoEsperan): ProfileMetrics {
  if (esperan.error || esperan.count === null || !m?.atencion) return m;
  return { ...m, atencion: { ...m.atencion, requiere_humano: esperan.count } };
}
