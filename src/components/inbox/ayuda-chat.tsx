"use client";

import { abrirAsistente } from "@/lib/asistente/eventos";
import { pedidoDeChat } from "@/lib/inbox/atencion";
import type { SlugPerfil } from "@/lib/marca";
import { Boton } from "@/components/premium/boton";

const etiquetas = {
  responder: "Borrador con IA",
  revisar: "Revisar con IA",
  derivar: "Resumen con IA",
};

export function AyudaChat({ perfil, id, accion }: { perfil: SlugPerfil; id: string; accion: keyof typeof etiquetas }) {
  const pedido = pedidoDeChat(perfil, id, accion);
  if (!pedido) return null;
  return (
    <Boton variante="secundario" aria-haspopup="dialog" title="Abre un pedido editable en Jarvis. Nada se envía al cliente." onClick={() => abrirAsistente(pedido)}>
      {etiquetas[accion]}
    </Boton>
  );
}
