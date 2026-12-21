import Link from "next/link";

/**
 * Tarjeta de cifra. Con `href`, toda la tarjeta abre la lista exacta que
 * cuenta (misma consulta: `src/lib/indicadores.ts`). Sin `href` no se
 * presenta como clickeable: no se eleva, no cambia el cursor y no lleva «Ver lista».
 */
export function StatCard({
  label,
  value,
  hint,
  href,
}: {
  label: string;
  value: string | number;
  hint?: string;
  href?: string;
}) {
  const body = (
    <>
      <span aria-hidden="true" className="tarjeta-cifra-regla" />
      <p className="tarjeta-cifra-etiqueta">{label}</p>
      <p className="cifra tarjeta-cifra-valor">{value}</p>
      <div className="mt-auto flex items-end justify-between gap-3 pt-2">
        {hint ? <p className="text-xs leading-4 text-[var(--e-texto-3,rgb(100_116_139))]">{hint}</p> : <span />}
        {href && (
          <p className="tarjeta-cifra-ir" aria-hidden="true">
            Ver lista <span className="flecha-desliza">→</span>
          </p>
        )}
      </div>
    </>
  );
  // Ola 3 (21/12): superficie, borde fino y sombra con relieve de la familia de tarjetas (sección 12 de panel-base.css).
  const cls = "tarjeta-cifra group relative flex flex-col overflow-hidden rounded-xl border border-[var(--e-borde,rgb(226_232_240))] bg-[var(--e-superficie,white)]";
  if (href) {
    return (
      <Link prefetch={false} href={href} className={cls} aria-label={`${label}: ${value}. Ver la lista`}>
        {body}
      </Link>
    );
  }
  return <div className={cls}>{body}</div>;
}
