/**
 * Íconos de la pantalla Claude (12/12): trazo de 1,75 px, color del texto, siempre decorativos
 * (`aria-hidden`); el nombre accesible lo lleva el botón. Un solo estilo para toda la pantalla.
 */
import type { ReactNode } from "react";

export type NombreIcono =
  | "inicio"
  | "chats"
  | "agente"
  | "cerebro"
  | "conexiones"
  | "nuevo"
  | "buscar"
  | "lateral"
  | "menu"
  | "cerrar"
  | "copiar"
  | "listo"
  | "editar"
  | "otra-vez"
  | "voz"
  | "microfono"
  | "enviar"
  | "parar"
  | "adjuntar"
  | "flecha-abajo"
  | "volver"
  | "externo"
  | "mas";

const TRAZOS: Record<NombreIcono, ReactNode> = {
  inicio: <path d="M4 11.5 12 5l8 6.5M6.5 10v9h11v-9" />,
  chats: <path d="M5 6h14v9H10l-4 3v-3H5z" />,
  agente: <path d="M5 7.5h14v10H5zM9 12h.01M15 12h.01M12 4v3.5M9.5 15h5" />,
  cerebro: <path d="M9 5a3 3 0 0 0-3 3 3 3 0 0 0-1 5.5A3 3 0 0 0 9 19h1V5zM15 5a3 3 0 0 1 3 3 3 3 0 0 1 1 5.5A3 3 0 0 1 15 19h-1V5z" />,
  conexiones: <path d="M9 7H7a5 5 0 0 0 0 10h2M15 7h2a5 5 0 0 1 0 10h-2M8 12h8" />,
  nuevo: <path d="M12 5v14M5 12h14" />,
  buscar: <path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4" />,
  lateral: <path d="M4 5h16v14H4zM9.5 5v14" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  cerrar: <path d="M6 6l12 12M18 6 6 18" />,
  copiar: <path d="M9 9h10v10H9zM5 15V5h10" />,
  listo: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  editar: <path d="M5 19h4L19 9l-4-4L5 15zM13.5 6.5l4 4" />,
  "otra-vez": <path d="M19 12a7 7 0 1 1-2.05-4.95M19 5v4h-4" />,
  voz: <path d="M5 10v4h3l4 3.5v-11L8 10zM16 9.5a3.5 3.5 0 0 1 0 5M18.5 7a7 7 0 0 1 0 10" />,
  microfono: <path d="M12 4a2.5 2.5 0 0 0-2.5 2.5v5a2.5 2.5 0 0 0 5 0v-5A2.5 2.5 0 0 0 12 4zM6.5 11a5.5 5.5 0 0 0 11 0M12 16.5V20" />,
  enviar: <path d="M12 19V5M6 11l6-6 6 6" />,
  parar: <path d="M8 8h8v8H8z" />,
  adjuntar: <path d="M17.5 11.5 11 18a4 4 0 0 1-5.7-5.7l7.1-7a2.7 2.7 0 0 1 3.8 3.8l-7 7a1.3 1.3 0 0 1-1.9-1.9l6.4-6.3" />,
  "flecha-abajo": <path d="M12 5v14M6 13l6 6 6-6" />,
  volver: <path d="M19 12H5M11 6l-6 6 6 6" />,
  externo: <path d="M14 5h5v5M19 5l-8 8M17 14v5H5V7h5" />,
  mas: <path d="M6 12h.01M12 12h.01M18 12h.01" />,
};

export function Icono({ nombre, tamano = 20 }: { nombre: NombreIcono; tamano?: number }) {
  return (
    <svg
      className="cl-ico"
      width={tamano}
      height={tamano}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={nombre === "mas" ? 2.6 : 1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {TRAZOS[nombre]}
    </svg>
  );
}
