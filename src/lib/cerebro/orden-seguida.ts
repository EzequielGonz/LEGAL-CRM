/**
 * «Ordenale»: la última orden que el Cerebro sigue mostrando con su estado real
 * (revisión de Ingeniería del 06/12). Antes los ids vivían dentro del paso de
 * la barra: al tocar «Arrancar ahora» o «Todavía no» el paso cambiaba, la
 * consulta cada 15 s se cortaba y el bloque «Estado real» desaparecía justo
 * cuando la tarea empezaba a moverse. Ahora la orden seguida es un estado
 * aparte: solo la reemplaza una orden nueva y solo la saca el dueño con
 * «Dejar de seguir». Función pura, con pruebas.
 */

export interface OrdenSeguida {
  titulo: string;
  ids: string[];
  /** Explicación del alcance (un rubro, los 4 juntos o por separado, el panel). */
  alcance: string;
}

export type EventoOrden =
  | { tipo: "ordenada"; orden: OrdenSeguida }
  | { tipo: "pedir-arranque" }
  | { tipo: "todavia-no" }
  | { tipo: "arrancada" }
  | { tipo: "cambiar-modo" }
  | { tipo: "dejar-de-seguir" };

/** Qué orden queda siguiéndose después de cada paso de la barra. */
export function ordenSeguidaTras(actual: OrdenSeguida | null, e: EventoOrden): OrdenSeguida | null {
  if (e.tipo === "ordenada") return e.orden.ids.length > 0 ? { ...e.orden, ids: [...e.orden.ids] } : actual;
  if (e.tipo === "dejar-de-seguir") return null;
  return actual;
}

/** Los ids que consulta el estado real cada 15 s ("" = no consulta nada; la ruta acepta hasta 8). */
export function idsAConsultar(orden: OrdenSeguida | null): string {
  return orden ? orden.ids.filter(Boolean).slice(0, 8).join(",") : "";
}
