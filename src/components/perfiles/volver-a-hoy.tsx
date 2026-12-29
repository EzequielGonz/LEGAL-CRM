"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { perfilDeRuta } from "@/lib/perfil-ruta";

/**
 * «Volver a Hoy» de las pantallas de error y de página no encontrada (25/12): si la dirección dice de qué negocio es,
 * abre el Hoy de ese negocio y no el del último usado en otra pestaña. La consulta se lee al montar porque estas
 * pantallas se arman antes de saber la dirección.
 */
export function VolverAHoy({ className }: { className: string }) {
  const ruta = usePathname();
  const [href, setHref] = useState("/hoy");
  useEffect(() => {
    const perfil = perfilDeRuta(window.location.pathname, new URLSearchParams(window.location.search).get("perfil"));
    setHref(perfil ? `/hoy?perfil=${perfil}` : "/hoy");
  }, [ruta]);
  return (
    <Link href={href} className={className}>
      Volver a Hoy
    </Link>
  );
}
