"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { pedirConfirmacion } from "@/components/ui/dialogo-confirmar";
import { mensajeDeError } from "@/lib/errores-ui";

/** Cancela una cita abierta desde la ficha. 25/12: pide confirmación (no se puede reabrir) y dice si no se pudo. */
export function CancelAppointmentButton({ appointmentId, cuando }: { appointmentId: string; cuando: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function cancel() {
    setError(null);
    const si = await pedirConfirmacion({
      titulo: "Cancelar la cita",
      texto: `La cita del ${cuando} queda cancelada y archivada. No se avisa a la persona y después no se puede reabrir: habría que agendar otra.`,
      confirmar: "Cancelar la cita",
      cancelar: "Volver",
      peligro: true,
    });
    if (!si) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/appointments/${appointmentId}/cancel`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "No se pudo cancelar la cita. Probá de nuevo.");
        // La cita cambió mientras tanto: la lista muestra cómo quedó.
        if (res.status === 409) router.refresh();
        return;
      }
      router.refresh();
    } catch (e) {
      setError(mensajeDeError(e, "No se pudo confirmar si se canceló. Probá de nuevo."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button type="button"
        onClick={cancel}
        disabled={loading}
        aria-label={`Cancelar la cita del ${cuando}`}
        className="text-xs font-medium text-red-500 hover:underline disabled:opacity-60"
      >
        {loading ? "Cancelando..." : "Cancelar"}
      </button>
      {error && <span role="alert" className="text-xs text-red-600">{error}</span>}
    </span>
  );
}
