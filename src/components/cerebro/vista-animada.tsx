"use client";

import dynamic from "next/dynamic";
import { useEffect, useState, type ReactNode } from "react";
import type { DatoPantalla } from "@/components/cerebro/centro-cerebro";
import type { IdPantalla } from "@/lib/cerebro/anillo";

/** El anillo 3D y la esfera se bajan recién al prender la vista: la pantalla no los espera. */
const CentroCerebro = dynamic(() => import("@/components/cerebro/centro-cerebro").then((m) => m.CentroCerebro), {
  ssr: false,
  loading: () => (
    <p className="czf-nota" role="status">
      Cargando la vista animada…
    </p>
  ),
});

const CLAVE = "v2-cerebro-vista-animada";

/**
 * «Vista animada» del Cerebro (11/12): el anillo de pantallas con la esfera que le gustaba al dueño
 * («me encantan pero no es funcional») vuelve a estar prendida por defecto y arriba (reclamo del dueño, 11/12 tarde: «sacaste animaciones»); se puede apagar. El interruptor se
 * recuerda en este navegador. Las funciones son las mismas de la lista de abajo.
 */
export function VistaAnimada({ datos, funciones, contactos, fecha }: { datos: DatoPantalla[]; funciones: Partial<Record<IdPantalla, ReactNode>>; contactos: number | null; fecha: string }) {
  const [prendida, setPrendida] = useState(true);

  useEffect(() => {
    try {
      if (localStorage.getItem(CLAVE) === "0") setPrendida(false);
    } catch {
      /* sin almacenamiento: queda apagada */
    }
  }, []);

  const cambiar = () => {
    setPrendida((p) => {
      const n = !p;
      try {
        localStorage.setItem(CLAVE, n ? "1" : "0");
      } catch {
        /* sin almacenamiento */
      }
      return n;
    });
  };

  return (
    <section className="czf-animada" aria-labelledby="czf-animada-tit">
      <div className="czf-animada__cab">
        <h2 id="czf-animada-tit" className="czf-h2">
          Vista animada
        </h2>
        <button type="button" role="switch" aria-checked={prendida} className="czf-interruptor" onClick={cambiar}>
          <span className="czf-interruptor__pista" aria-hidden="true">
            <span className="czf-interruptor__bola" />
          </span>
          <span>{prendida ? "Prendida" : "Apagada"}</span>
        </button>
      </div>
      {prendida ? (
        <div className="czf-animada__escena">
          <CentroCerebro compacto datos={datos} abiertas={funciones} frase={["", "", ""]} contactos={contactos} fecha={fecha} />
        </div>
      ) : (
        <p className="czf-nota">El anillo de pantallas con la esfera. Apagada: las mismas funciones están en la lista de abajo.</p>
      )}
    </section>
  );
}
