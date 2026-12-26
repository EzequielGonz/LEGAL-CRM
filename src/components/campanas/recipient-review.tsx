"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { mensajeDeError } from "@/lib/errores-ui";

/**
 * Acciones sobre un destinatario "a revisar": volver a la cola o descartar.
 * Si no se sabe si Meta aceptó el envío anterior, volver a la cola pide una
 * confirmación expresa (podría llegarle dos veces).
 */
export function RecipientReview({
  campaignId,
  recipientId,
  uncertain,
  perfil,
}: {
  perfil?: string;
  campaignId: string;
  recipientId: string;
  uncertain: boolean;
}) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function act(accion: "reintentar" | "descartar") {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/campaigns/${campaignId}/destinatarios/${recipientId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accion, confirmar_incierto: confirm, perfil }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setMsg(data.error ?? "No se pudo. Probá de nuevo o revisá el destinatario en la ficha.");
      else router.refresh();
    } catch (e) {
      setMsg(mensajeDeError(e, "No se pudo. Probá de nuevo."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
      {uncertain && (
        <label className="flex items-center gap-1 text-[var(--e-texto)]">
          <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} />
          Entiendo que podría llegarle dos veces
        </label>
      )}
      <button
        type="button"
        disabled={busy || (uncertain && !confirm)}
        onClick={() => act("reintentar")}
        className="min-h-[44px] rounded border border-[var(--e-control)] px-3 py-0.5 font-medium text-[var(--e-texto-2)] hover:bg-[var(--e-superficie-2)] disabled:opacity-50"
      >
        Volver a la cola
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={() => act("descartar")}
        className="min-h-[44px] rounded border border-[var(--e-control)] px-3 py-0.5 font-medium text-[var(--e-texto-2)] hover:bg-[var(--e-superficie-2)] disabled:opacity-50"
      >
        Descartar
      </button>
      {msg && <span role="alert" className="text-[var(--e-error)]">{msg}</span>}
    </div>
  );
}
