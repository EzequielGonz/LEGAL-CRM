"use client";

import { useState } from "react";
import { ESTADO_AUDIO_TEXTO, detalleAudioLegible, type EstadoAudio } from "@/lib/audios/reglas";

export interface AudioEnTexto {
  audio_texto?: string | null;
  audio_texto_estado?: string | null;
  audio_texto_detalle?: string | null;
}

/**
 * Lo que dijo la persona en un audio, debajo del reproductor. Si todavía no
 * se pasó a texto, el botón lo hace en el momento: solo escribe el texto, no
 * le contesta ni le manda nada a la persona.
 */
export function AudioTexto({ messageId, audio, onCambio }: { messageId: string; audio: AudioEnTexto; onCambio: (a: AudioEnTexto) => void }) {
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const estado = (audio.audio_texto_estado ?? null) as EstadoAudio | null;
  const hecho = estado === "hecha" && !!audio.audio_texto;

  async function pasar() {
    setOcupado(true);
    setError(null);
    try {
      const res = await fetch(`/api/audios/${messageId}/texto`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const legible = detalleAudioLegible(data.error);
        setError(!legible ? "No se pudo pasar a texto. Probá de nuevo." : legible === data.error ? legible : `No se pudo pasar a texto: ${legible}.`);
        return;
      }
      onCambio({ audio_texto: data.texto ?? null, audio_texto_estado: data.estado ?? null, audio_texto_detalle: data.detalle ?? null });
    } catch {
      setError("No se pudo conectar. Probá de nuevo.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="mt-1.5 border-t border-[var(--e-borde)] pt-2">
      {hecho ? (
        <>
          <p className="text-xs font-semibold text-[var(--e-texto-2)]">{ESTADO_AUDIO_TEXTO.hecha}</p>
          <p className="mt-0.5 whitespace-pre-wrap text-sm text-[var(--e-texto)]">{audio.audio_texto}</p>
          {audio.audio_texto_detalle && <p className="mt-0.5 text-xs text-[var(--e-aviso)]">{detalleAudioLegible(audio.audio_texto_detalle)}</p>}
        </>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {estado && (
            <p className="text-xs text-[var(--e-texto-2)]">
              {ESTADO_AUDIO_TEXTO[estado] ?? "No se pasó a texto"}
              {audio.audio_texto_detalle ? `: ${detalleAudioLegible(audio.audio_texto_detalle)}` : ""}
            </p>
          )}
          <button
            type="button"
            onClick={pasar}
            disabled={ocupado}
            aria-busy={ocupado}
            className="pm-boton min-h-11 px-3 text-sm"
          >
            {ocupado ? "Pasando a texto…" : estado ? "Intentar de nuevo" : "Pasar a texto"}
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-1 text-xs text-[var(--e-error)]">
          {error}
        </p>
      )}
    </div>
  );
}
