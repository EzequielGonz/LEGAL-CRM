/**
 * Reintento automático de los limitados por Meta (131049) a los 4 días (19/12, dueño: «ese freno sacalo. que
 * automaticamente se vuelva a intentar en 4 dias»). Puro: sin base ni red, se prueba solo.
 *
 * Qué hace: a quien Meta le rechazó un mensaje con 131049 (límite de mensajes de marketing por persona) se le
 * vuelve a intentar solo cuando pasaron 4 días (96 h) desde ese rechazo. La fila vuelve a «pendiente» EN SU
 * MISMA CAMPAÑA, así que sale por la misma línea y el mismo rubro que la original; nunca se mueve a otra.
 *
 * Reglas:
 *  - Solo filas en «fallo» con 131049, rechazadas hace 4 días o más y como mucho 14 días (las más viejas
 *    quedan para el botón de la campaña: no se reactivan solas campañas de hace meses).
 *  - Como mucho 2 reintentos por persona en cada campaña. Se cuenta sin migración con `attempts` (las llamadas
 *    reales a Meta: cada envío la sube en 1 y volver a la cola sin enviar no la sube): con 3 llamadas o más ya
 *    no se reintenta. También cuentan los reintentos de antes (transitorios o a mano): es lo más prudente.
 *  - Encima sigue el tope de 3 mensajes automáticos sin respuesta por persona en todas sus campañas, que el
 *    motor comprueba en el momento de enviar.
 *  - Campañas archivadas: nunca. Campañas de Wasender: no (el 131049 es de Meta).
 *  - Campañas pausadas (por los dueños o por calidad roja): las filas vuelven a la cola pero la campaña NO se
 *    reanuda; salen cuando los dueños la reanuden.
 *  - Campañas finalizadas: se reabren solo para esas filas (vuelven a «en curso»; el resto ya no está
 *    pendiente, así que solo salen los reintentos) y el motor las vuelve a finalizar solo al terminar.
 *  - La ventana de envío, el calendario, los topes diarios de la campaña y de la línea, la calidad roja y la
 *    pausa general los sigue aplicando el motor de campañas al enviar: acá solo se vuelve a la cola.
 *  - Campañas de la empresa (prefijo «Cerebro · »): lo que vuelve a la cola sale del mismo cupo de 100
 *    mensajes por día del perfil; si el perfil no tiene cupo hoy, esperan a otro día.
 *  - 26/12: vuelve DETRÁS de quien nunca recibió nada (antes volvía con su lugar viejo y pasaba delante). No cambia
 *    la prioridad por gravedad ni cuándo o cuántas veces se reintenta: solo su turno en la cola (`queued_at`).
 *  - Antibucle: es una vuelta a la cola por fila y por tanda, con el límite de arriba; no toca el reintento
 *    único del segundo intento por Wasender (segundo-intento.ts) ni las fallas transitorias de errores.ts.
 */
import type { Slug } from "@/lib/alcance";
import { AREAS_DE_PERFIL_CAMPANA } from "@/lib/campanas/areas-perfil";
import { es131049 } from "@/lib/envios/freno-131049";

export const REINTENTO_131049 = {
  /** Horas desde el rechazo para volver a intentar (4 días). */
  horas: 96,
  /** Reintentos como mucho por persona en cada campaña. */
  maxReintentos: 2,
  /** Días hacia atrás que se miran: los rechazos más viejos quedan para el botón de la campaña. */
  ventanaDias: 14,
  /** Filas como mucho por tanda (cada 10 minutos). */
  tanda: 60,
} as const;

/** Así empieza la nota del destinatario que volvió solo a la cola. */
export const PREFIJO_REINTENTO_AUTOMATICO = "Vuelto a la cola solo a los 4 días: Meta lo había limitado (131049).";

/** Acción con la que se anota cada tanda en ops_change_log. */
export const ACCION_REINTENTO_AUTOMATICO = "campana_reintento_131049_auto";

/**
 * La cola ordena por prioridad y después por `queued_at`. Para quedar también detrás de quien se sume después, el
 * turno de un reintento se anota un año adelante (entre reintentos se respeta el orden en que vuelven).
 */
const ATRASO_DE_TURNO_MS = 365 * 86_400_000;

export function turnoDeReintento(ahora: Date): string {
  return new Date(ahora.getTime() + ATRASO_DE_TURNO_MS).toISOString();
}

/** ¿Está en la cola por un reintento? (para quien elige por otra cosa que el orden de la cola: Marketing). */
export function esTurnoDeReintento(queuedAt: string | null | undefined, ahora = new Date()): boolean {
  return Date.parse(queuedAt ?? "") > ahora.getTime();
}

export interface FilaLimitada {
  status: string | null;
  error: unknown;
  sent_at: string | null;
  send_started_at: string | null;
  /** Llamadas reales a Meta para esta fila. */
  attempts: number | null;
}

/** Cuándo rechazó Meta: lo más nuevo entre el envío y el arranque del envío. Null si no hay fecha válida. */
export function momentoDelRechazo(f: Pick<FilaLimitada, "sent_at" | "send_started_at">): Date | null {
  const ts = [f.sent_at, f.send_started_at].map((x) => (x ? Date.parse(x) : NaN)).filter((n) => Number.isFinite(n));
  return ts.length ? new Date(Math.max(...ts)) : null;
}

