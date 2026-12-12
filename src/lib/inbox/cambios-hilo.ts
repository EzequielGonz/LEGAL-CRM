import type { AudioUpdate, DeliveryUpdate } from "@/lib/inbox/estados";

/**
 * Chat abierto (11/12 noche, auditoría C8): en cada consulta periódica, los estados de entrega y los audios
 * pasados a texto salen de UNA sola lectura de los últimos mensajes que tienen alguna de las dos cosas
 * (antes eran dos lecturas: hasta 200 estados y 50 audios, siempre). Al abrir el chat no hace falta: los
 * mensajes ya traen esas columnas.
 */
export const CAMBIOS_RECIENTES = 60;

export const COLUMNAS_CAMBIOS =
  "id, direction, message_type, delivery_status, delivery_status_at, delivery_error, audio_texto, audio_texto_estado, audio_texto_detalle, audio_texto_at";

export interface FilaCambio {
  id: string;
  direction?: string | null;
  message_type?: string | null;
  delivery_status?: string | null;
  delivery_status_at?: string | null;
  delivery_error?: unknown;
  audio_texto?: string | null;
  audio_texto_estado?: string | null;
  audio_texto_detalle?: string | null;
  audio_texto_at?: string | null;
}

/**
 * Reparte la lectura única en lo que espera el hilo: estados de los salientes y audios con texto. Los audios
 * se mandan solo si su texto se escribió desde `cambiosDesde` (o no tiene fecha), igual que antes. Pura.
 */
export function repartirCambios(filas: FilaCambio[] | null | undefined, cambiosDesde: string | null): { estados: DeliveryUpdate[]; audios: AudioUpdate[] } {
  const estados: DeliveryUpdate[] = [];
  const audios: AudioUpdate[] = [];
  const desdeMs = cambiosDesde ? Date.parse(cambiosDesde) : NaN;
  for (const f of filas ?? []) {
    if (!f?.id) continue;
    if (f.direction === "saliente" && f.delivery_status != null) {
      estados.push({ id: f.id, delivery_status: f.delivery_status, delivery_status_at: f.delivery_status_at ?? null, delivery_error: f.delivery_error ?? null } as DeliveryUpdate);
    }
    if (f.message_type === "audio" && f.audio_texto_estado != null) {
      const at = f.audio_texto_at ? Date.parse(f.audio_texto_at) : NaN;
      if (Number.isNaN(desdeMs) || Number.isNaN(at) || at >= desdeMs) {
        audios.push({ id: f.id, audio_texto: f.audio_texto ?? null, audio_texto_estado: f.audio_texto_estado, audio_texto_detalle: f.audio_texto_detalle ?? null } as AudioUpdate);
      }
    }
  }
  return { estados, audios };
}
