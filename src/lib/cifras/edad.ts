/**
 * De cuándo es una cifra (26/12). La caché de Next devuelve la copia vencida mientras calcula la nueva: quien abre una
 * campaña que nadie miró desde ayer veía los números de ayer como si fueran de ahora. Acá se espera un momento la
 * lectura nueva y, si la base tarda, se muestra lo guardado con su hora.
 */
import { conTope } from "@/lib/cifras/memoria";

/** Desde cuándo una cifra se considera vieja. El mismo límite que usa Perfiles. */
export const CIFRA_VIEJA_MS = 5 * 60_000;
/** Cuánto se espera la lectura nueva antes de mostrar la guardada. */
const ESPERA_NUEVA_MS = 2_500;

interface ConHora {
  calculado_en?: string | null;
}

export function esVieja(cifra: ConHora | null | undefined, ahora: number = Date.now()): boolean {
  const hecha = Date.parse(cifra?.calculado_en ?? "");
  return Number.isFinite(hecha) && ahora - hecha > CIFRA_VIEJA_MS;
}

/** «Cifras de las 14:05» o «Cifras del 24/12, 14:05»; null si son de ahora. */
export function textoDeAntes(cifra: ConHora | null | undefined, ahora: number = Date.now()): string | null {
  if (!esVieja(cifra, ahora)) return null;
  const zona = { timeZone: "America/Argentina/Buenos_Aires" } as const;
  const hecha = new Date(cifra!.calculado_en!);
  const dia = (d: Date) => d.toLocaleDateString("es-AR", { ...zona, day: "2-digit", month: "2-digit" });
  const hora = hecha.toLocaleTimeString("es-AR", { ...zona, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  return dia(hecha) === dia(new Date(ahora)) ? `Cifras de las ${hora}` : `Cifras del ${dia(hecha)}, ${hora}`;
}

/** Si lo guardado es viejo, espera un momento `leerNueva`; si no llega, devuelve lo guardado (con su hora de siempre). */
export async function alDiaSiSePuede<T extends ConHora | null>(guardada: T, leerNueva: () => Promise<T>, esperaMs: number = ESPERA_NUEVA_MS): Promise<T> {
  if (!esVieja(guardada)) return guardada;
  return (await conTope<T | null>(leerNueva(), esperaMs, null)) ?? guardada;
}
