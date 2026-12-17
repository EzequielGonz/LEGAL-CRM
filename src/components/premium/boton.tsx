import Link from "next/link";
import type { ComponentPropsWithoutRef, ReactNode } from "react";

type Variante = "primario" | "secundario" | "fantasma" | "peligro" | "icono";
type Tamano = "sm" | "md" | "lg";

/** Las acciones que necesitan conservar su elemento nativo (pestañas, refs,
 * descargas y envíos de formulario) usan las mismas variantes que Boton. */
export function clasesBoton(variante: Variante = "secundario", tamano: Tamano = "md") {
  return `pm-boton pm-boton--${variante} pm-boton--${tamano}`;
}

type Contenido =
  | { variante: "icono"; icono: ReactNode; etiqueta: string; soloIcono?: true }
  | { variante?: Exclude<Variante, "icono">; soloIcono: true; icono: ReactNode; etiqueta: string }
  | { variante?: Exclude<Variante, "icono">; soloIcono?: false; icono?: ReactNode; etiqueta?: string };

export type BotonProps = Contenido & {
  children?: ReactNode;
  tamano?: Tamano;
  presionado?: boolean;
  deshabilitado?: boolean;
  cargando?: boolean;
  className?: string;
  title?: string;
} & (
  | { href: string; prefetch?: boolean; tipo?: never }
  | ({ href?: never; prefetch?: never; tipo?: "button" | "submit" } & Omit<ComponentPropsWithoutRef<"button">, "type" | "children" | "className" | "title" | "disabled">)
);

export function Boton({
  children, href, prefetch, variante = "secundario", tamano, icono, soloIcono, etiqueta,
  presionado, deshabilitado, cargando, tipo = "button", className, title, ...atributos
}: BotonProps) {
  const cuadrado = soloIcono || variante === "icono";
  const clases = [clasesBoton(cuadrado ? "icono" : variante, tamano), className].filter(Boolean).join(" ");
  const contenido = (
    <>
      {icono && <span className="pm-boton__icono" aria-hidden="true">{icono}</span>}
      {!cuadrado && children}
    </>
  );
  const comun = { className: clases, title, "aria-label": etiqueta, "aria-busy": cargando || undefined };
  if (href !== undefined) {
    if (deshabilitado || cargando) return <span {...comun} role="link" aria-disabled="true">{contenido}</span>;
    return <Link {...comun} href={href} prefetch={prefetch} aria-current={presionado ? "page" : undefined}>{contenido}</Link>;
  }
  return (
    <button {...atributos} {...comun} type={tipo} aria-pressed={presionado} disabled={deshabilitado || cargando}>
      {contenido}
    </button>
  );
}
