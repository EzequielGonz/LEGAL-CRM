"use client";

import { abrirAsistente } from "@/lib/asistente/eventos";
import { pedidoDeChat, type TareaChat } from "@/lib/inbox/atencion";
import type { SlugPerfil } from "@/lib/marca";
import { Boton } from "@/components/premium/boton";

const ETIQUETAS: Record<TareaChat, string> = {
  responder: "Borrador con IA",
  revisar: "Revisar con IA",
  derivar: "Resumen con IA",
};

/**
 * Botón «con IA» del chat y de la ficha (19/12, rescate de codex/panel-conectado-preview): abre Jarvis
 * con un pedido ya escrito que se puede editar. No manda nada: el pedido queda en la entrada de Jarvis
 * hasta que el dueño lo envía, y le pide no enviar mensajes ni cambiar estados.
 */
export interface PropsAyudaChat {
  perfil: SlugPerfil;
  id: string;
  accion: TareaChat;
  /** Lo del hilo abierto. En la ficha no hay hilo y no viene. */
  estado?: { ventanaCerrada: boolean; ultimoMensajeId: string | null };
  /** Suma el texto al cuadro de escribir. Nunca lo manda. */
  alUsarTexto?: (texto: string) => void;
  /** Lleva al mensaje de una cita. */
  alIrAlMensaje?: (mensajeId: string) => void;
  /** Lleva al saludo con plantilla (ventana cerrada). */
  alVerSaludo?: () => void;
}

export function AyudaChat({ perfil, id, accion }: PropsAyudaChat) {
  const pedido = pedidoDeChat(perfil, id, accion);
  if (!pedido) return null;
  return (
    <Boton
      variante="secundario"
      tamano="sm"
      aria-haspopup="dialog"
      title="Abre Jarvis con un pedido que podés editar. Nada se le envía a la persona."
      onClick={() => abrirAsistente(pedido)}
    >
      {ETIQUETAS[accion]}
    </Boton>
  );
}
