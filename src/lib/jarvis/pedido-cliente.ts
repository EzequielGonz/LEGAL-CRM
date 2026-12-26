/**
 * Lo que la pantalla guarda de un pedido a Jarvis (25/12): si quedó a medias, con qué seguirlo sin empezar de cero, y
 * qué límites se están respetando. Puro, sin React: lo usan las dos cajas de Jarvis.
 */
import { crearLectorDeEventos, TIPO_POR_PARTES, type EventoTurno } from "@/lib/jarvis/turno";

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

/** La charla guardada que se sigue (26/12): la de la última respuesta que la trajo. `null`: empieza una nueva. Pura. */
export function charlaDe(mensajes: readonly { charlaId?: string }[]): string | null {
  return mensajes.findLast((m) => m.charlaId)?.charlaId ?? null;
}

/** Los identificadores del envío. Al seguir un pedido a medias, el turno es el mismo. Pura salvo por el azar. */
export function idsDelEnvio(mensajes: readonly { charlaId?: string }[], seguir?: { id: string }): { turnoId?: string; charlaId?: string } {
  // `randomUUID` no está en un navegador viejo o sin https: ahí se manda como antes.
  const turnoId = seguir?.id ?? globalThis.crypto?.randomUUID?.();
  const charlaId = charlaDe(mensajes);
  return turnoId ? { turnoId, ...(charlaId ? { charlaId } : {}) } : {};
}

/** Lo que se ve mientras Jarvis contesta. */
export interface EnVivo {
  texto: string;
  paso: string | null;
  charlaId?: string;
}

/** Cómo cambia lo que se ve con cada evento. Pura. */
export function avanzar(v: EnVivo | null, e: EventoTurno): EnVivo {
  const antes = v ?? { texto: "", paso: null };
  if (e.tipo === "inicio") return { texto: "", paso: null, ...(e.charlaId ? { charlaId: e.charlaId } : {}) };
  if (e.tipo === "texto") return { ...antes, texto: antes.texto + e.agrega };
  if (e.tipo === "paso") return { ...antes, paso: e.texto };
  if (e.tipo === "descartar") return { ...antes, texto: "" };
  if (e.tipo === "cambio_de_modelo") return { ...antes, texto: "", paso: e.motivo };
  return antes;
}

export const ACEPTA_PARTES = `${TIPO_POR_PARTES}, application/json`;
const SE_CORTO = "Se cortó la conexión. Antes de mandarlo de nuevo, fijate si lo que pediste ya quedó en lo que espera tu OK.";

/** Lee la respuesta de Jarvis, venga entera o por partes. `alCambiar` recibe lo que se ve hasta ahí. */
export async function leerRespuesta(res: Response, alCambiar: (v: EnVivo) => void): Promise<{ ok: boolean; status: number; data: any; vivo: EnVivo | null }> {
  if (!res.body || !res.headers.get("content-type")?.includes(TIPO_POR_PARTES)) return { ok: res.ok, status: res.status, data: await res.json().catch(() => ({})), vivo: null };
  const leer = crearLectorDeEventos();
  const letras = new TextDecoder();
  const lector = res.body.getReader();
  let vivo: EnVivo | null = null;
  try {
    for (;;) {
      const { done, value } = await lector.read();
      if (done) break;
      const eventos = leer(letras.decode(value, { stream: true }));
      for (const e of eventos) {
        if (e.tipo === "fin") return { ok: true, status: 200, data: e.respuesta, vivo };
        if (e.tipo === "error") return { ok: false, status: 502, data: { error: e.error }, vivo };
        vivo = avanzar(vivo, e);
      }
      if (vivo && eventos.length > 0) alCambiar(vivo);
    }
  } catch {
    /* la red se cayó a mitad: se dice abajo */
  }
  return { ok: false, status: 0, data: { error: SE_CORTO }, vivo };
}
