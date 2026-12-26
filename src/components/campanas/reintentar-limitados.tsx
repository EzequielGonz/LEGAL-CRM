"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { mensajeDeError } from "@/lib/errores-ui";

/**
 * «Volver a la cola los limitados por Meta» (10/12, urgentes). Los destinatarios con 131049 no se dan por
 * perdidos: con la campaña pausada, una persona los vuelve a la cola en dos pasos (pedir y confirmar).
 * Nada sale desde acá: salen cuando se reanuda la campaña. No se borra nada.
 * 19/12: además vuelven solos a la cola a los 4 días del rechazo (hasta 2 veces por persona, ver
 * src/lib/envios/reintento-131049.ts); este botón queda para no esperar.
 */
export function ReintentarLimitados({ campaignId, cantidad, enCurso, perfil }: { campaignId: string; cantidad: number; enCurso: boolean; /** 11/12: perfil de la página (lo comprueba el servidor). */ perfil?: string }) {
  const router = useRouter();
  const [confirmar, setConfirmar] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);

  async function volverALaCola() {
    setOcupado(true);
    setAviso(null);
    try {
      const res = await fetch(`/api/campaigns/${campaignId}/reintentar-limitados`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ perfil }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAviso({ tipo: "error", texto: data.error ?? "No se pudo. Probá de nuevo." });
      } else {
        const texto =
          data.vueltos > 0
            ? `Listo: ${data.vueltos} ${data.vueltos === 1 ? "destinatario volvió" : "destinatarios volvieron"} a la cola.${data.quedan ? " Quedan más: volvé a tocar el botón." : ""} Salen cuando reanudes la campaña.`
            : "No había destinatarios para volver a la cola.";
        setAviso({ tipo: "ok", texto });
        setConfirmar(false);
        router.refresh();
      }
    } catch (e) {
      setAviso({ tipo: "error", texto: mensajeDeError(e, "No se pudo. Probá de nuevo.") });
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="mt-2 rounded-lg border border-[var(--e-borde)] bg-[var(--e-superficie-2)] p-3">
      <p className="text-[var(--e-texto-2)]">
        Meta limitó a {cantidad} {cantidad === 1 ? "destinatario" : "destinatarios"} (límite de mensajes de marketing por persona). No están perdidos: vuelven solos a la cola a los 4 días del rechazo, hasta 2 veces por persona. Si no querés esperar, podés volverlos ahora.
      </p>
      {enCurso ? (
        <p className="mt-1 text-xs font-medium text-[var(--e-texto)]">Pausá la campaña primero: si no, salen enseguida y Meta los vuelve a frenar.</p>
      ) : !confirmar ? (
        <button
          type="button"
          onClick={() => setConfirmar(true)}
          className="mt-2 rounded-lg border border-[var(--e-control)] bg-[var(--e-superficie)] min-h-[44px] px-4 py-2 text-sm font-medium text-[var(--e-texto)] hover:bg-[var(--e-superficie-3)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]"
        >
          Volver a la cola los limitados por Meta
        </button>
      ) : (
        <div className="mt-2 flex flex-wrap items-center gap-2" role="group" aria-label="Confirmar volver a la cola">
          <span className="text-sm text-[var(--e-texto-2)]">¿Seguro? Meta suele volver a limitar a quien recibió hace poco: lo automático espera 4 días.</span>
          <button
            type="button"
            disabled={ocupado}
            onClick={volverALaCola}
            className="rounded-lg bg-[var(--e-oro)] min-h-[44px] px-4 py-2 text-sm font-semibold text-[var(--e-tinta-oro)] hover:opacity-90 disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]"
          >
            {ocupado ? "Volviendo a la cola…" : "Sí, volver a la cola"}
          </button>
          <button
            type="button"
            disabled={ocupado}
            onClick={() => setConfirmar(false)}
            className="rounded-lg border border-[var(--e-control)] bg-[var(--e-superficie)] min-h-[44px] px-4 py-2 text-sm font-medium text-[var(--e-texto-2)] hover:bg-[var(--e-superficie-3)] disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]"
          >
            Cancelar
          </button>
        </div>
      )}
      {aviso && (
        <p role={aviso.tipo === "error" ? "alert" : "status"} className={`mt-2 text-sm ${aviso.tipo === "error" ? "text-[var(--e-error)]" : "text-[var(--e-ok)]"}`}>
          {aviso.texto}
        </p>
      )}
    </div>
  );
}
