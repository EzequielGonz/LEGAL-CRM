export const dynamic = "force-dynamic";

export default function ChatsIndexPage() {
  return (
    <div className="hidden h-full flex-col items-center justify-center gap-1 p-6 text-center md:flex">
      <p className="text-lg font-semibold text-[var(--e-texto)]">Elegí una conversación</p>
      <p className="text-sm text-[var(--e-texto-2)]">Tocá un chat de la lista de la izquierda para ver los mensajes y responder.</p>
    </div>
  );
}
