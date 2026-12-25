/** Los límites que puso el dueño en la charla (25/12): todos a la vista, con teclado y con el dedo. */
export function LimitesVigentes({ limites, className }: { limites: readonly string[]; className?: string }) {
  if (limites.length === 0) return null;
  const como = "Para levantar uno, escribí «ahora sí» con la orden completa. Por ejemplo: «ahora sí, lanzá la campaña».";
  if (limites.length === 1 && limites[0].length <= 200) {
    return (
      <p className={className} style={{ whiteSpace: "pre-line" }}>
        Respeto lo que pediste: «{limites[0]}». {como}
      </p>
    );
  }
  return (
    <details className={className}>
      <summary className="inline-flex min-h-[44px] cursor-pointer items-center">{limites.length === 1 ? "Respeto un límite que pusiste. Verlo entero" : `Respeto ${limites.length} límites que pusiste. Ver cuáles`}</summary>
      <ul className="max-h-40 list-disc overflow-y-auto pl-5" tabIndex={0} aria-label="Límites que respeto">
        {limites.map((l) => (
          <li key={l} style={{ whiteSpace: "pre-line" }}>
            «{l}»
          </li>
        ))}
      </ul>
      <p>{como}</p>
    </details>
  );
}
