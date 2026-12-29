"use client";
/**
 * Perfil recordado en la galleta (que es httpOnly y el navegador no puede leer). Lo pasa el layout de /perfiles
 * para que su pantalla de error sepa si «Ir a Hoy» lleva a algún lado (auditoría ola 1, 20/12).
 */
import { createContext, useContext, type ReactNode } from "react";
import type { SlugPerfil } from "@/lib/marca";

const Contexto = createContext<SlugPerfil | null>(null);

export function PerfilRecordado({ valor, children }: { valor: SlugPerfil | null; children: ReactNode }) {
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function usePerfilRecordado(): SlugPerfil | null {
  return useContext(Contexto);
}
