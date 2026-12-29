import { Icono } from "@/components/ui/icono-seccion";

const ICONO: Record<string, string> = {
  marca: "contenido",
  canales: "inbox",
  agenda: "agenda",
  automatizaciones: "seguimiento",
  agentes: "agentes",
  notificaciones: "alerta",
  acceso: "revision",
  sistema: "configuracion",
  generales: "configuracion",
};

/**
 * Grupo de Configuración (reorganización 2, 18/10): una tarjeta plegada con
 * el título y el estado del grupo; al tocarla se despliegan sus secciones.
 * Los enlaces con ancla (#seccion o #grupo-…) la abren solos.
 */
export function GrupoAjustes({
  id,
  titulo,
  resumen,
  abierto = false,
  children,
}: {
  id: string;
  titulo: string;
  resumen?: React.ReactNode;
  /** Compatibilidad: ya no se ocultan grupos; todos son tarjetas plegadas. */
  soloAvanzado?: boolean;
  abierto?: boolean;
  children: React.ReactNode;
}) {
  return (
    <details id={`grupo-${id}`} open={abierto} data-grupo-ajustes className="grupo-ajustes group scroll-mt-24 rounded-xl border border-[var(--e-borde)] bg-[var(--e-superficie)] [box-shadow:var(--e-sombra)] outline-none open:[box-shadow:var(--e-sombra-alta)]">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 rounded-xl px-4 py-3 hover:bg-[var(--e-superficie-2)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[var(--e-superficie-2)] text-[var(--e-oro-texto)]">
          <Icono nombre={ICONO[id] ?? "configuracion"} className="h-[18px] w-[18px]" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-[var(--e-texto)]">{titulo}</span>
          {resumen ? <span title={typeof resumen === "string" ? resumen : undefined} className="block text-xs text-[var(--e-texto-3)] [overflow-wrap:anywhere]">{resumen}</span> : null}
        </span>
        <span aria-hidden="true" className="text-[var(--e-texto-3)] transition-transform duration-200 ease-out group-open:rotate-180 motion-reduce:transition-none motion-reduce:transform-none">
          ▾
        </span>
      </summary>
      <div className="space-y-4 border-t border-[var(--e-borde)] p-4 sm:p-5">{children}</div>
    </details>
  );
}
