/**
 * Sección de Configuración con ancla estable (rediseño 17/10, bloques 1 y 3).
 * Cada sección guarda por su cuenta (su botón dice qué guarda y su
 * confirmación se anuncia); el distintivo indica el alcance.
 * Los enlaces de Salud y de otras pantallas apuntan a `#<id>`; la sección
 * es enfocable para que el lector de pantalla y el teclado lleguen ahí.
 */
export function SeccionAjustes({
  id,
  titulo,
  descripcion,
  alcance,
  nivel = "avanzado",
  palabras = "",
  children,
}: {
  id: string;
  titulo: string;
  descripcion?: React.ReactNode;
  /** «Este perfil» o «Todos los perfiles». */
  alcance?: "perfil" | "general";
  /** Compatibilidad: todas las secciones se ven al abrir su grupo (18/10). */
  nivel?: "simple" | "avanzado";
  /** Palabras extra para el buscador de Configuración. */
  palabras?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-titulo`}
      tabIndex={-1}
      data-buscar={`${titulo} ${palabras}`.toLowerCase()}
      data-nivel-ajuste={nivel}
      className="seccion-ajustes scroll-mt-24 rounded-xl border border-[var(--e-borde)] bg-[var(--e-superficie-2)] p-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)] sm:p-5"
    >
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={`${id}-titulo`} className="text-base font-semibold text-[var(--e-texto)]">
          {titulo}
        </h2>
        {alcance && (
          <span className="rounded-full border border-[var(--e-control)] px-2.5 py-0.5 text-xs font-medium text-[var(--e-texto-2)]">
            {alcance === "perfil" ? "Este perfil" : "Todos los perfiles"}
          </span>
        )}
      </div>
      {descripcion && <p className="mb-3 text-sm text-[var(--e-texto-2)]">{descripcion}</p>}
      {children}
    </section>
  );
}
