import { Tarjeta } from "@/components/ui/diseno";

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
  destacada = false,
}: {
  label: string;
  value: string | number;
  hint?: string;
  href?: string;
  destacada?: boolean;
}) {
  return (
    <Tarjeta
      href={href}
      etiquetaEnlace={href ? `${label}: ${value}. Ver la lista` : undefined}
      className="tarjeta-cifra"
      acento={destacada}
    >
      <p className="tarjeta-cifra-etiqueta">{label}</p>
      <p className="cifra tarjeta-cifra-valor">{value}</p>
      <div className="mt-auto flex flex-wrap items-end justify-between gap-x-3 gap-y-1 pt-2">
        {hint ? <p className="text-xs leading-4 text-[var(--e-texto-3)]">{hint}</p> : <span />}
        {href && (
          <p className="tarjeta-cifra-ir" aria-hidden="true">
            Ver lista <span className="flecha-desliza">→</span>
          </p>
        )}
      </div>
    </Tarjeta>
  );
}
