"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { SaludoEnElChat } from "@/components/chat/saludo-en-el-chat";
import { clasesBoton } from "@/components/premium/boton";
import "@/components/chat/reabrir.css";

/**
 * «Reabrir con plantilla» (05/12 · plan 27/11, A8): el botón de la ficha. Abre un diálogo con lo mismo que el chat tiene
 * a la vista cuando la ventana de 24 h está cerrada (`SaludoEnElChat`): vista previa, otras plantillas y quién sigue.
 * Diálogo nativo: foco atrapado, Escape cierra y el foco vuelve al botón.
 */
export function ReabrirConPlantilla({
  conversationId,
  perfil = null,
  variante = "chat",
  onEnviado,
}: {
  conversationId: string;
  /** El negocio del chat. Sin él, el servidor no comprueba de cuál es (como hasta ahora). */
  perfil?: string | null;
  /** «chat»: botón principal en el compositor. «ficha»: botón de la ficha. */
  variante?: "chat" | "ficha";
  /**
   * Después de enviar (sin esto, la ficha se refresca). Con `incierto` hay que leer cómo quedó el chat: no se sabe si
   * salió, o salió y lo sigue el asistente.
   */
  onEnviado?: (texto: string, info?: { incierto: boolean }) => void;
}) {
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const [abierto, setAbierto] = useState(false);
  const tituloId = `rp-titulo-${conversationId}`;

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (abierto && !d.open) d.showModal();
    if (!abierto && d.open) d.close();
  }, [abierto]);

  return (
    <>
      <button type="button" onClick={() => setAbierto(true)} className={`rp-boton ${clasesBoton(variante === "chat" ? "primario" : "secundario", "sm")}`} aria-haspopup="dialog">
        Reabrir con plantilla
      </button>
      <dialog
        ref={ref}
        className="rp-dialogo"
        aria-labelledby={tituloId}
        onClose={() => setAbierto(false)}
        onClick={(e) => {
          if (e.target === ref.current) setAbierto(false);
        }}
      >
        {abierto ? (
          <div className="rp-cuerpo">
            <h2 id={tituloId} className="rp-titulo">
              Reabrir con plantilla
            </h2>
            <SaludoEnElChat
              conversationId={conversationId}
              perfil={perfil}
              alEnviar={({ quienSigue, incierto }) => {
                if (onEnviado) onEnviado("", { incierto: incierto || quienSigue === "asistente" });
                else router.refresh();
              }}
            />
            <div className="rp-acciones">
              <button type="button" onClick={() => setAbierto(false)} className={`rp-boton ${clasesBoton("fantasma")}`}>
                Cerrar
              </button>
            </div>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
