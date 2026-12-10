"use client";

import { useEffect } from "react";
import { ATRIBUTO_ENTRADA, CLAVE_ENTRADA, MAXIMO_ENTRADA_MS, esTeclaSaltar, variablesEntrada } from "@/lib/entrada";
import { SLUGS_PERFIL, marcaDe } from "@/lib/marca";
import { LogoPerfil } from "@/components/ui/logo-perfil";

/**
 * Entrada 3D del ingreso (10/12). Reemplaza la escena de la lámpara, que queda archivada en
 * src/components/acceso/lampara-ingreso.tsx (sin enlace). Es CSS 3D liviano: las cuatro placas
 * de los perfiles giran y se acomodan arriba de la tarjeta del PIN; dura menos de 2 s, se ve una
 * vez por sesión y se salta con un clic o una tecla. Con «reducir movimiento», fundido simple.
 * El PIN se puede escribir desde el primer momento: la escena no tapa nada.
 */
export function EntradaIngreso({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const raiz = document.documentElement;
    try {
      sessionStorage.setItem(CLAVE_ENTRADA, "1");
    } catch {
      /* sin sessionStorage: la entrada se ve y listo */
    }
    const terminar = () => raiz.setAttribute(ATRIBUTO_ENTRADA, "");
    const alTeclear = (e: KeyboardEvent) => {
      if (esTeclaSaltar(e.key)) terminar();
    };
    const reloj = window.setTimeout(terminar, MAXIMO_ENTRADA_MS);
    window.addEventListener("pointerdown", terminar, { once: true });
    window.addEventListener("keydown", alTeclear);
    return () => {
      window.clearTimeout(reloj);
      window.removeEventListener("pointerdown", terminar);
      window.removeEventListener("keydown", alTeclear);
    };
  }, []);

  return (
    <main data-tema="neutro" className="lampara-escena entrada-ingreso" style={variablesEntrada() as React.CSSProperties}>
      <div className="entrada-contenido">
        <ul className="entrada-placas" aria-label="Los cuatro perfiles del panel">
          {SLUGS_PERFIL.map((slug, i) => (
            <li key={slug} className="entrada-placa" style={{ ["--i" as string]: i } as React.CSSProperties}>
              <LogoPerfil slug={slug} alt="" tamano="lg" />
              <span className="sr-only">{marcaDe(slug).nombre}</span>
            </li>
          ))}
        </ul>
        <div className="lampara-tarjeta entrada-tarjeta">{children}</div>
      </div>
    </main>
  );
}
