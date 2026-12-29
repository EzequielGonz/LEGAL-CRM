/**
 * Candado de las salidas reales fuera de producción (25/12, etapa 0B).
 *
 * Cada proveedor llama a `frenarSalida` en su punto único de salida, antes de usar la red. Si devuelve null se
 * sigue como siempre. Si devuelve un freno, el proveedor contesta «no salió» con su propio tipo de error o de
 * respuesta: nunca con algo que se pueda leer como enviado. No guarda estado: un doble clic se frena dos veces.
 */
import { WhatsAppSendError } from "@/lib/envios/errores";
import { entornoQueFrena, type EnvEntorno } from "@/lib/entorno/entorno";

export type TipoSalida = "whatsapp" | "meta" | "wasender" | "redes" | "push" | "correo" | "github" | "oficina";

export interface FrenoSalida {
  simulado: true;
  salio: false;
  tipo: TipoSalida;
  entorno: "preview" | "laboratorio";
  mensaje: string;
}

/** El destino tapado para el registro: nunca un número, un correo ni una dirección completos. Pura. */
export function taparDestino(destino: string | null | undefined): string {
  const d = String(destino ?? "").trim();
  if (!d) return "sin destino";
  if (/^https?:\/\//i.test(d)) {
    try {
      return new URL(d).host;
    } catch {
      return "dirección tapada";
    }
  }
  if (d.includes("@")) return `…@${d.split("@").pop()}`;
  const digitos = d.replace(/\D/g, "");
  if (digitos.length >= 6) return `…${digitos.slice(-4)}`;
  return d.length > 4 ? `${d.slice(0, 2)}…` : "…";
}

export function textoFreno(entorno: "preview" | "laboratorio"): string {
  return `No salió: estás en ${entorno === "preview" ? "la preview" : "el laboratorio"}. Desde acá no se manda, no se publica ni se cambia nada de verdad.`;
}

export function frenarSalida(tipo: TipoSalida, destino: string | null | undefined, env: EnvEntorno = process.env): FrenoSalida | null {
  const entorno = entornoQueFrena(env);
  if (!entorno) return null;
  console.warn(`[entorno] No salió (${entorno}): ${tipo} a ${taparDestino(destino)}`);
  return { simulado: true, salio: false, tipo, entorno, mensaje: textoFreno(entorno) };
}

/**
 * Error de una salida frenada. Extiende el de WhatsApp a propósito: quien clasifica fallas lo lee como «seguro no
 * salió» y no como un envío incierto.
 */
export class SalidaFrenadaError extends WhatsAppSendError {
  readonly freno: FrenoSalida;
  constructor(freno: FrenoSalida) {
    super(freno.mensaje, 403, null);
    this.name = "SalidaFrenadaError";
    this.freno = freno;
  }
}

/** Para lo que solo puede fallar con un error: lanza si el entorno frena la salida. */
export function exigirSalida(tipo: TipoSalida, destino: string | null | undefined, env: EnvEntorno = process.env): void {
  const freno = frenarSalida(tipo, destino, env);
  if (freno) throw new SalidaFrenadaError(freno);
}
