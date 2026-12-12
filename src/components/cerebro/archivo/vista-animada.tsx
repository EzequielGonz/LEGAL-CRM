"use client";

import dynamic from "next/dynamic";
import { useEffect, useState, type ReactNode } from "react";
import type { DatoPantalla } from "@/components/cerebro/archivo/centro-cerebro";
import type { IdPantalla } from "@/lib/cerebro/anillo";

/** El anillo 3D y la esfera se bajan recién al prender la vista: la pantalla no los espera. */
const CentroCerebro = dynamic(() => import("@/components/cerebro/archivo/centro-cerebro").then((m) => m.CentroCerebro), {
  ssr: false,
  loading: () => <MarcoQuieto texto="Cargando la vista animada…" />,
});

const CLAVE = "v2-cerebro-vista-animada";

/** Marco quieto del mismo alto que la escena: se pinta enseguida (sin JavaScript) y no hay salto al llegar el 3D. */
function MarcoQuieto({ texto }: { texto: string }) {
  return (
    <div className="czf-escena-quieta" role="status">
      <span className="czf-escena-quieta__aros" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      <span className="czf-nota">{texto}</span>
    </div>
  );
}

/**
 * «Vista animada» del Cerebro (11/12; 11/12 tarde: protagonista otra vez, en oscuro y dorado): el anillo de pantallas con la esfera que le gustaba al dueño
 * («me encantan pero no es funcional») vuelve a estar prendida por defecto y arriba (reclamo del dueño, 11/12 tarde: «sacaste animaciones»); se puede apagar. El interruptor se
 * recuerda en este navegador. Las funciones son las mismas de la lista de abajo.
 */
export function VistaAnimada({ datos, funciones, contactos, fecha }: { datos: DatoPantalla[]; funciones: Partial<Record<IdPantalla, ReactNode>>; contactos: number | null; fecha: string }) {
  const [prendida, setPrendida] = useState(true);
  // 11/12 tarde: el 3D se baja después de pintar la pantalla (cuando el navegador queda libre), así la
  // caja de mando y las tarjetas aparecen primero y la página no espera a la escena.
  const [lista, setLista] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem(CLAVE) === "0") setPrendida(false);
    } catch {
      /* sin almacenamiento: queda prendida */
    }
    const w = window as Window & { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(() => setLista(true), { timeout: 1500 });
      return () => w.cancelIdleCallback?.(id);
    }
    const t = window.setTimeout(() => setLista(true), 300);
    return () => window.clearTimeout(t);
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
        <div className="czf-tit-bloque">
          <h2 id="czf-animada-tit" className="czf-h2">
            El anillo del Cerebro
          </h2>
          <p className="czf-ayuda">Cada pantalla es una función con su cifra en vivo. Girá con las flechas y abrí la de adelante.</p>
        </div>
        <button type="button" role="switch" aria-checked={prendida} className="czf-interruptor" onClick={cambiar}>
          <span className="czf-interruptor__pista" aria-hidden="true">
            <span className="czf-interruptor__bola" />
          </span>
          <span>{prendida ? "Prendida" : "Apagada"}</span>
        </button>
      </div>
      {prendida ? (
        <div className="czf-animada__escena">
          {lista ? <CentroCerebro compacto tono="oro" datos={datos} abiertas={funciones} frase={["", "", ""]} contactos={contactos} fecha={fecha} /> : <MarcoQuieto texto="Preparando el anillo…" />}
        </div>
      ) : (
        <p className="czf-nota">El anillo de pantallas con la esfera. Apagada: las mismas funciones están en la lista de abajo.</p>
      )}
    </section>
  );
}
