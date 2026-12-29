/**
 * Una sola fuente de cifras por rubro (05/12, plan A7). Pura: definiciones, rótulos y enlaces.
 *
 * Cada cifra que se repite entre pantallas (Hoy, Resumen, Perfiles, Activos, Chats, Salud) sale de acá:
 * se llama igual, cuenta lo mismo y abre la misma lista. La lectura de la base está en `./servidor`.
 */
import type { SlugPerfil } from "@/lib/marca";
import { soloPidieronPersona, type PersonaQueEspera } from "@/lib/cifras/esperan";

export { personasQueEsperan, claveDePersona, etiquetaDeEspera, siguenEsperando, sinChat, soloPidieronPersona, type PersonaQueEspera, type EntradaEspera, type MotivoEspera, type UltimoMensaje, type RespuestaHumana } from "@/lib/cifras/esperan";

/** Cifras de un rubro. null = no se pudo leer (se muestra «—», nunca cero). */
export interface CifrasRubro {
  /** Te escribieron o pidieron una persona, y nadie les contestó (unión sin repetidos). */
  esperanRespuesta: number | null;
  /** De esos, cuántos pidieron hablar con una persona (`ESPERAN_A_UNA_PERSONA`). */
  pidieronPersona: number | null;
  /** De esos, cuántos te escribieron y nadie les contestó. */
  teEscribieron: number | null;
  /** Posibles captaciones para revisar (otra cifra: no se suma a «esperan»). */
  paraRevisar: number | null;
  /** Captados que falta derivar. */
  porDerivar: number | null;
}

/** Rótulos únicos: dos cifras distintas nunca comparten nombre. */
export const ROTULO_CIFRA: Record<keyof CifrasRubro, string> = {
  esperanRespuesta: "Esperan respuesta",
  pidieronPersona: "Pidieron una persona",
  teEscribieron: "Te escribieron",
  paraRevisar: "Posibles captaciones para revisar",
  porDerivar: "Captados sin derivar",
};

/** Resume la lista única en sus cifras. Pura. */
export function cifrasDeEspera(lista: PersonaQueEspera[] | null): Pick<CifrasRubro, "esperanRespuesta" | "pidieronPersona" | "teEscribieron"> {
  if (!lista) return { esperanRespuesta: null, pidieronPersona: null, teEscribieron: null };
  return {
    esperanRespuesta: lista.length,
    pidieronPersona: (soloPidieronPersona(lista) ?? []).length,
    teEscribieron: lista.filter((p) => p.motivos.includes("te_escribio")).length,
  };
}

/** La lista de «Esperan respuesta» de un perfil: muestra exactamente las personas que cuenta la cifra. */
export function enlaceEsperan(slug: SlugPerfil, volver?: string | null): string {
  const base = `/hoy/responder?perfil=${encodeURIComponent(slug)}`;
  return volver ? `${base}&volver=${encodeURIComponent(volver)}` : base;
}

/** «1 persona» / «12 personas». */
export function personas(n: number): string {
  return `${n.toLocaleString("es-AR")} ${n === 1 ? "persona" : "personas"}`;
}

/** Texto de la cifra para un título: «Responder a 3 personas». */
export function textoResponder(n: number): string {
  return `Responder a ${personas(n)}`;
}
