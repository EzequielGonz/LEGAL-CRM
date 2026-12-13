"use client";

import { ATRIBUTO_ENTRADA, CLAVE_ENTRADA, PLACAS_ENTRADA, variablesEntrada } from "@/lib/entrada";
import { OrbitaCentral } from "@/components/ui/orbita-central";
import { useEntradaUnaVez } from "@/components/acceso/usar-entrada";

/**
 * Entrada 3D del ingreso (10/12). Reemplaza la escena de la lámpara, que queda archivada en
 * src/components/acceso/lampara-ingreso.tsx (sin enlace). Es CSS 3D liviano: cuatro placas giran y
 * se acomodan arriba de la tarjeta del PIN; dura menos de 2 s, se ve una vez por sesión y se salta
 * con un clic o una tecla (el corte alcanza a todo lo que se mueve al entrar, también adentro de la
 * tarjeta). Con «reducir movimiento», fundido simple. El PIN se puede escribir desde el primer momento.
 *
 * 11/12 (revisión): las placas NO llevan los logos ni los nombres de las marcas. El ingreso es
 * público y mostrar las cuatro marcas juntas las vincula ante cualquiera («cada rubro separado»).
 * Son formas abstractas del panel, decorativas (aria-hidden). Mostrar las marcas queda a decisión
 * del dueño (pendiente en docs/plan-0512/diseno.md). Sin sessionStorage no se anima (lo marca
 * SCRIPT_ENTRADA antes de pintar; ver useEntradaUnaVez).
 */
export function EntradaIngreso({ children }: { children: React.ReactNode }) {
  useEntradaUnaVez(CLAVE_ENTRADA, ATRIBUTO_ENTRADA);

  return (
    <main data-tema="neutro" className="lampara-escena entrada-ingreso" style={variablesEntrada() as React.CSSProperties}>
      <div className="entrada-contenido">
        <div className="central-sello" aria-hidden="true">
          <OrbitaCentral />
        <ul className="entrada-placas" aria-hidden="true">
          {Array.from({ length: PLACAS_ENTRADA }, (_, i) => (
            <li key={i} className={`entrada-placa entrada-placa--${i + 1}`} style={{ ["--i" as string]: i } as React.CSSProperties}>
              <span className="entrada-placa__forma" />
            </li>
          ))}
        </ul>
        </div>
        <div className="lampara-tarjeta entrada-tarjeta">{children}</div>
      </div>
    </main>
  );
}
