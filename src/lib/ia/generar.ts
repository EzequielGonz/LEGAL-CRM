/**
 * Un solo camino para hablar con cualquier modelo (planos 01 y 02, 3.9). Solo servidor.
 * `elegirModelo` elige y reserva; `conversar` hace una vuelta; `cerrarReserva` concilia y anota el gasto.
 */
import type { Conversador, OpcionElegible, PedidoConversar, RespuestaConversar } from "@/lib/ia/conectores/tipos";

export type OrigenIA = "jarvis" | "oficina" | "cerebro" | "chat";

export interface PedidoElegir {
  uso: "conversacion";
  dificultad: "dato" | "liviana" | "dificil";
  origen: OrigenIA;
  /** Negocio al que se le anota el gasto; null = los cuatro. */
  rubroId: string | null;
  /** Largo del texto que va a entrar, para estimar la reserva. */
  caracteres: number;
  pedidoId?: string | null;
  elegidoAMano: string | null;
  /** Va a recibir datos de personas. */
  leePersonas: boolean;
  /** Identificadores de modelo que ya fallaron en este turno. */
  excluidos: string[];
  restanteMs: number;
}

export type ModeloElegido = { ok: true; opcion: OpcionElegible; reservaId: string | null } | { ok: false; codigo: "falta_activar" | "sin_modelo" | "tope"; motivo: string };

export interface CierreModelo {
  /** La suma de todas las vueltas; null si no se supo. */
  uso: RespuestaConversar["uso"] | null;
  resultado: "ok" | "error" | "cortado";
  latenciaMs: number;
  error?: string | null;
  etiqueta?: string | null;
}

export async function opcionesDeModelo(_uso: "conversacion"): Promise<OpcionElegible[]> {
  throw new Error("Falta construir (1B)");
}

export async function elegirModelo(_o: PedidoElegir): Promise<ModeloElegido> {
  throw new Error("Falta construir (1B)");
}

/** Concilia la reserva y anota el gasto en el registro del proveedor. Nunca lanza. */
export async function cerrarReserva(_reservaId: string | null, _r: CierreModelo): Promise<void> {}

export async function conversar(_modeloId: string, _p: PedidoConversar): Promise<RespuestaConversar> {
  throw new Error("Falta construir (1B)");
}

export type { Conversador };
