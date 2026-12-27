"use client";

import Link from "next/link";

/**
 * Moverse adentro de la lista (grupo, filtro, página) cambia la dirección en el navegador, sin pedirle la pantalla
 * al servidor: la pantalla es la misma y los datos los pide la lista. Next mantiene `useSearchParams` al día
 * (https://nextjs.org/docs/app/getting-started/linking-and-navigating#native-history-api). Como la dirección cambia
 * en el acto, dos cambios seguidos se suman en vez de pisarse.
 */
export function irEnLaLista(href: string) {
  if (href !== `${window.location.pathname}${window.location.search}`) window.history.pushState(null, "", href);
}

/** Un enlace de verdad (se abre en otra pestaña, se copia) que con un toque simple se mueve adentro de la lista. */
export function EnlaceDeLista({ href, alTocar, ...resto }: { href: string; alTocar?: () => void; className?: string; children: React.ReactNode; "aria-current"?: "page" }) {
  return (
    <Link
      {...resto}
      prefetch={false}
      scroll={false}
      href={href}
      onClick={(e) => {
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        if (alTocar) alTocar();
        else irEnLaLista(href);
      }}
    />
  );
}
