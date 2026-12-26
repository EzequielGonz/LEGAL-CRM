/** Un turno de Jarvis contado por partes, una línea JSON por evento (plano 02, 3.5). Puro. */
import type { Propuesta } from "@/lib/asistente/eventos";
import type { PedidoVisto } from "@/lib/oficina/pedido";
import type { TarjetaJarvis } from "@/lib/jarvis/tablero";
import type { RespuestaJarvis } from "@/lib/asistente/motor";

export interface ModeloUsado {
  id: string;
  nombre: string;
  proveedor: string;
}

export interface RespuestaTurno {
  texto: string;
  propuestas: Propuesta[];
  borradores: RespuestaJarvis["borradores"];
  enlaces: { href: string; texto: string }[];
  tarjetas: TarjetaJarvis[];
  pedidos: PedidoVisto[];
  modelo: ModeloUsado | null;
  aviso: string | null;
  sinIA: boolean;
  leidoA: string;
  costoUsd: number | null;
}

export type EventoTurno =
  | { tipo: "inicio"; charlaId: string | null; turnoId: string; modelo: ModeloUsado }
  | { tipo: "paso"; texto: string }
  | { tipo: "texto"; agrega: string }
  /** Lo escrito hasta acá no era la respuesta (un «dame un segundo…» antes de leer el panel): se saca de la pantalla. */
  | { tipo: "descartar" }
  /** El texto parcial del modelo anterior se descarta. */
  | { tipo: "cambio_de_modelo"; de: ModeloUsado; a: ModeloUsado | null; motivo: string }
  | { tipo: "tarjeta"; tarjeta: TarjetaJarvis }
  | { tipo: "propuesta"; propuesta: Propuesta }
  | { tipo: "pedido"; pedido: PedidoVisto }
  /** Lo mismo que devuelve la ruta sin partes: la respuesta más `charlaId`, `pedido`, `restricciones` y los avisos. */
  | { tipo: "fin"; respuesta: Partial<RespuestaTurno> & Record<string, unknown> }
  | { tipo: "error"; error: string; reintentable: boolean };

export const TIPO_POR_PARTES = "application/x-ndjson";

export function quierePartes(accept: string | null | undefined): boolean {
  return !!accept?.toLowerCase().includes(TIPO_POR_PARTES);
}

export function lineaDeEvento(e: EventoTurno): string {
  return `${JSON.stringify(e)}\n`;
}

/** Junta los pedazos que llegan por la red y devuelve los eventos completos. Una línea rota se saltea. */
export function crearLectorDeEventos(): (pedazo: string) => EventoTurno[] {
  let resto = "";
  return (pedazo) => {
    const lineas = (resto + pedazo).split("\n");
    resto = lineas.pop() ?? "";
    return lineas.flatMap((l) => {
      if (!l.trim()) return [];
      try {
        const e = JSON.parse(l);
        return e && typeof e.tipo === "string" ? [e as EventoTurno] : [];
      } catch {
        return [];
      }
    });
  };
}
