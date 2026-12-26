/**
 * Esqueleto de carga común (16/10). Lo muestran los `loading.tsx` de cada
 * panel mientras el servidor arma la página: el menú queda fijo y el
 * contenido aparece al instante con la forma de lo que viene, en vez de
 * dejar la pantalla anterior congelada.
 */
export function EsqueletoPagina({ tarjetas = 4, filas = 6, forma = "tabla" }: { tarjetas?: number; filas?: number; forma?: "tabla" | "fichas" }) {
  // 11/12 (revisión Emil #5): Chats tiene su propio esqueleto con las mismas cajas que la pantalla
  // (título, resumen, filtros y fichas), en la misma columna. Antes, un bloque genérico que al llegar
  // la pantalla se corría y desaparecía.
  if (forma === "fichas") return <EsqueletoFichas fichas={filas} />;
  return (
    <div role="status" aria-live="polite" className="esqueleto-pagina">
      <span className="sr-only">Cargando…</span>
      <div aria-hidden="true">
        <div className="mb-2 h-7 w-56 rounded-lg skeleton-shimmer" />
        <div className="mb-7 h-4 w-80 max-w-full rounded skeleton-shimmer" />
        {tarjetas > 0 && (
          <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: tarjetas }, (_, i) => (
              <div key={i} className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="mb-3 h-3.5 w-24 rounded skeleton-shimmer" />
                <div className="h-8 w-16 rounded-md skeleton-shimmer" />
              </div>
            ))}
          </div>
        )}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="h-11 border-b border-slate-100 bg-slate-50" />
          {Array.from({ length: filas }, (_, i) => (
            <div key={i} className="flex items-center gap-4 border-b border-slate-100 px-4 py-3.5 last:border-0">
              <div className="h-4 w-40 rounded skeleton-shimmer" />
              <div className="h-5 w-20 rounded-full skeleton-shimmer" />
              <div className="ml-auto h-4 w-16 rounded skeleton-shimmer" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Esqueleto con la forma de Chats (`vista-cartera`): misma columna, mismas alturas aproximadas. */
function EsqueletoFichas({ fichas }: { fichas: number }) {
  return (
    <div role="status" aria-live="polite" className="esqueleto-pagina esqueleto-fichas mx-auto max-w-6xl">
      <span className="sr-only">Cargando…</span>
      <div aria-hidden="true" className="space-y-6">
        <div>
          <div className="h-9 w-56 max-w-full rounded-lg skeleton-shimmer" />
          <div className="mt-2 h-4 w-96 max-w-full rounded skeleton-shimmer" />
        </div>
        <div className="esqueleto-caja h-40 rounded-2xl border border-slate-200 bg-white" />
        <div className="cc-filtros">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="esqueleto-caja h-[52px] min-w-[150px] rounded-[14px] border border-slate-200 bg-white" />
          ))}
        </div>
        <div className="cc-fichas">
          {Array.from({ length: fichas }, (_, i) => (
            <div key={i} className="esqueleto-caja flex h-44 flex-col gap-3 rounded-[18px] border border-slate-200 bg-white p-4">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-full skeleton-shimmer" />
                <div className="h-4 w-36 rounded skeleton-shimmer" />
              </div>
              <div className="h-3.5 w-full rounded skeleton-shimmer" />
              <div className="mt-auto h-11 w-full rounded-xl skeleton-shimmer" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
