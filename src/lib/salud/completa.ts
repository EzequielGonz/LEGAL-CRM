/**
 * Salud completa: controles base (sistema y WhatsApp oficial de Meta) más las líneas de Wasender
 * (4/12 · auditoría, W071). Antes solo la pantalla /salud sumaba Wasender; la barra de arriba de cada
 * panel y la tarjeta Salud del Cerebro leían solo los controles base y no veían una línea por QR caída.
 * Es la única lectura para los tres lugares. Solo servidor.
 */
import { leerSalud } from "@/lib/salud";
import { leerSaludWasender } from "@/lib/wasender/salud";
import type { ItemSalud } from "@/lib/salud/reglas";

export async function leerSaludCompleta(): Promise<ItemSalud[]> {
  const [base, wasender] = await Promise.all([
    leerSalud(),
    leerSaludWasender().catch((err) => {
      console.error("[salud] No se pudo leer la salud de Wasender:", (err as Error)?.message ?? err);
      return [] as ItemSalud[];
    }),
  ]);
  return [...base, ...wasender];
}
