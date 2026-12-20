/**
 * Clases con los tokens de la guía única (cerebro/diseno-panel.md §1) para las piezas que se
 * comparten entre la pantalla de computadora (/perfiles, con los `--e-*` del panel) y la del teléfono
 * (/telefono, que no los define). Cada token lleva su valor de reserva de la paleta slate: en la
 * computadora manda el token; en el teléfono queda lo de siempre. Las cadenas están completas para
 * que Tailwind las encuentre.
 */
export const K = {
  /** Reserva con --superficie: en el teléfono oscuro es grafito (como hacía bg-white); en claro, blanco. */
  superficie: "bg-[var(--e-superficie,rgb(var(--superficie,255_255_255)))]",
  superficie2: "bg-[var(--e-superficie-2,theme(colors.slate.100))]",
  borde: "border-[var(--e-borde,theme(colors.slate.200))]",
  control: "border-[var(--e-control,theme(colors.slate.400))]",
  texto: "text-[var(--e-texto,theme(colors.slate.950))]",
  texto2: "text-[var(--e-texto-2,theme(colors.slate.700))]",
  texto3: "text-[var(--e-texto-3,theme(colors.slate.600))]",
  /** text-red-700 queda para que en el teléfono oscuro tome el rojo claro de tema-premium.css. */
  error: "text-red-700 [color:var(--e-error,theme(colors.red.700))]",
  /** Sombra de nivel 1 (reposo) y de nivel 2 (menús y diálogos). */
  sombra: "[box-shadow:var(--e-sombra,0_1px_2px_rgb(15_23_42/0.08))]",
  sombraAlta: "[box-shadow:var(--e-sombra-alta,0_12px_28px_-8px_rgb(15_23_42/0.3))]",
  /** Foco visible de 2 px con separación de 2 px. */
  foco: "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco,theme(colors.slate.900))]",
  /** Fila o ícono que reacciona al pasar el cursor. */
  alPasar: "hover:bg-[var(--e-superficie-2,theme(colors.slate.100))] hover:text-[var(--e-texto,theme(colors.slate.950))]",
} as const;
