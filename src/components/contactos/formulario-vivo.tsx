"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";

/** Espera corta después de la última tecla antes de buscar (no se pide al servidor por cada letra). */
const ESPERA_MS = 350;

/**
 * Formulario de búsqueda que filtra solo (11/12, pedido del dueño: «la búsqueda filtra al escribir, sin botón
 * obligatorio»). Sin JavaScript sigue siendo un formulario GET común, con sus botones. Con JavaScript: al escribir
 * en «q» busca después de una espera corta; al cambiar un filtro, enseguida. Reemplaza la dirección (no llena el
 * historial) y vuelve a la página 1 (la página no viaja en el formulario).
 */
export function FormularioVivo({ action, etiqueta, className, children }: { action: string; etiqueta: string; className?: string; children: ReactNode }) {
  const router = useRouter();
  const ref = useRef<HTMLFormElement | null>(null);
  const espera = useRef<number | null>(null);
  const [conJs, setConJs] = useState(false);
  useEffect(() => {
    setConJs(true);
    return () => {
      if (espera.current) window.clearTimeout(espera.current);
    };
  }, []);

  const aplicar = () => {
    const form = ref.current;
    if (!form) return;
    if (espera.current) window.clearTimeout(espera.current);
    const p = new URLSearchParams();
    new FormData(form).forEach((v, k) => {
      if (typeof v === "string" && v.trim()) p.set(k, v.trim());
    });
    router.replace(`${action}?${p.toString()}`, { scroll: false });
  };

  return (
    <form
      ref={ref}
      method="get"
      action={action}
      role="search"
      aria-label={etiqueta}
      className={className}
      data-js={conJs ? "1" : undefined}
      onSubmit={(e) => {
        e.preventDefault();
        aplicar();
      }}
      onInput={(e) => {
        const t = e.target as unknown as HTMLInputElement;
        if (t.name !== "q") return;
        if (espera.current) window.clearTimeout(espera.current);
        espera.current = window.setTimeout(aplicar, ESPERA_MS);
      }}
      onChange={(e) => {
        const t = e.target as unknown as HTMLInputElement;
        if (t.name === "q") return;
        aplicar();
      }}
    >
      {children}
    </form>
  );
}
