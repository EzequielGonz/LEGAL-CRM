import type { EstadoCanal } from "@/lib/canales-estado";

const TONO: Record<EstadoCanal["tono"], string> = {
  verde: "text-green-700",
  ambar: "text-amber-700",
  rojo: "text-[var(--e-error)]",
  gris: "text-[var(--e-texto-2)]",
};

export const DESCRIPCION_CANALES =
  "«Conectado» quiere decir que el canal tiene una línea activa y Meta la confirma. Con las credenciales cargadas pero sin línea que funcione, lo dice. El formulario de la landing no necesita credenciales.";

/** Estado real de un canal en Configuración (4/12): el texto dice si puede enviar, no si hay credenciales. */
export function EtiquetaEstadoCanal({ estado }: { estado: EstadoCanal }) {
  return <span className={`text-sm font-medium [overflow-wrap:anywhere] ${TONO[estado.tono]}`}>{estado.etiqueta}</span>;
}
