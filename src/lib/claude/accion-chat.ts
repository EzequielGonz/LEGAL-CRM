/**
 * Confirmar o descartar una acción que propuso Claude en el chat (12/12; arreglo 19/12).
 *
 * El problema (auditoría de Codex 12/12): dos pestañas confirmaban la misma acción antes de que se
 * guardara el estado nuevo, o la segunda escritura fallaba y el dueño reintentaba; en los dos casos
 * la bitácora recibía dos anotaciones iguales. El arreglo: cada anotación lleva una referencia única
 * por chat, mensaje y acción, y la base no deja guardar dos con la misma (índice único de la
 * migración 0716). Si la anotación ya estaba, se toma como hecha y solo se guarda el estado.
 *
 * Sin base ni red: recibe las lecturas y escrituras de afuera, así se prueba con dobles.
 */
import type { AnotacionCerebro } from "@/lib/cerebro/nucleo/bitacora";
import { cambiarEstadoAccion } from "./colaboracion";

/** Prefijo de la referencia única. El índice de la migración 0716 mira solo las que empiezan así. */
export const PREFIJO_REFERENCIA_ACCION = "accion-chat:";

/** Referencia única de una acción del chat: la misma para el mismo chat, mensaje y acción. Pura. */
export function referenciaAccionChat(chatId: string, mensajeId: string, accionId: string): string {
  return `${PREFIJO_REFERENCIA_ACCION}${chatId}:${mensajeId}:${accionId}`;
}

export type PedidoAccionChat = { chatId: string; mensajeId: string; accionId: string; decision: "hecha" | "descartada" };

export type DependenciasAccionChat = {
  leer: (chatId: string, mensajeId: string) => Promise<unknown | undefined>;
  /** Anota en la bitácora. `repetida: true` si la base ya tenía esa misma referencia. */
  anotar: (a: AnotacionCerebro) => Promise<{ ok: true; repetida?: boolean } | { ok: false; aviso: string }>;
  guardar: (chatId: string, mensajeId: string, herramientas: unknown[]) => Promise<void>;
};

export type RespuestaAccionChat = { status: number; cuerpo: { ok: true; estado: "hecha" | "descartada"; yaAnotada?: true } | { error: string } };

/**
 * Lee el mensaje, anota (si se confirma) con la referencia única y recién después guarda el estado.
 * Repetir el pedido, o mandarlo desde dos pestañas a la vez, deja una sola anotación.
 */
export async function decidirAccionChat(p: PedidoAccionChat, d: DependenciasAccionChat): Promise<RespuestaAccionChat> {
  const actuales = await d.leer(p.chatId, p.mensajeId);
  if (actuales === undefined) return { status: 404, cuerpo: { error: "No encontré ese mensaje." } };
  const cambio = cambiarEstadoAccion(actuales, p.accionId, p.decision);
  if (!cambio) return { status: 409, cuerpo: { error: "Esa acción ya se confirmó o se descartó." } };
  let yaAnotada = false;
  if (p.decision === "hecha") {
    const a = cambio.accion;
    const r = await d.anotar({
      pieza: "chat_claude",
      rol: "dueño (confirmó en el chat)",
      rubro: a.rubro,
      queHizo: `Anotado desde el chat de Claude: ${a.resumen}`,
      queAprendio: a.queAprendio,
      pendiente: a.pendiente,
      referencia: referenciaAccionChat(p.chatId, p.mensajeId, p.accionId),
    });
    if (!r.ok) return { status: 502, cuerpo: { error: r.aviso } };
    yaAnotada = r.repetida === true;
  }
  await d.guardar(p.chatId, p.mensajeId, cambio.herramientas);
  return { status: 200, cuerpo: yaAnotada ? { ok: true, estado: p.decision, yaAnotada: true } : { ok: true, estado: p.decision } };
}
