/**
 * Bases para campaña manual que salen del seguimiento, a medio armar (25/12). Puro.
 *
 * Nacen archivadas y con la misma marca que una importación incompleta (`import_summary.incompleta`), y se activan
 * recién cuando tienen a todas sus personas. Si el pedido que la arma se corta, la base nunca se ofrece para campañas y
 * sus personas vuelven a contar como «sin base».
 */
export const ORIGEN_REPESCA = "repesca_manual";

/** Un pedido no dura tanto: pasado este tiempo, una base sin terminar es de un pedido que se cortó. */
const ARMADO_MAX_MS = 15 * 60_000;

type Resumen = { origen?: string; incompleta?: boolean; error?: string };

/** Por qué una base quedó sin terminar. Se guarda en `error` y es lo que lee el dueño en el detalle de la base. */
export const MOTIVO_REPESCA = {
  otroPedido: "Otro pedido generó la base al mismo tiempo: esas personas están en la otra.",
  cortado: "El pedido que la armaba se cortó. Para tenerla, generala de nuevo desde Seguimiento.",
  error: "Hubo un error mientras se armaba. Para tenerla, generala de nuevo desde Seguimiento.",
} as const;

/** ¿Es una base de seguimiento sin terminar? No se usa ni se recupera del archivo. */
export function repescaIncompleta(importSummary: unknown): boolean {
  const s = (importSummary ?? {}) as Resumen;
  return s.origen === ORIGEN_REPESCA && s.incompleta === true;
}

/** ¿Y ya no la arma nadie? Falló, o pasó demasiado tiempo. Una reciente la puede estar armando otro pedido. */
export function repescaCortada(base: { created_at: string; import_summary: unknown } | null | undefined, ahora: Date): boolean {
  if (!base || !repescaIncompleta(base.import_summary)) return false;
  return !!(base.import_summary as Resumen).error || ahora.getTime() - Date.parse(base.created_at) > ARMADO_MAX_MS;
}

/** Qué dice el detalle de una base de seguimiento sin terminar. */
export function textoRepescaIncompleta(base: { created_at: string; import_summary: unknown }, ahora: Date): string {
  if (!repescaCortada(base, ahora)) return "Esta base se está armando. Se activa sola cuando termina.";
  return `Esta base no se terminó de armar y no se usa. ${(base.import_summary as Resumen).error ?? MOTIVO_REPESCA.cortado}`;
}
