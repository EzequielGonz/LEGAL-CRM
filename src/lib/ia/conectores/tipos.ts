/**
 * Una vuelta de charla con cualquier proveedor (plano 02, 3.9). Solo tipos y el error común: sin red ni servidor.
 * `conversar` no elige modelo, no reserva gasto y no ejecuta herramientas: eso es de quien lo llama.
 */
import type { Esfuerzo } from "@/lib/claude/modelos";

export type ParteMensaje =
  | { tipo: "texto"; texto: string }
  /** `datos` en base64. */
  | { tipo: "imagen"; mime: "image/jpeg" | "image/png" | "image/webp" | "image/gif"; datos: string }
  | { tipo: "pdf"; nombre: string; datos: string }
  /** El modelo pide una herramienta. */
  | { tipo: "pedido"; id: string; nombre: string; args: Record<string, unknown> }
  | { tipo: "resultado"; id: string; nombre: string; salida: Record<string, unknown>; error: boolean };

export interface MensajeConversacion {
  rol: "persona" | "asistente";
  /** «pedido» solo del asistente; «resultado» solo de la persona. */
  partes: ParteMensaje[];
  /** La respuesta tal como vino, con su razonamiento. Se usa solo si sigue la misma familia. */
  nativo?: { familia: string; contenido: unknown };
}

export interface HerramientaConversacion {
  nombre: string;
  descripcion: string;
  /** JSON Schema. */
  parametros: Record<string, unknown>;
}

export interface PedidoConversar {
  sistema: string;
  mensajes: MensajeConversacion[];
  herramientas: HerramientaConversacion[];
  esfuerzo?: Esfuerzo | null;
  busquedaWeb?: boolean;
  /** La respuesta tiene que ser un JSON. */
  json?: boolean;
  senal: AbortSignal;
  plazoMs: number;
  alTexto?: (parte: string) => void;
  alPensar?: (parte: string) => void;
}

export interface RespuestaConversar {
  texto: string;
  /** Para sumar al historial de la vuelta siguiente. */
  mensaje: MensajeConversacion;
  pedidas: { id: string; nombre: string; args: Record<string, unknown> }[];
  citas: { url: string; titulo: string }[];
  uso: { entrada: number; salida: number; busquedas: number; costoUsd: number | null };
  corte: "fin" | "herramientas" | "largo" | "rechazo";
}

export type Conversador = (p: PedidoConversar) => Promise<RespuestaConversar>;

export type CodigoErrorConversar = "sin_saldo" | "limite" | "caido" | "tiempo" | "vacio" | "cortado" | "no_admite";

export class ErrorConversar extends Error {
  /** El código HTTP del proveedor. Lo leen el relevo y el aviso de crédito, como con el error crudo. */
  status?: number;
  /** Lo que se cobró igual, cuando contestó vacío. */
  uso?: RespuestaConversar["uso"];
  constructor(
    public codigo: CodigoErrorConversar,
    mensaje: string,
  ) {
    super(mensaje);
    this.name = "ErrorConversar";
  }
}

/** Un modelo de la lista para elegir. `id` es «familia:modelo». */
export interface OpcionElegible {
  id: string;
  nombre: string;
  proveedor: string;
  nota: string;
  admite: { imagenes: boolean; pdf: boolean; herramientas: boolean; busquedaWeb: boolean; esfuerzos: Esfuerzo[] };
  leePersonas: boolean;
  disponible: boolean;
  motivo: string | null;
  gasto: { usadoUsd: number; topeUsd: number } | null;
}
