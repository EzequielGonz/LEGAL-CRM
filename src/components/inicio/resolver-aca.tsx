"use client";

import { Boton } from "@/components/premium/boton";
import { useId, useRef, useState, type KeyboardEvent } from "react";
import type { SlugPerfil } from "@/lib/marca";
import type { ClaveLista } from "@/lib/resumen/lista-reglas";
import { ListaEnLugar } from "@/components/resumen/lista-en-lugar";

/**
 * «Resolver acá» de una fila de «Para decidir» (05/12, plan B2): abre debajo la lista corta con las
 * acciones en el lugar (responder, tomar el chat, derivar), la misma del Resumen. Se carga recién al abrir.
 * 06/12 (accesibilidad): `aria-controls` solo mientras el panel existe en la página.
 * 21/12 (ola 3): Esc cierra la lista abierta y el foco vuelve al botón que la abrió (antes había que volver
 * con el tabulador); el panel abierto se nombra con el título de la fila.
 */
export function ResolverAca({ slug, clave, titulo, hrefLista, etiqueta = "Resolver acá", primario = false }: { slug: SlugPerfil; clave: ClaveLista; titulo: string; hrefLista: string; etiqueta?: string; primario?: boolean }) {
  const [abierto, setAbierto] = useState(false);
  const id = useId();
  const caja = useRef<HTMLDivElement>(null);
  function alTeclear(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== "Escape" || !abierto || e.defaultPrevented) return;
    // Esc dentro de un campo (motivo, a quién se deriva) no cierra el panel: se perdería lo escrito.
    const objetivo = e.target as HTMLElement | null;
    if (objetivo && objetivo.closest("input, textarea, select, [contenteditable=\"true\"]")) return;
    e.stopPropagation();
    setAbierto(false);
    caja.current?.querySelector<HTMLButtonElement>(":scope > button")?.focus();
  }
  return (
    <div className="hy-resolver" ref={caja} onKeyDown={alTeclear}>
      {/* 11/12: es la única acción de la fila (antes, «Resolver acá» más un botón que hacía casi lo mismo). */}
      <Boton variante={abierto ? "fantasma" : primario ? "primario" : "secundario"} aria-expanded={abierto} aria-controls={abierto ? id : undefined} onClick={() => setAbierto((v) => !v)}>
        {abierto ? "Cerrar" : etiqueta}
        <span className="sr-only"> · {titulo}</span>
      </Boton>
      {abierto ? (
        <div id={id} className="hy-resolver__cuerpo" role="region" aria-label={titulo}>
          <ListaEnLugar slug={slug} clave={clave} pedido={`Ayudame con esto: ${titulo}.`} hrefPantalla={hrefLista} />
        </div>
      ) : null}
    </div>
  );
}
