"use client";

import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { perfilDeRuta, perfilParaRecordar } from "@/lib/perfil-ruta";
import type { SlugPerfil } from "@/lib/marca";

/** Último perfil avisado desde esta pestaña: evita repetir el aviso en cada pantalla del mismo perfil. */
let avisado: string | null = null;
/** Último perfil que dijo una pantalla de esta pestaña (undefined = ninguna todavía). */
let ultimoVisto: SlugPerfil | null | undefined;

function anotar(perfil: SlugPerfil | null | undefined) {
  if (!perfil || perfil === avisado) return;
  avisado = perfil;
  fetch("/api/perfiles/activo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ perfil }), keepalive: true })
    .then((r) => {
      if (!r.ok && avisado === perfil) avisado = null;
    })
    .catch(() => {
      if (avisado === perfil) avisado = null;
    });
}

/**
 * Recuerda como «último perfil usado» el de la pantalla que se está mostrando (4/12 · auditoría web).
 * Antes lo anotaba el middleware en cada pedido, incluidas las precargas de enlaces: pasar por la portada
 * de Perfiles o por un aviso con enlace a Configuración cambiaba el perfil sin que nadie hiciera clic.
 * Solo cuentan las direcciones que dicen su perfil; una ficha o un chat por id no lo cambian.
 * 05/12: tampoco cuenta lo que se ve dentro del video de la Oficina, ni una pantalla de Jurídico a la que se
 * llegó desde otro perfil por un enlace fijo (`perfilParaRecordar`).
 * 25/12: el recuerdo es uno solo para todas las pestañas. Mientras esta no se usa, otra lo puede cambiar: al volver
 * se anota de nuevo el perfil de esta pestaña.
 */
export function RecordarPerfil() {
  const ruta = usePathname();
  const perfilPedido = useSearchParams().get("perfil");
  useEffect(() => {
    // 05/12: dentro del marco de la Oficina (window.top distinto) no se anota nada.
    const enMarco = typeof window !== "undefined" && window.top !== window.self;
    const perfil = perfilParaRecordar({ pathname: ruta, perfilParam: perfilPedido, anterior: ultimoVisto, enMarco });
    const visto = perfilDeRuta(ruta, perfilPedido);
    if (visto && !enMarco && (perfil || ultimoVisto === undefined || visto !== "juridico")) ultimoVisto = visto;
    else if (ultimoVisto === undefined) ultimoVisto = null;
    anotar(perfil);
    if (enMarco) return;
    const alSalir = () => {
      avisado = null;
    };
    const alVolver = () => anotar(ultimoVisto);
    const alCambiar = () => (document.visibilityState === "visible" ? alVolver() : alSalir());
    document.addEventListener("visibilitychange", alCambiar);
    window.addEventListener("blur", alSalir);
    window.addEventListener("focus", alVolver);
    return () => {
      document.removeEventListener("visibilitychange", alCambiar);
      window.removeEventListener("blur", alSalir);
      window.removeEventListener("focus", alVolver);
    };
  }, [ruta, perfilPedido]);
  return null;
}
