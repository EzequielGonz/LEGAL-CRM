/**
 * Resúmenes de los grupos de Ajustes (20/12). Puras. Un error de lectura nunca se cuenta como «no hay nada»:
 * antes un fallo al leer el PIN decía «PIN sin configurar» y uno al contar los retenidos, «Sin eventos retenidos».
 */
import { cantidad } from "@/lib/textos/pantalla";

export function resumenAcceso(pinSource: string | null | undefined, falloLectura: boolean): string {
  if (falloLectura) return "No se pudo leer el estado del PIN (reintentá)";
  return pinSource ? "PIN configurado" : "PIN sin configurar";
}

/** `retenidos` es null si no se pudo contar. */
export function resumenSistema(retenidos: number | null | undefined, falloLectura: boolean): string {
  if (falloLectura || retenidos == null) return "No pudimos contar los retenidos (reintentá)";
  return retenidos > 0 ? `${cantidad(retenidos, "evento")} ${retenidos === 1 ? "retenido" : "retenidos"} sin revisar` : "Sin eventos retenidos";
}

/** Texto de la sección «Mensajes retenidos»: null = se muestra el enlace de revisar (hay retenidos). */
export function textoRetenidos(retenidos: number | null | undefined, falloLectura: boolean): string | null {
  if (falloLectura || retenidos == null) return "No pudimos contar los eventos retenidos. Recargá la página para reintentar; no significa que no haya.";
  if (retenidos > 0) return null;
  return "No hay eventos de Meta retenidos sin revisar.";
}
