/**
 * En qué terminó cada envío (25/12, CAMP-8): rechazo definitivo, entrega confirmada, pendiente o incierto. Puro.
 *
 * Es solo para mostrar. El tope por persona sigue contando igual que siempre: también los que no llegaron
 * (`ORIGENES_CON_TOPE` y `topeAlcanzado` en contacto/tope.ts). Cambiar ese criterio lo decide el dueño.
 */
import { topeAlcanzado } from "@/lib/contacto/tope";

export type Desenlace =
  /** El proveedor lo rechazó con certeza: no llegó. */
  | "rechazo_definitivo"
  /** Hay aviso de entrega, de lectura o una respuesta. */
  | "entrega_confirmada"
  /** En cola, en envío, o aceptado y todavía sin aviso de entrega. */
  | "pendiente"
  /** No se sabe si salió. Nunca se reintenta solo. */
  | "incierto"
  /** No salió por una regla del panel (tope, detención, dato faltante, conflicto): no es un rechazo del proveedor. */
  | "no_enviado";

export interface FilaDeEnvio {
  status: string;
  sent_at?: string | null;
  send_started_at?: string | null;
  send_uncertain?: boolean | null;
}

/** Desenlace de un destinatario de campaña (`campaign_contacts`). */
export function desenlaceDeDestinatario(f: FilaDeEnvio): Desenlace {
  switch (f.status) {
    case "entregado":
    case "leido":
      return "entrega_confirmada";
    case "respondio":
      // Contestó, pero esta campaña nunca le escribió (estaba en conflicto o sin verificar): respondió a otro mensaje.
      return f.sent_at === null && f.send_started_at === null ? "no_enviado" : "entrega_confirmada";
    case "pendiente":
    case "enviando":
    case "enviado":
      return "pendiente";
    case "revisar":
      if (f.send_uncertain) return "incierto";
      return f.send_started_at ? "rechazo_definitivo" : "no_enviado";
    case "opt_out":
      // Detenido después del envío: el proveedor lo aceptó y la fila ya no guarda el aviso de entrega.
      return f.sent_at ? "pendiente" : "no_enviado";
    case "fallo":
      // Un incierto que una persona descartó sigue siendo incierto: nadie supo si salió.
      if (f.send_uncertain) return "incierto";
      return f.sent_at || f.send_started_at ? "rechazo_definitivo" : "no_enviado";
    default:
      return "incierto";
  }
}

/** Desenlace de un mensaje saliente según su estado de entrega (`messages.delivery_status`). */
export function desenlaceDeMensaje(deliveryStatus: string | null | undefined): Desenlace {
  if (deliveryStatus === "entregado" || deliveryStatus === "leido") return "entrega_confirmada";
  if (deliveryStatus === "fallido") return "rechazo_definitivo";
  if (deliveryStatus === "enviado") return "pendiente";
  return "incierto";
}

export type CuentaDeDesenlaces = Record<Desenlace, number>;

export function contarDesenlaces(lista: readonly Desenlace[]): CuentaDeDesenlaces {
  const c: CuentaDeDesenlaces = { rechazo_definitivo: 0, entrega_confirmada: 0, pendiente: 0, incierto: 0, no_enviado: 0 };
  for (const d of lista) c[d]++;
  return c;
}

/** Los automáticos sin respuesta de una persona, abiertos por desenlace. `frena` usa el total: la regla vigente. */
export function topePorDesenlace(estadosDeEntrega: readonly (string | null)[]): { total: number; frena: boolean; porDesenlace: CuentaDeDesenlaces } {
  return { total: estadosDeEntrega.length, frena: topeAlcanzado(estadosDeEntrega.length), porDesenlace: contarDesenlaces(estadosDeEntrega.map(desenlaceDeMensaje)) };
}
