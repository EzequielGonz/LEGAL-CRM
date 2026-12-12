"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Foco al sacar una fila (10/12, revisión de accesibilidad): al marcar «Hecho», «Posponer» o «Archivar», la fila
 * desaparece junto con el botón que tenía el foco. Para que quien usa teclado o lector de pantalla no pierda su
 * lugar, el foco pasa a la fila siguiente (o a la anterior) y, si no queda ninguna, al mensaje de estado.
 */
export function useFocoTrasQuitar() {
  const filas = useRef(new Map<string, HTMLElement>());
  const estado = useRef<HTMLParagraphElement>(null);
  const [destino, setDestino] = useState<string | null>(null);

  useEffect(() => {
    if (destino === null) return;
    const el = destino === "" ? estado.current : filas.current.get(destino) ?? estado.current;
    el?.focus();
    setDestino(null);
  }, [destino]);

  /** Registra una fila (para usar como `ref` del elemento con `tabIndex={-1}`). */
  const fila = useCallback(
    (id: string) => (el: HTMLElement | null) => {
      if (el) filas.current.set(id, el);
      else filas.current.delete(id);
    },
    []
  );

  /** Antes de sacar `id` de `ids`, deja anotado adónde va el foco. */
  const alQuitar = useCallback((id: string, ids: string[]) => {
    const i = ids.indexOf(id);
    const siguiente = i >= 0 ? ids[i + 1] ?? ids[i - 1] : undefined;
    setDestino(siguiente ?? "");
  }, []);

  return { fila, estado, alQuitar };
}
