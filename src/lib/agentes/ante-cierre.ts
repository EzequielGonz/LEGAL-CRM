import type { CierreClaro } from "@/lib/hoy/descartes";

/**
 * 11/12 (pedido del dueño): si la persona cerró la charla («ya lo resolví», «no me interesa») el bot no le vuelve a
 * vender: si su respuesta trae una pregunta, sale esta despedida corta. Si pidió la baja («no me escriban más»), no
 * sale nada. Pura.
 */
export const DESPEDIDA_ANTE_CIERRE = "Perfecto, gracias por avisarnos. Si más adelante necesitás algo, acá estamos.";

export function respuestaAnteCierre(cierre: CierreClaro | null, texto: string): { texto: string; silencio: boolean } {
  if (!cierre) return { texto, silencio: false };
  if (cierre.tipo === "baja") return { texto: "", silencio: true };
  if (!texto.trim() || texto.includes("?")) return { texto: DESPEDIDA_ANTE_CIERRE, silencio: false };
  return { texto, silencio: false };
}
