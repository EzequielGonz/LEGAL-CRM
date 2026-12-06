"use client";

import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { perfilDeRuta } from "@/lib/perfil-ruta";

/** Último perfil avisado desde esta pestaña: evita repetir el aviso en cada pantalla del mismo perfil. */
let avisado: string | null = null;

/**
 * Recuerda como «último perfil usado» el de la pantalla que se está mostrando (4/12 · auditoría web).
 * Antes lo anotaba el middleware en cada pedido, incluidas las precargas de enlaces: pasar por la portada
 * de Perfiles o por un aviso con enlace a Configuración cambiaba el perfil sin que nadie hiciera clic.
 * Solo cuentan las direcciones que dicen su perfil; una ficha o un chat por id no lo cambian.
 */
export function RecordarPerfil() {
  const ruta = usePathname();
  const perfilPedido = useSearchParams().get("perfil");
  useEffect(() => {
    const perfil = perfilDeRuta(ruta, perfilPedido);
    if (!perfil || perfil === avisado) return;
    avisado = perfil;
    fetch("/api/perfiles/activo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ perfil }), keepalive: true })
      .then((r) => {
        if (!r.ok && avisado === perfil) avisado = null;
      })
      .catch(() => {
        if (avisado === perfil) avisado = null;
      });
  }, [ruta, perfilPedido]);
  return null;
}
