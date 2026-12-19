/**
 * 19/12 (revisión): salto a un ancla de la misma página, como lo hace el navegador, para la paleta de
 * búsqueda. router.push no avisa «hashchange» cuando solo cambia el ancla (Next usa history.pushState), y las
 * pantallas que eligen su vista por el ancla (el centro de trabajo de /perfiles, las secciones del Cerebro) no
 * se enteraban: la paleta llevaba a /perfiles#central y la vista seguía en «Mi trabajo».
 *
 * Corre en el navegador; las pruebas le pasan una ventana falsa. Cuándo usarlo lo decide `cambioDeAncla`
 * (src/lib/paleta-busqueda.ts), que es pura.
 */
export type VentanaAncla = Pick<typeof window, "location" | "history" | "document" | "scrollTo" | "dispatchEvent" | "HashChangeEvent">;

export function irAlAncla(direccion: string, w: VentanaAncla = window): void {
  const antes = w.location.href;
  // Estado nulo: es la forma que documenta Next para que adopte la dirección nueva y la mantenga al día.
  w.history.pushState(null, "", direccion);
  let id = w.location.hash.slice(1);
  try {
    id = decodeURIComponent(id);
  } catch {
    /* ancla mal escrita: se busca tal cual */
  }
  // Como el navegador: primero la vista va al ancla (o arriba, si se sacó) y después se avisa el cambio.
  if (!id) w.scrollTo({ top: 0 });
  else w.document.getElementById(id)?.scrollIntoView({ block: "start" });
  w.dispatchEvent(new w.HashChangeEvent("hashchange", { oldURL: antes, newURL: w.location.href }));
}
