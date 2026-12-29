/**
 * El 131048 de Meta: freno por spam de LA LÍNEA (26/12; una línea siguió intentando casi ocho horas). Puro.
 * Se pausan las campañas en curso de esa línea y las reanuda el dueño. No confundir con el 131049, que es de una
 * persona y no frena nada (19/12).
 */
export const CODIGO_FRENO_SPAM = 131048;
/** Durante estas horas, al lanzar o reanudar por esa línea la pantalla avisa (sin impedirlo). */
export const HORAS_AVISO_SPAM = 24;

/** Nota de quien chocó: vuelve a la cola (Meta contestó con un error, así que seguro no le llegó). */
export const NOTA_PENDIENTE_SPAM = `Pendiente: no salió porque Meta limitó la línea por spam (${CODIGO_FRENO_SPAM}). Sale cuando reanudes la campaña.`;

export interface FrenoSpam {
  /** Último rechazo (ISO). */
  at: string;
  label: string;
  rubroId: string;
  /** Campañas que pausó. */
  pausadas: string[];
}

/** ¿Los errores de un aviso de estado de Meta traen el freno por spam? */
export function traeFrenoSpam(errores: unknown): boolean {
  return Array.isArray(errores) && errores.some((e) => Number((e as { code?: unknown } | null)?.code) === CODIGO_FRENO_SPAM);
}

/** «26/12 a las 12:03», hora de Argentina. */
export function cuandoFue(at: Date): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(at)
      .map((x) => [x.type, x.value])
  );
  return `${p.day}/${p.month} a las ${p.hour}:${p.minute}`;
}

/** Motivo que se ve en Campañas. Sin «Meta frenó»: el Cerebro lee eso como el freno viejo del 131049. */
export function motivoPausaSpam(label: string, at: Date): string {
  return `Pausada automáticamente: Meta limitó por spam (${CODIGO_FRENO_SPAM}) la línea ${label} el ${cuandoFue(at)}. No se reanuda sola: la reanudás vos, mejor pasadas ${HORAS_AVISO_SPAM} horas.`;
}

export function frenoVigente(f: FrenoSpam | null | undefined, ahora: Date): f is FrenoSpam {
  return !!f && ahora.getTime() - Date.parse(f.at) < HORAS_AVISO_SPAM * 3_600_000;
}

/**
 * 26/12: por qué nada automático sale por una línea que Meta frenó; null = puede. `sinReanudar`: quedan campañas pausadas
 * por ese freno y el dueño no reanudó ninguna. Pasadas las 24 horas eso sigue frenando: el freno fue 08:07 y el Cerebro
 * lanza a las 09:00. Lo que lanza o reanuda una persona no pasa por acá.
 */
export function motivoLineaFrenada(f: FrenoSpam | null | undefined, ahora: Date, sinReanudar: boolean): string | null {
  if (!f || (!frenoVigente(f, ahora) && !sinReanudar)) return null;
  const hasta = sinReanudar ? "hasta que reanudes alguna de las campañas que quedaron pausadas" : `hasta pasadas ${HORAS_AVISO_SPAM} horas`;
  return `Meta limitó por spam (${CODIGO_FRENO_SPAM}) la línea ${f.label} el ${cuandoFue(new Date(f.at))}: nada automático sale por ella ${hasta}.`;
}

/** Aviso de la pantalla al lanzar o reanudar. null si no hubo freno en las últimas 24 horas. */
export function avisoAlReanudarPorSpam(f: FrenoSpam | null | undefined, ahora: Date): string | null {
  if (!frenoVigente(f, ahora)) return null;
  return `Ojo: Meta limitó por spam (${CODIGO_FRENO_SPAM}) la línea ${f.label} el ${cuandoFue(new Date(f.at))}, hace menos de ${HORAS_AVISO_SPAM} horas. Si enviás ahora, lo más probable es que vuelva a rechazar y la línea empeore. Podés seguir igual.`;
}
