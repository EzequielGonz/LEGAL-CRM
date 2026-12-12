"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, type ComponentProps } from "react";

/**
 * Enlace del menú que se prepara recién cuando la persona va a usarlo (11/12 noche, auditoría C de rendimiento).
 *
 * Antes, cada pantalla abierta pedía por adelantado TODAS las secciones del menú que se veían (7 a 11 pedidos al
 * servidor por carga, 300 a 1.000 ms cada uno, cada uno leyendo la base). Ahora se pide la sección al pasar el
 * mouse, al tocarla o al llegar con el teclado: la navegación sigue rápida y la carga deja de competir con esos
 * pedidos.
 */
export function EnlaceAlPasar(props: ComponentProps<typeof Link>) {
  const router = useRouter();
  const preparado = useRef(false);
  const { onMouseEnter, onFocus, onTouchStart, href } = props;
  const destino = typeof href === "string" ? href : null;
  const preparar = () => {
    if (preparado.current || !destino) return;
    preparado.current = true;
    try {
      router.prefetch(destino);
    } catch {
      // si no se pudo preparar, el clic igual navega
    }
  };
  return (
    <Link
      {...props}
      prefetch={false}
      onMouseEnter={(e) => {
        preparar();
        onMouseEnter?.(e);
      }}
      onFocus={(e) => {
        preparar();
        onFocus?.(e);
      }}
      onTouchStart={(e) => {
        preparar();
        onTouchStart?.(e);
      }}
    />
  );
}
