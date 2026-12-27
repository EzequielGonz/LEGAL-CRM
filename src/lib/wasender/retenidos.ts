/**
 * Lo que una línea por QR retiene (26/12). Antes quedaba en `wasender_eventos` sin verse en ninguna pantalla.
 * El motivo se reconoce por estos textos, que solo escribe el servidor (el nombre del evento lo manda quien llama).
 */
export const DETALLE_SIN_NUMERO = "Llegó sin número de teléfono (identificador interno sin número).";
export const DETALLE_FIRMA_DISTINTA = "La firma no coincide con el secreto de la línea.";
export const DETALLE_SIN_SECRETO = "La línea no tiene su secreto guardado.";

/** Mismo tope que el de un mensaje no reconocido que se guarda como llegó (`eventos.ts`). */
const TOPE = 50_000;

/** Lo que se guarda de un mensaje sin número, ya con la firma comprobada. Pura. */
export function retenidoSinNumero(ev: {
  claveId: string;
  tipoMensaje: string;
  nombre: string | null;
  cuerpo: string;
  metadata: Record<string, unknown>;
  archivo: { contenido: Record<string, unknown> } | null;
  original?: Record<string, unknown>;
}): Record<string, unknown> {
  const mensaje = ev.original ?? ev.archivo?.contenido;
  return {
    claveId: ev.claveId,
    tipo: ev.tipoMensaje,
    nombre: ev.nombre,
    remitente: ev.metadata.wasender_jid ?? null,
    cuerpo: ev.cuerpo.slice(0, TOPE),
    ...(mensaje && JSON.stringify(mensaje).length < TOPE ? { mensaje } : {}),
  };
}

export interface FilaSinNumero {
  payload: { claveId?: string; nombre?: string | null; cuerpo?: string } | null;
  wasender_lineas: { nombre: string } | null;
}

/** Los mensajes retenidos sin número, una vez cada uno (Wasender entrega dos veces), con línea y texto. Pura. */
export function resumirSinNumero(filas: FilaSinNumero[], muestra = 5): { cantidad: number; detalle: string[] } {
  const unicos = new Map<string, FilaSinNumero>();
  filas.forEach((f, i) => unicos.set(f.payload?.claveId ?? `fila-${i}`, f));
  const detalle = [...unicos.values()].slice(0, muestra).map((f) => {
    const texto = String(f.payload?.cuerpo ?? "").replace(/\s+/g, " ").trim();
    const corto = texto.length > 300 ? `${texto.slice(0, 300)}…` : texto;
    return `Línea «${f.wasender_lineas?.nombre ?? "sin nombre"}»${f.payload?.nombre ? ` · ${f.payload.nombre}` : ""}: ${corto || "(sin texto guardado)"}`;
  });
  return { cantidad: unicos.size, detalle };
}
