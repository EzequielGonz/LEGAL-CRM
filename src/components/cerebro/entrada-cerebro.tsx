import Link from "next/link";

/**
 * Acceso al Cerebro del negocio en Inicio (21/11): una píldora chica que abre el cerebro en una pestaña nueva.
 * Ola 1 visual (20/12): tokens del panel, 44 px, foco visible y sin punto que late (nada se mueve solo).
 */
export function EntradaCerebro() {
  return (
    <div className="mb-6 flex justify-center">
      <Link
        href="/cerebro"
        prefetch={false}
        target="_blank"
        rel="noopener"
        className="group inline-flex min-h-11 items-center gap-2 rounded-full border border-[var(--e-aro)] bg-[var(--e-superficie)] px-4 text-sm font-medium text-[var(--e-texto)] [box-shadow:var(--e-sombra)] transition-transform duration-150 ease-out hover:bg-[var(--e-oro-suave)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)] motion-safe:hover:-translate-y-0.5 motion-reduce:transition-none"
      >
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[var(--e-oro)]" />
        Cerebro del negocio
        <span aria-hidden="true" className="text-[var(--e-texto-2)] transition-transform duration-150 ease-out group-hover:translate-x-0.5 motion-reduce:transition-none">
          ↗
        </span>
        <span className="sr-only">(se abre en una pestaña nueva)</span>
      </Link>
    </div>
  );
}
