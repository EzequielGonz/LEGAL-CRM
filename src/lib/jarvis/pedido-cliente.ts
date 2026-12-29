/**
 * Lo que la pantalla guarda de un pedido a Jarvis (25/12): si quedó a medias, con qué seguirlo sin empezar de cero, y
 * qué límites se están respetando. Puro, sin React: lo usan las dos cajas de Jarvis.
 */
export interface PedidoPendiente {
  /** El pedido original, entero. */
  texto: string;
  seguir: { id: string; propuestas: string[]; hechas: string[]; pedidos: number };
}

const textos = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

/** Lee el pedido y los límites de la respuesta. Solo «pendiente» ofrece seguir: lo incierto primero se mira. Pura. */
export function lecturaDePedido(data: any, texto: string): { pendiente?: PedidoPendiente; restricciones?: string[] } {
  const p = data?.pedido;
  const out: { pendiente?: PedidoPendiente; restricciones?: string[] } = {};
  if (Array.isArray(data?.restricciones)) out.restricciones = textos(data.restricciones);
  if (p?.estado === "pendiente" && typeof p.id === "string" && texto.trim()) out.pendiente = { texto, seguir: { id: p.id, propuestas: textos(p.propuestas), hechas: textos(p.hechas), pedidos: Number(p.pedidos) || 0 } };
  return out;
}

/** Los límites vigentes: los de la última respuesta que los trajo. Pura. */
export function limitesDe(mensajes: readonly { restricciones?: string[] }[]): string[] {
  for (let i = mensajes.length - 1; i >= 0; i--) if (mensajes[i].restricciones) return mensajes[i].restricciones!;
  return [];
}
