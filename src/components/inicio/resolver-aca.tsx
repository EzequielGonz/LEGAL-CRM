"use client";

import { Boton } from "@/components/premium/boton";
import { useId, useState } from "react";
import type { SlugPerfil } from "@/lib/marca";
import type { ClaveLista } from "@/lib/resumen/lista-reglas";
import { ListaEnLugar } from "@/components/resumen/lista-en-lugar";

/**
 * «Resolver acá» de una fila de «Para decidir» (05/12, plan B2): abre debajo la lista corta con las
 * acciones en el lugar (responder, tomar el chat, derivar), la misma del Resumen. Se carga recién al abrir.
 * 06/12 (accesibilidad): `aria-controls` solo mientras el panel existe en la página.
 */
export function ResolverAca({ slug, clave, titulo, hrefLista, etiqueta = "Resolver acá", primario = false }: { slug: SlugPerfil; clave: ClaveLista; titulo: string; hrefLista: string; etiqueta?: string; primario?: boolean }) {
  const [abierto, setAbierto] = useState(false);
  const id = useId();
  return (
    <div className="hy-resolver">
      {/* 11/12: es la única acción de la fila (antes, «Resolver acá» más un botón que hacía casi lo mismo). */}
      <Boton variante={abierto ? "fantasma" : primario ? "primario" : "secundario"} aria-expanded={abierto} aria-controls={abierto ? id : undefined} onClick={() => setAbierto((v) => !v)}>
        {abierto ? "Cerrar" : etiqueta}
        <span className="sr-only"> · {titulo}</span>
      </Boton>
      {abierto ? (
        <div id={id} className="hy-resolver__cuerpo">
          <ListaEnLugar slug={slug} clave={clave} pedido={`Ayudame con esto: ${titulo}.`} hrefPantalla={hrefLista} />
        </div>
      ) : null}
    </div>
  );
}
