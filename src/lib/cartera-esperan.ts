/**
 * Qué dice el anillo «Esperando respuesta» de Activos (4/12 · auditoría, W106 y W175).
 *
 * El anillo contaba solo la cola «responder» de Hoy. Con esa cola en cero decía «Nadie te está esperando.
 * Todo contestado» aunque en la misma pantalla hubiera gente en «Te escribieron» u «Oportunidades reales»
 * (en Marketing, personas esperando hacía 21 a 31 días). Y si la lectura fallaba, mostraba 0. Pura.
 */
export interface LecturaEsperan {
  valor: number;
  titulo: string;
  /** null = la pantalla arma el detalle de siempre (cuánto lleva la que más espera). */
  detalle: string | null;
  /** Mostrar el botón «Responder ahora» (lleva a la cola de Hoy). */
  responder: boolean;
}

export function lecturaEsperan(e: { esperan: number | null; escribieron: number | null | undefined; piden: number | null | undefined }): LecturaEsperan {
  const enListas = Math.max(e.escribieron ?? 0, e.piden ?? 0);
  if (e.esperan === null) {
    return { valor: enListas, titulo: "No se pudo contar quién espera", detalle: "Recargá la página. Mientras tanto, mirá las listas de abajo.", responder: false };
  }
  if (e.esperan > 0) {
    return { valor: e.esperan, titulo: e.esperan === 1 ? "Persona esperando respuesta" : "Personas esperando respuesta", detalle: null, responder: true };
  }
  if (enListas > 0) {
    return {
      valor: enListas,
      titulo: enListas === 1 ? "Al menos una persona espera" : `Al menos ${enListas} personas esperan`,
      detalle: "Están en las listas de abajo: «Te escribieron» y «Oportunidades reales».",
      responder: false,
    };
  }
  return { valor: 0, titulo: "Nadie te está esperando", detalle: "Todo contestado. Cuando alguien escriba y el bot no le conteste, aparece acá.", responder: false };
}
