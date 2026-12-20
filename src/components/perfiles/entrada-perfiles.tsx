"use client";

import { ATRIBUTO_ENTRADA_PERFILES, CLAVE_ENTRADA_PERFILES } from "@/lib/entrada";
import { useEntradaUnaVez } from "@/components/acceso/usar-entrada";

/** Comparte la marca de sesión y el salto con teclado de la entrada del panel. */
export function EntradaPerfiles() {
  useEntradaUnaVez(CLAVE_ENTRADA_PERFILES, ATRIBUTO_ENTRADA_PERFILES);
  return null;
}
