"use client";

import { ATRIBUTO_ENTRADA_PERFILES, CLAVE_ENTRADA_PERFILES } from "@/lib/entrada";
import { useEntradaUnaVez } from "@/components/acceso/usar-entrada";

/**
 * Entrada 3D de Perfiles (11/12): no dibuja nada; marca la entrada de las tarjetas como vista y la
 * corta con un clic, una tecla o a los 2 s. El giro está en retoque.css (sección 5).
 */
export function EntradaPerfiles() {
  useEntradaUnaVez(CLAVE_ENTRADA_PERFILES, ATRIBUTO_ENTRADA_PERFILES);
  return null;
}
