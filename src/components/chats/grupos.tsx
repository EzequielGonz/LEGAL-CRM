import { ORDEN_GRUPOS, type GrupoChats } from "@/lib/chats/tipos";
import { EnlaceDeLista } from "./enlace-de-lista";
import type { Cifras } from "./estado";

export const NOMBRE_GRUPO: Record<GrupoChats, string> = {
  captados: "Captados",
  prioritarios: "Prioritarios",
  seguimiento: "Seguimiento",
  todas: "Todas",
  incidencias: "Incidencias",
};

/** `undefined`: todavía no llegó, y no se muestra un cero. `null`: no se pudo contar. */
export function CifraDeGrupo({ valor }: { valor: number | null | undefined }) {
  if (valor === undefined) return <span aria-hidden="true" className="my-1 block h-2 w-4 rounded-full bg-[var(--e-borde)]" />;
  if (valor !== null) return <span className="text-sm font-semibold leading-4 tabular-nums">{valor.toLocaleString("es-AR")}</span>;
  return (
    <span title="No se pudo contar" className="text-sm font-semibold leading-4">
      <span aria-hidden="true">—</span>
      <span className="sr-only">no se pudo contar</span>
    </span>
  );
}

/**
 * Los cinco grupos, siempre a la vista y sin deslizar: tres arriba y dos abajo, en el orden que fijó el dueño. El
 * mismo dibujo en computadora y en celular.
 */
export function Grupos({ abierto, cifras, enlace, alElegir }: { abierto: GrupoChats | null; cifras: Cifras; enlace: (grupo: GrupoChats) => string; alElegir: (grupo: GrupoChats) => void }) {
  return (
    <nav aria-label="Grupos de chats">
      {/* Una sola superficie: los separadores son el fondo del borde que asoma entre las celdas. */}
      <ul className="grid grid-cols-6 gap-px overflow-hidden rounded-lg border border-[var(--e-borde)] bg-[var(--e-borde)]">
        {ORDEN_GRUPOS.map((grupo, i) => {
          const actual = grupo === abierto;
          return (
            <li key={grupo} className={i < 3 ? "col-span-2" : "col-span-3"}>
              <EnlaceDeLista
                href={enlace(grupo)}
                alTocar={() => alElegir(grupo)}
                aria-current={actual ? "page" : undefined}
                className={`flex min-h-11 flex-col items-center justify-center px-1 text-center text-sm leading-5 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--e-foco)] ${
                  actual
                    ? "bg-[var(--e-oro-suave)] font-semibold text-[var(--e-oro-texto)]"
                    : "bg-[var(--e-superficie-2)] font-medium text-[var(--e-texto-2)] hover:bg-[var(--e-superficie-3)] hover:text-[var(--e-texto)]"
                }`}
              >
                {NOMBRE_GRUPO[grupo]}
                {grupo === "todas" ? null : <CifraDeGrupo valor={cifras[grupo]} />}
              </EnlaceDeLista>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
