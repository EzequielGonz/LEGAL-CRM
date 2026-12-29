"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { clasesBoton } from "@/components/premium/boton";

/**
 * «Reintentar» de «Hoy» (21/12, ola 3): vuelve a leer la pantalla sin recargar la página entera. Mientras
 * trabaja, el botón muestra el giro de la casa (`aria-busy`) y dice «Leyendo…». Lo usan los avisos de error.
 */
export function ReintentarHoy({ que }: { que: string }) {
  const router = useRouter();
  const [leyendo, empezar] = useTransition();
  return (
    <button
      type="button"
      onClick={() => empezar(() => router.refresh())}
      disabled={leyendo}
      aria-busy={leyendo || undefined}
      className={clasesBoton("secundario", "sm")}
    >
      {leyendo ? "Leyendo…" : "Reintentar"}
      <span className="sr-only"> · {que}</span>
    </button>
  );
}
