"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { cookieAvisoSalud } from "@/lib/aviso-salud";
import { COOKIE_AVISO_CERRADO, cookieCierre, textoResto, valorCierre, type AvisoUnico } from "@/lib/salud/aviso-unico";
import { Icono } from "@/components/ui/icono-seccion";

/** Valor actual de una cookie del navegador (sin decodificar). */
function leerCookie(nombre: string): string | null {
  const par = document.cookie.split("; ").find((c) => c.startsWith(`${nombre}=`));
  return par ? par.slice(nombre.length + 1) : null;
}

/**
 * El renglón del aviso único (11/12). Todo el renglón lleva a Salud; la cruz lo cierra por hoy y lo
 * recuerda en el navegador. También anota si el aviso se vio, para reservarle el lugar en la próxima
 * carga y que la pantalla no salte (revisión Emil #5).
 */
export function AvisoSistemaVista({ slug, aviso, hoy }: { slug: string; aviso: AvisoUnico; hoy: string }) {
  const [cerrado, setCerrado] = useState(false);
  useEffect(() => {
    document.cookie = cookieAvisoSalud(slug, !cerrado);
  }, [slug, cerrado]);
  if (cerrado) return null;
  const resto = textoResto(aviso.resto);
  const rojo = aviso.tono === "rojo";
  const cerrar = () => {
    document.cookie = cookieCierre(valorCierre(aviso.firma, leerCookie(COOKIE_AVISO_CERRADO), hoy));
    setCerrado(true);
  };
  return (
    <section aria-label="Aviso del sistema" className="aviso-sistema" data-tono={aviso.tono}>
      <Link prefetch={false} href={aviso.href} className="aviso-sistema__enlace" title={`${aviso.principal}${resto ? ` ${resto}` : ""}. Ver en Salud`}>
        {rojo ? <Icono nombre="alerta" className="aviso-sistema__icono" /> : <span className="d-luz" data-estado="aviso" aria-hidden="true" />}
        <span className="aviso-sistema__texto">
          {rojo ? <span className="sr-only">{aviso.rojos === 1 ? "Un problema frena la operación: " : `${aviso.rojos} problemas frenan la operación. El principal: `}</span> : null}
          <strong>{aviso.principal}</strong>
        </span>
        {resto ? <span className="aviso-sistema__mas">{resto}</span> : null}
        <span className="aviso-sistema__ir">
          <span className="aviso-sistema__ir-texto">Ver en Salud</span>
          <span aria-hidden="true">→</span>
        </span>
      </Link>
      <button type="button" className="aviso-sistema__cerrar" onClick={cerrar} aria-label="Cerrar el aviso por hoy" title="Cerrar por hoy (vuelve si aparece algo nuevo)">
        <Icono nombre="cerrar" className="h-4 w-4" />
      </button>
    </section>
  );
}
