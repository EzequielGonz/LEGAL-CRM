import "./materiales-chats.css";
import { Suspense } from "react";
import { ConversationList } from "@/components/inbox/conversation-list";
import type { SlugPerfil } from "@/lib/marca";
import { ID_CHAT_ABIERTO } from "./fila";

/**
 * El marco ocupa el alto que sobra, sin medidas fijas: solo mientras está en la pantalla, el contenido del panel
 * pasa a ser una columna del alto de la ventana (`:has(&)` alcanza a los contenedores de afuera). Antes cada
 * negocio descontaba una cuenta a mano: en una notebook entraba una fila y en el celular la barra de abajo tapaba
 * el lugar donde se escribe.
 */
const ALTO = [
  "min-h-[20rem] flex-1 lg:min-h-[26rem]",
  "[main:has(&)]:flex [main:has(&)]:flex-col [.lienzo-contenido:has(&)]:min-h-0 [.lienzo-contenido:has(&)]:flex-1",
  "lg:[.lienzo-contenido:has(&)]:pb-3 lg:[.lienzo-contenido:has(&)]:pt-2",
  // Debajo de 1024 px el panel no tiene alto propio, y abajo flota la barra de secciones (64 px y su aire).
  "max-lg:[.marco-panel:has(&)]:flex max-lg:[.marco-panel:has(&)]:h-dvh max-lg:[.marco-panel:has(&)]:min-h-0 max-lg:[.marco-panel:has(&)]:flex-col",
  // En la preview, la franja de prueba (`ALTO_FRANJA`, 24 px) ocupa su renglón arriba de todo.
  "max-lg:[body:has([data-entorno])_.marco-panel:has(&)]:h-[calc(100dvh-24px)]",
  "max-lg:[main:has(&)]:min-h-0 max-lg:[main:has(&)]:overflow-y-auto",
  "max-lg:[.lienzo-contenido:has(&)]:pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))] max-lg:[.lienzo-contenido:has(&)]:pt-2 max-lg:[.lienzo-contenido:has(&)>.pestanas-riel]:mb-2",
].join(" ");

/**
 * En el celular, con un chat abierto, todo el lugar es para el chat: se vuelve con «Volver a la lista». Las pestañas
 * y «Más opciones» no se ven (las opciones avanzadas siguen en la ficha completa).
 */
const CHAT_EN_CELULAR = [
  "max-md:[.lienzo-contenido:has(&_.cc-marco-chat)>.pestanas-riel]:hidden max-md:[.lienzo-contenido:has(&_.cc-marco-chat)>.mas-opciones]:hidden",
  "max-md:[.lienzo-contenido:has(&_.cc-marco-chat)]:pt-0",
].join(" ");

/** Chats de un negocio: la lista y, al lado, el chat. Es el mismo marco en los cuatro (25/12). */
export function MarcoChats({ perfil, children }: { perfil: SlugPerfil; children: React.ReactNode }) {
  return (
    <div className={`marco-inbox flex ${ALTO} ${CHAT_EN_CELULAR}`}>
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
