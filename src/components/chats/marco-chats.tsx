import { Suspense } from "react";
import { ConversationList } from "@/components/inbox/conversation-list";
import type { SlugPerfil } from "@/lib/marca";
import { ID_CHAT_ABIERTO } from "./fila";

/**
 * Chats de un negocio: la lista y, al lado, el chat. Es el mismo marco en los cuatro (25/12).
 *
 * Desde 1024 px ocupa el alto que sobra debajo de las pestañas. Para eso, solo mientras el marco está en la
 * pantalla, el contenido del panel pasa a ser una columna del alto de la ventana (`:has(&)`). Antes cada negocio
 * descontaba una medida fija y en una notebook entraba una fila. Por debajo de 1024 px la página se desplaza
 * entera, así que ahí el alto sí es una cuenta: barra, pestañas y menú de abajo.
 */
export function MarcoChats({ perfil, children }: { perfil: SlugPerfil; children: React.ReactNode }) {
  return (
    <div className="marco-inbox flex h-[calc(100dvh-15rem)] min-h-[26rem] lg:h-auto lg:flex-1 lg:[main:has(&)]:flex lg:[main:has(&)]:flex-col lg:[.lienzo-contenido:has(&)]:min-h-0 lg:[.lienzo-contenido:has(&)]:flex-1 lg:[.lienzo-contenido:has(&)]:pb-3 lg:[.lienzo-contenido:has(&)]:pt-2">
      <h1 className="sr-only">Chats</h1>
      <Suspense fallback={null}>
        {/* Cambiar de negocio monta otra lista: ni filas ni filtros del anterior. */}
        <ConversationList key={perfil} perfil={perfil} />
      </Suspense>
      <div id={ID_CHAT_ABIERTO} tabIndex={-1} className="flex min-h-0 min-w-0 flex-1 flex-col focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--e-foco)]">
        {children}
      </div>
    </div>
  );
}

/** La columna de al lado sin ningún chat abierto. En el celular se ve solo la lista. */
export function SinChatAbierto() {
  return (
    <div className="hidden h-full flex-col items-center justify-center gap-1 p-6 text-center md:flex">
      <p className="text-lg font-semibold text-[var(--e-texto)]">Elegí una conversación</p>
      <p className="text-sm text-[var(--e-texto-2)]">Tocá una fila de la lista para ver los mensajes y responder.</p>
    </div>
  );
}
