"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CampaignLiveModal } from "./campaign-live-modal";
import { motivoPausaLegible } from "@/lib/textos/pantalla";
import { mensajeDeError } from "@/lib/errores-ui";
import { useDialogo } from "@/components/ui/use-dialogo";
import { ResumenParaConfirmar, usePrevia } from "./antes-de-lanzar";

const ACTION_MESSAGE: Record<string, string> = {
  sent: "Primer mensaje enviado. El resto de los envíos van a seguir en segundo plano, solos, respetando el ritmo configurado — no hace falta dejar esta pantalla abierta.",
  finished: "No había destinatarios pendientes: la campaña ya está finalizada.",
  daily_limit_reached:
    "Se alcanzó el límite de envíos de hoy. La campaña sigue en curso: mañana retoma sola, dentro del horario de envío.",
  failed_send: "El primer intento de envío falló (revisá el detalle en la tabla de destinatarios). El sistema va a seguir intentando con los siguientes en segundo plano.",
  waiting_interval: "Campaña lanzada. Todavía no le tocaba enviar el primer mensaje según el ritmo configurado — va a salir solo en los próximos minutos.",
  batch_pause: "Campaña lanzada, está en pausa entre lotes en este momento — va a seguir sola cuando termine la pausa.",
  not_running: "La campaña no está activa.",
};