/** Reintentos que ya tuvo la fila: las llamadas a Meta después de la primera. */
export function reintentosHechos(attempts: number | null | undefined): number {
  const n = Number(attempts);
  return Number.isFinite(n) && n > 1 ? Math.floor(n) - 1 : 0;
}

export type MotivoSinReintento = "no_es_131049" | "sin_fecha" | "muy_pronto" | "muy_viejo" | "sin_reintentos";

/** ¿Por qué esta fila NO vuelve sola a la cola ahora? null = vuelve. */
export function motivoParaNoReintentar(f: FilaLimitada, ahora: Date): MotivoSinReintento | null {
  if (f.status !== "fallo" || !es131049(f.error)) return "no_es_131049";
  const cuando = momentoDelRechazo(f);
  if (!cuando) return "sin_fecha";
  const horas = (ahora.getTime() - cuando.getTime()) / 3_600_000;
  if (horas < REINTENTO_131049.horas) return "muy_pronto";
  if (horas > REINTENTO_131049.ventanaDias * 24) return "muy_viejo";
  if (reintentosHechos(f.attempts) >= REINTENTO_131049.maxReintentos) return "sin_reintentos";
  return null;
}

export function esElegibleReintento131049(f: FilaLimitada, ahora: Date): boolean {
  return motivoParaNoReintentar(f, ahora) === null;
}

/** Nota que queda en la fila al volver a la cola (con el error anterior, que sigue en el historial). */
export function notaReintentoAutomatico(anterior: unknown, attempts: number | null | undefined): string {
  const numero = Math.min(reintentosHechos(attempts) + 1, REINTENTO_131049.maxReintentos);
  const antes = typeof anterior === "string" ? anterior : anterior == null ? "" : JSON.stringify(anterior);
  return `${PREFIJO_REINTENTO_AUTOMATICO} Reintento automático ${numero} de ${REINTENTO_131049.maxReintentos}. Antes: ${antes}`.slice(0, 1000);
}

export interface CampanaParaReintento {
  status: string | null;
  archived_at: string | null;
  /** «meta» o «wasender» (null = Meta). */
  proveedor: string | null;
}

export type DecisionCampana = { reintenta: false; motivo: string } | { reintenta: true; reabrir: boolean };

/**
 * Qué hace el reintento con la campaña de la fila. Nunca la reanuda si está pausada (la pausa es de los dueños
 * o por calidad roja); la reabre solo si terminó.
 */
export function decisionDeCampana(c: CampanaParaReintento): DecisionCampana {
  if (c.archived_at) return { reintenta: false, motivo: "La campaña está archivada." };
  if (c.proveedor === "wasender") return { reintenta: false, motivo: "La campaña es de Wasender: el 131049 es de Meta." };
  if (c.status === "en_curso" || c.status === "pausada") return { reintenta: true, reabrir: false };
  if (c.status === "finalizada") return { reintenta: true, reabrir: true };
  return { reintenta: false, motivo: `La campaña está en «${c.status ?? "sin estado"}».` };
}

/** Rubro de una campaña por su área (civil y penal son Jurídico). Null si el área no es de ningún perfil. */
export function rubroDeAreaCampana(area: string | null | undefined): Slug | null {
  if (!area) return null;
  for (const [rubro, areas] of Object.entries(AREAS_DE_PERFIL_CAMPANA)) if (areas.includes(area)) return rubro as Slug;
  return null;
}

export interface CandidataReintento {
  campanaId: string;
  /** Rubro de la campaña (por su área). */
  rubro: Slug | null;
  /** Campaña de la empresa autónoma (prefijo «Cerebro · »): gasta el cupo de 100 del perfil. */
  deLaEmpresa: boolean;
  /** Filas elegibles de esa campaña. */
  elegibles: number;
}

/**
 * Cuántas filas vuelven a la cola en cada campaña, en el orden dado (las más viejas primero), con el tope de
 * la tanda. Las campañas de la empresa además gastan el cupo que le queda hoy a SU perfil (cada rubro por su
 * lado: el cupo de un perfil nunca lo usa otro). Una campaña de la empresa sin rubro conocido no se reintenta.
 */
export function planDeReintento(
  candidatas: readonly CandidataReintento[],
  cupoPorPerfil: Partial<Record<Slug, number>>,
  tanda: number = REINTENTO_131049.tanda
): { campanaId: string; cantidad: number }[] {
  const quedaPerfil = new Map<Slug, number>();
  for (const [r, n] of Object.entries(cupoPorPerfil)) quedaPerfil.set(r as Slug, Math.max(0, Math.floor(Number(n) || 0)));
  let quedaTanda = Math.max(0, Math.floor(tanda));
  const plan: { campanaId: string; cantidad: number }[] = [];
  for (const c of candidatas) {
    if (quedaTanda <= 0) break;
    let cantidad = Math.min(Math.max(0, Math.floor(c.elegibles)), quedaTanda);
    if (c.deLaEmpresa) {
      if (!c.rubro) continue;
      cantidad = Math.min(cantidad, quedaPerfil.get(c.rubro) ?? 0);
      quedaPerfil.set(c.rubro, (quedaPerfil.get(c.rubro) ?? 0) - cantidad);
    }
    if (cantidad <= 0) continue;
    quedaTanda -= cantidad;
    plan.push({ campanaId: c.campanaId, cantidad });
  }
  return plan;
}