export function CampaignControls({
  campaignId,
  campaignName,
  status,
  perfil,
}: {
  campaignId: string;
  campaignName: string;
  status: string;
  /** 11/12: perfil de la página; el servidor comprueba que la campaña sea de ese perfil. */
  perfil?: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  // Un fallo (al lanzar o al pausar) se muestra aparte, con role="alert".
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showLive, setShowLive] = useState(false);
  const [prep, setPrep] = useState<{ ready: boolean; missing: string[]; pausa_general: boolean; pause_reason: string | null; aviso_spam?: string | null } | null>(null);
  const [pauseReason, setPauseReason] = useState("");
  const [askingPause, setAskingPause] = useState(false);
  // Lanzar o reanudar envía mensajes reales: siempre se confirma aparte (rediseño 17/10).
  const [confirmando, setConfirmando] = useState(false);
  // Si no se pudo revisar qué falta, se avisa y se ofrece reintentar (antes el botón quedaba apagado sin explicación).
  const [prepError, setPrepError] = useState(false);
  // 25/12 (CAMP-10): la confirmación muestra qué saldría, calculado al abrirla, y al lanzar se manda la huella de lo que se vio.
  const previa = usePrevia(campaignId, perfil, confirmando);
  const [listaCambio, setListaCambio] = useState(false);
  const dialogoRef = useDialogo<HTMLDivElement>(confirmando, cancelar);
  // Al cerrar la confirmación el foco no puede quedar al principio de la página: vuelve al botón o va al resultado.
  const lanzarRef = useRef<HTMLButtonElement>(null);
  const resultadoRef = useRef<HTMLParagraphElement>(null);
  const focoPendiente = useRef<"boton" | "resultado" | null>(null);
  function cancelar() {
    focoPendiente.current = "boton";
    setConfirmando(false);
  }
  // Va después de useDialogo y espera a que se cierre el seguimiento en vivo, que también mueve el foco.
  useEffect(() => {
    if (!focoPendiente.current || confirmando || loading || showLive) return;
    (focoPendiente.current === "boton" ? lanzarRef : resultadoRef).current?.focus();
    focoPendiente.current = null;
  }, [confirmando, loading, showLive]);

  // Qué falta para lanzar (configuración del perfil, línea, plantilla, pausa general).
  const loadPrep = useCallback(async () => {
    try {
      const res = await fetch(`/api/campaigns/${campaignId}/preparacion${perfil ? `?perfil=${perfil}` : ""}`, { cache: "no-store" });
      if (res.ok) {
        setPrep(await res.json());
        setPrepError(false);
      } else {
        setPrepError(true);
      }
    } catch {
      // sin datos: el servidor igual rechaza el lanzamiento si falta algo; se avisa para que se pueda reintentar
      setPrepError(true);
    }
  }, [campaignId, perfil]);
  useEffect(() => {
    loadPrep();
  }, [loadPrep, status]);

  async function launch() {
    if (previa.estado !== "listo") return;
    const huella = previa.datos.huella;
    focoPendiente.current = "resultado";
    setConfirmando(false);
    setListaCambio(false);
    setLoading(true);
    setMessage(null);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/campaigns/${campaignId}/launch`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ perfil, huella }) });
      const data = await res.json().catch(() => ({}));
      if (res.status === 409 && data.lista_cambio) {
        // Entre el cálculo y el clic cambió algo: se vuelve a calcular y a pedir la confirmación.
        setListaCambio(true);
        setConfirmando(true);
      } else if (!res.ok || data.error) {
        setErrorMsg(
          data.error
            ? `No se pudo lanzar y no se envió nada. Revisá que la campaña esté completa y probá de nuevo; si sigue igual, avisá al equipo técnico (detalle: ${data.error}).`
            : "No se pudo lanzar y no se envió nada. Probá de nuevo.",
        );
      } else {
        setMessage(ACTION_MESSAGE[data.action] ?? "Campaña lanzada.");
        // Al lanzar, abrimos directo el panel de seguimiento en vivo para que
        // se vea el progreso sin tener que buscarlo aparte.
        setShowLive(true);
      }
    } catch (e) {
      setErrorMsg(mensajeDeError(e, "No se pudo lanzar. Probá de nuevo."));
    } finally {
      setLoading(false);
      router.refresh();
    }
  }

  async function pause() {
    setLoading(true);
    setMessage(null);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/campaigns/${campaignId}/pause`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ motivo: pauseReason.trim() || undefined, perfil }),
      });
      if (!res.ok) {
        setErrorMsg("No se pudo pausar: la campaña puede seguir enviando. Probá de nuevo.");
      } else {
        setAskingPause(false);
        setPauseReason("");
        setMessage("Campaña pausada: no se va a enviar nada más hasta que la reactives.");
      }
    } catch {
      setErrorMsg("No se pudo pausar: la campaña puede seguir enviando. Probá de nuevo.");
    } finally {
      setLoading(false);
      router.refresh();
    }
  }

  // Mientras no se sabe si está lista, no se ofrece lanzar (el servidor igual lo rechazaría).
  const blocked = prep ? !prep.ready : true;

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {status === "en_curso" ? (
          askingPause ? (
            <span className="flex flex-wrap items-center gap-2">
              <input
                aria-label="Motivo de la pausa (opcional)"
                value={pauseReason}
                onChange={(e) => setPauseReason(e.target.value)}
                placeholder="Motivo de la pausa (opcional)"
                className="min-h-[44px] w-56 rounded-lg border border-[var(--e-control)] px-3 py-2 text-sm outline-none focus-gold"
              />
              <button
                onClick={pause}
                disabled={loading}
                className="pm-boton cc-control-aviso"
              >
                Confirmar pausa
              </button>
              <button
                type="button"
                onClick={() => {
                  setAskingPause(false);
                  setPauseReason("");
                }}
                disabled={loading}
                className="pm-boton pm-boton--secundario"
              >
                Cancelar
              </button>
            </span>
          ) : (
            <button
              onClick={() => setAskingPause(true)}
              disabled={loading}
              className="pm-boton cc-control-aviso"
            >
              Pausar campaña
            </button>
          )
        ) : (
          <button
            ref={lanzarRef}
            onClick={() => {
              setListaCambio(false);
              setConfirmando(true);
              // 26/12: la línea pudo frenarse por spam después de abrir la página.
              loadPrep();
            }}
            disabled={loading || blocked || confirmando}
            aria-describedby={blocked ? `campana-falta-${campaignId}` : undefined}
            className={confirmando ? "pm-boton pm-boton--secundario" : "pm-boton pm-boton--primario"}
          >
            {loading ? "Lanzando..." : status === "pausada" ? "Reanudar envíos…" : "Lanzar campaña…"}
          </button>
        )}
        {(status === "en_curso" || status === "pausada" || status === "finalizada") && (
          <button
            onClick={() => setShowLive(true)}
            className="pm-boton pm-boton--secundario"
          >
            Ver seguimiento en vivo
          </button>
        )}
      </div>
      {confirmando && (
        <div ref={dialogoRef} tabIndex={-1} role="alertdialog" aria-modal="true" aria-labelledby={`confirmar-${campaignId}`} className="cc-confirmacion mt-2 max-w-md rounded-lg border border-[var(--e-aviso)] bg-[var(--e-superficie)] p-3 text-sm text-[var(--e-texto)]">
          <p id={`confirmar-${campaignId}`} className="font-semibold">
            {status === "pausada" ? "¿Reanudar los envíos?" : "¿Lanzar la campaña?"}
          </p>
          <p className="mt-1">
            Empieza a enviar mensajes reales por WhatsApp a las personas de esta campaña, con el ritmo configurado. Lo que se
            envía no se puede deshacer; podés pausarla en cualquier momento.
          </p>
          {listaCambio && (
            <p role="alert" className="mt-2 font-semibold">La lista o la configuración cambió desde el cálculo. No se envió nada: revisá los números y confirmá de nuevo.</p>
          )}
          {prep?.aviso_spam && (
            <p role="alert" className="mt-2 font-semibold">{prep.aviso_spam}</p>
          )}
          <ResumenParaConfirmar previa={previa} />
          <div className="mt-2 flex flex-wrap gap-2">
            <button onClick={launch} disabled={loading || previa.estado !== "listo"} className="pm-boton pm-boton--primario" aria-busy={loading}>
              Sí, {status === "pausada" ? "reanudar" : "lanzar"} y enviar
            </button>
            <button onClick={cancelar} className="pm-boton pm-boton--secundario">
              Cancelar
            </button>
          </div>
        </div>
      )}
      {prep?.pause_reason && status === "pausada" && (
        <p className="mt-2 max-w-md text-sm text-[var(--e-texto-2)]">Motivo de la pausa: {motivoPausaLegible(prep.pause_reason)}.</p>
      )}
      {prep && blocked && status !== "en_curso" && status !== "finalizada" && (
        <div id={`campana-falta-${campaignId}`} className="mt-2 max-w-md rounded-lg border border-[var(--e-aviso)] bg-[var(--e-superficie)] p-2 text-sm text-[var(--e-texto)]">
          {prep?.pausa_general && <p>Pausa general de envíos activa (Configuración → Pausa general).</p>}
          {prep && prep.missing.length > 0 && (
            <>
              <p className="font-semibold">Falta antes de lanzar:</p>
              <ul className="list-disc pl-4">
                {prep.missing.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
      {prepError && !prep && status !== "en_curso" && status !== "finalizada" && (
        <div role="alert" className="mt-2 max-w-md rounded-lg border border-[var(--e-aviso)] bg-[var(--e-superficie)] p-2 text-sm text-[var(--e-texto)]">
          <p>No pudimos revisar qué falta para lanzar. Reintentá; si sigue igual, volvé a cargar la página.</p>
          <button type="button" onClick={loadPrep} className="mt-2 min-h-[44px] rounded-lg border border-[var(--e-control)] bg-[var(--e-superficie)] px-4 py-2 text-sm text-[var(--e-texto)]">
            Reintentar
          </button>
        </div>
      )}
      {errorMsg && <p ref={resultadoRef} tabIndex={-1} role="alert" className="mt-2 max-w-md rounded-lg bg-[var(--e-superficie)] px-3 py-2 text-sm font-medium text-[var(--e-error)]">{errorMsg}</p>}
      {message && <p ref={resultadoRef} tabIndex={-1} role="status" className="mt-2 max-w-md text-sm text-[var(--e-texto-2)]">{message}</p>}
      {status === "en_curso" && !message && (
        <p className="mt-2 max-w-md text-sm text-[var(--e-texto-2)]">
          En curso: el sistema va enviando los mensajes solo, en segundo plano, respetando el
          ritmo configurado. Se actualiza acá a medida que van saliendo.
        </p>
      )}

      <CampaignLiveModal
        perfil={perfil}
        campaignId={campaignId}
        campaignName={campaignName}
        open={showLive}
        onClose={() => setShowLive(false)}
      />
    </div>
  );
}
