"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useDialogo } from "@/components/ui/use-dialogo";

interface StatusSnapshot {
  campaign: {
    id: string;
    name: string;
    status: string;
    min_send_delay_seconds: number;
    max_send_delay_seconds: number;
    next_delay_seconds: number | null;
    batch_size: number;
    batch_pause_seconds: number;
    daily_send_limit: number | null;
    sent_in_batch: number;
    last_sent_at: string | null;
    batch_paused_until: string | null;
    started_at: string | null;
    finished_at: string | null;
    send_window_start_hour: number;
    send_window_end_hour: number;
  };
  counts: {
    total: number;
    pendiente: number;
    enviando?: number;
    revisar?: number;
    enviado: number;
    entregado: number;
    leido: number;
    respondio: number;
    fallo: number;
    opt_out: number;
    enviados_total: number;
  };
  lastSent: { full_name: string | null; phone: string | null; sent_at: string } | null;
  nextUp: { full_name: string | null; phone: string | null } | null;
  waitSeconds: number;
  waitReason:
    | "listo"
    | "esperando_intervalo"
    | "pausa_entre_lotes"
    | "limite_diario"
    | "fuera_de_horario"
    | "detenida"
    | "finalizada";
  resumesAt: string | null;
}

const WAIT_LABEL: Record<StatusSnapshot["waitReason"], string> = {
  // Esto NO es un error ni la campaña trabada: ya se cumplió el tiempo de
  // espera entre mensajes, pero el envío real lo hace el cron que revisa
  // cada campaña una vez por minuto (ver docs/SETUP.md §6.1) — así que puede
  // tardar hasta 60 segundos en pasar de acá a "Próximo mensaje en...". Es
  // normal verlo así un ratito en cada mensaje.
  listo: "Preparando el próximo envío (puede tardar hasta 1 minuto)...",
  esperando_intervalo: "Próximo mensaje en:",
  pausa_entre_lotes: "En pausa entre lotes. Se reanuda en:",
  limite_diario: "Límite diario de envíos alcanzado por hoy.",
  // Antes esto no existía: sin horario configurado, la campaña mandaba
  // mensajes a cualquier hora, incluida la madrugada.
  fuera_de_horario: "Fuera del horario de envío permitido. Se reanuda:",
  detenida: "La campaña no está en curso.",
  finalizada: "Campaña finalizada: no quedan destinatarios pendientes.",
};

function formatCountdown(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const m = Math.floor(s / 60);
  const rest = s % 60;
  return `${m}:${rest.toString().padStart(2, "0")}`;
}

function formatPhone(phone: string | null): string {
  return phone ?? "—";
}

// Se usa cuando la campaña está fuera del horario permitido de envío: en
// vez de una cuenta regresiva en mm:ss (que puede ser de varias horas y
// quedaría fea, ej. "540:00"), mostramos directamente el día y la hora en
// que se reanuda, siempre en hora Argentina sin importar la zona horaria
// del dispositivo que esté mirando la pantalla.
function formatResumeTime(iso: string): string {
  return new Date(iso).toLocaleString("es-AR", {
    timeZone: "America/Argentina/Buenos_Aires", hourCycle: "h23",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const POLL_MS = 4000;

export function CampaignLiveModal({
  campaignId,
  campaignName,
  open,
  onClose,
  perfil,
}: {
  perfil?: string;
  campaignId: string;
  campaignName: string;
  open: boolean;
  onClose: () => void;
}) {
  const [snapshot, setSnapshot] = useState<StatusSnapshot | null>(null);
  const [countdown, setCountdown] = useState(0);
  const [errored, setErrored] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const fetchSnapshotRef = useRef<() => void>(() => {});
  const dialogoRef = useDialogo<HTMLDivElement>(open, onClose);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;

    async function fetchSnapshot() {
      try {
        const res = await fetch(`/api/campaigns/${campaignId}/status${perfil ? `?perfil=${perfil}` : ""}`);
        if (!res.ok) throw new Error("status not ok");
        const data: StatusSnapshot = await res.json();
        if (cancelled) return;
        setSnapshot(data);
        setCountdown(data.waitSeconds);
        setErrored(false);
        setLastUpdatedAt(new Date());
      } catch {
        if (!cancelled) setErrored(true);
      }
    }
    fetchSnapshotRef.current = fetchSnapshot;

    function startPolling() {
      if (pollRef.current) clearInterval(pollRef.current);
      // 15/11: con la pestaña oculta no consulta (al volver, handleWake pide la novedad al toque).
      pollRef.current = setInterval(() => {
        if (document.visibilityState === "visible") fetchSnapshot();
      }, POLL_MS);
    }

    // Bug reportado: el panel se quedaba mostrando "69 enviados" aunque el
    // servidor ya hubiera llegado a 100. La causa es que este setInterval
    // corre en el navegador (o en la app del celular) y, cuando la pantalla
    // se bloquea o la pestaña pasa a segundo plano, el sistema operativo lo
    // pausa para ahorrar batería — durante ese tiempo el panel deja de
    // pedirle la novedad al servidor y se queda "congelado" en el último
    // dato que llegó a tener, aunque los envíos hayan seguido su curso
    // normalmente en el fondo. Al volver a primer plano refrescamos al
    // toque (en vez de esperar hasta 4 segundos, o los minutos que haya
    // estado en pausa) y reiniciamos el intervalo.
    function handleWake() {
      if (document.visibilityState === "visible") {
        fetchSnapshot();
        startPolling();
      }
    }

    fetchSnapshot();
    startPolling();
    document.addEventListener("visibilitychange", handleWake);
    window.addEventListener("focus", handleWake);

    return () => {
      cancelled = true;
      if (pollRef.current) clearInterval(pollRef.current);
      document.removeEventListener("visibilitychange", handleWake);
      window.removeEventListener("focus", handleWake);
    };
  }, [open, campaignId, perfil]);

  async function handleManualRefresh() {
    setRefreshing(true);
    await fetchSnapshotRef.current();
    setRefreshing(false);
  }

  // Cuenta regresiva local, segundo a segundo, entre cada refresco del
  // servidor (que es el que manda la posta cada POLL_MS).
  useEffect(() => {
    if (!open) return;
    tickRef.current = setInterval(() => {
      setCountdown((c) => (c > 0 ? c - 1 : 0));
    }, 1000);
    return () => {
      if (tickRef.current) clearInterval(tickRef.current);
    };
  }, [open]);

  // Solo estético: bloquea el scroll de fondo mientras el modal está
  // abierto, para que en el celular no queden dos cosas scrolleando a la
  // vez (la página de atrás y el modal) — eso es parte de lo que se veía
  // "corrompido" en pantallas chicas. No toca ningún dato ni lógica de
  // envío, solo un estilo del <body> que se deshace al cerrar.
  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  if (!open || typeof document === "undefined") return null;

  const s = snapshot;
  const progressPct = s && s.counts.total > 0 ? Math.round((s.counts.enviados_total / s.counts.total) * 100) : 0;
  const isWaitingCountdown = s?.waitReason === "esperando_intervalo" || s?.waitReason === "pausa_entre_lotes";

  // El diálogo se monta en el marco del panel (no en <body>): los tokens --e-* viven en
  // `.marco-panel` y fuera de él quedarían vacíos (caja transparente, texto ilegible).
  // Sin marco (no debería pasar), cae en <body> como antes.
  const destino = document.querySelector<HTMLElement>(".marco-panel") ?? document.body;
  const tema = document.querySelector("[data-tema]")?.getAttribute("data-tema") ?? undefined;

  return createPortal(
    <div
      data-portal-dialogo=""
      data-tema={tema}
      className="dialogo-velo fixed inset-0 z-[var(--z-dialogo)] flex items-center justify-center bg-black/50 p-3 sm:p-4"
      style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
      onClick={onClose}
    >
      <div
        ref={dialogoRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialogo-vivo-tipo dialogo-vivo-titulo"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="dialogo-caja flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-xl border border-[var(--e-borde)] bg-[var(--e-superficie)] [box-shadow:var(--e-sombra-alta)] outline-none"
      >
        {/* Header fijo: siempre visible arriba, aunque el contenido de abajo
            haga scroll en pantallas chicas — así los botones nunca quedan
            fuera de alcance. */}
        <div className="shrink-0 border-b border-[var(--e-borde)] bg-[var(--e-superficie)] px-4 py-3 backdrop-blur sm:px-6 sm:py-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p id="dialogo-vivo-tipo" className="text-xs font-medium uppercase tracking-wide text-[var(--e-texto-2)]">
                Seguimiento en vivo
              </p>
              <h2 id="dialogo-vivo-titulo" title={campaignName} className="truncate text-base font-semibold text-[var(--e-texto)] sm:text-lg">
                {campaignName}
              </h2>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={handleManualRefresh}
                disabled={refreshing}
                className="flex h-11 w-11 items-center justify-center rounded-full text-base text-[var(--e-texto-2)] transition-colors duration-150 ease-out motion-reduce:transition-none hover:bg-[var(--e-superficie-2)] hover:text-[var(--e-texto)] active:bg-[var(--e-superficie-3)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)] disabled:opacity-50"
                aria-label="Actualizar ahora"
                title="Actualizar ahora"
              >
                <span aria-hidden="true" className={refreshing ? "animate-spin motion-reduce:animate-none" : ""}>↻</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="flex h-11 w-11 items-center justify-center rounded-full text-base text-[var(--e-texto-2)] transition-colors duration-150 ease-out motion-reduce:transition-none hover:bg-[var(--e-superficie-2)] hover:text-[var(--e-texto)] active:bg-[var(--e-superficie-3)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]"
                aria-label="Cerrar el seguimiento en vivo"
              >
                <span aria-hidden="true">✕</span>
              </button>
            </div>
          </div>

          {lastUpdatedAt && (
            <p className="mt-1.5 text-xs leading-snug text-[var(--e-texto-3)]">
              Actualizado {lastUpdatedAt.toLocaleTimeString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hourCycle: "h23" })}
              {" · "}
              si bloqueás la pantalla o cambiás de app, tocá ↻ al volver.
            </p>
          )}
        </div>

        {/* Cuerpo con scroll propio, separado del header, para que en
            celulares con poca altura de pantalla el contenido no se corte
            ni empuje el diálogo fuera de la vista. */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5">
          {!s && !errored && <p className="py-8 text-center text-sm text-[var(--e-texto-3)]">Cargando...</p>}
          {errored && !s && (
            <div role="alert" className="py-8 text-center text-sm text-[var(--e-error)]">
              <p>No se pudo cargar el estado de la campaña. Tocá «Reintentar» o ↻ arriba.</p>
              <button
                type="button"
                onClick={() => fetchSnapshotRef.current()}
                className="mt-3 min-h-[44px] rounded-lg border border-[var(--e-control)] bg-[var(--e-superficie)] px-4 py-2 text-sm font-medium text-[var(--e-texto)]"
              >
                Reintentar
              </button>
            </div>
          )}
          {errored && s && (
            <p role="alert" className="mb-3 rounded-lg border border-[var(--e-aviso)] bg-[var(--e-superficie)] px-3 py-2 text-xs text-[var(--e-texto)]">
              No se pudo actualizar: los datos son de las{" "}
              {lastUpdatedAt ? lastUpdatedAt.toLocaleTimeString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hourCycle: "h23", hour: "2-digit", minute: "2-digit" }) : "últimas consultas"}. Tocá ↻ arriba para reintentar.
            </p>
          )}

          {s && (
            <div className="space-y-4">
              {/* Progreso general */}
              <div>
                <div className="mb-1 flex items-center justify-between text-xs text-[var(--e-texto-2)]">
                  <span>
                    {s.counts.enviados_total} / {s.counts.total} contactos
                  </span>
                  <span className="font-medium text-[var(--e-texto-2)]">{progressPct}%</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--e-superficie-3)]">
                  <div
                    className="h-full rounded-full bg-[var(--e-aro-fuerte)] transition-[width] duration-300 ease-out motion-reduce:transition-none"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>

              {/* Cuenta regresiva / estado del ritmo */}
              <div className="rounded-xl border border-[var(--e-borde)] bg-[var(--e-superficie-2)] px-4 py-3.5 text-center sm:py-4">
                <p className="flex items-center justify-center gap-1.5 text-xs text-[var(--e-texto-2)]">
                  {s.waitReason === "listo" && (
                    <span className="inline-block h-1.5 w-1.5 rounded-full bg-[var(--e-oro)]" />
                  )}
                  <span className="break-words">{WAIT_LABEL[s.waitReason]}</span>
                </p>
                {isWaitingCountdown && (
                  <p className="mt-1 text-2xl font-semibold tabular-nums text-[var(--e-texto)] sm:text-3xl">
                    {formatCountdown(countdown)}
                  </p>
                )}
                {s.waitReason === "fuera_de_horario" && (
                  <>
                    <p className="mt-1 text-xl font-semibold text-[var(--e-texto)] sm:text-2xl">
                      {s.resumesAt ? formatResumeTime(s.resumesAt) : "—"}
                    </p>
                    <p className="mt-0.5 text-xs text-[var(--e-texto-3)]">
                      Envía de lunes a sábado, de {s.campaign.send_window_start_hour} a {s.campaign.send_window_end_hour}hs
                      (Argentina) — fuera de ese horario y los domingos no manda nada.
                    </p>
                  </>
                )}
              </div>

              {/* Último enviado / próximo en la fila */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="min-w-0 rounded-xl border border-[var(--e-borde)] p-3">
                  <p className="mb-1 text-xs uppercase text-[var(--e-texto-3)]">Último enviado</p>
                  {s.lastSent ? (
                    <>
                      <p title={s.lastSent.full_name || "Sin nombre"} className="truncate text-sm font-medium text-[var(--e-texto)]">
                        {s.lastSent.full_name || "Sin nombre"}
                      </p>
                      <p title={formatPhone(s.lastSent.phone)} className="truncate text-xs text-[var(--e-texto-2)]">{formatPhone(s.lastSent.phone)}</p>
                      <p className="mt-1 text-xs text-[var(--e-texto-3)]">
                        {new Date(s.lastSent.sent_at).toLocaleTimeString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hourCycle: "h23" })}
                      </p>
                    </>
                  ) : (
                    <p className="text-xs text-[var(--e-texto-3)]">Todavía no se mandó ninguno.</p>
                  )}
                </div>
                <div className="min-w-0 rounded-xl border border-[var(--e-borde)] p-3">
                  <p className="mb-1 text-xs uppercase text-[var(--e-texto-3)]">Próximo en la fila</p>
                  {s.nextUp ? (
                    <>
                      <p title={s.nextUp.full_name || "Sin nombre"} className="truncate text-sm font-medium text-[var(--e-texto)]">
                        {s.nextUp.full_name || "Sin nombre"}
                      </p>
                      <p title={formatPhone(s.nextUp.phone)} className="truncate text-xs text-[var(--e-texto-2)]">{formatPhone(s.nextUp.phone)}</p>
                    </>
                  ) : (
                    <p className="text-xs text-[var(--e-texto-3)]">No quedan pendientes.</p>
                  )}
                </div>
              </div>

              {/* Desglose de estados */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {[
                  ["Pendientes", s.counts.pendiente, "text-[var(--e-texto-2)]"],
                  [
                    "Enviados",
                    s.counts.enviado + s.counts.entregado + s.counts.leido,
                    "text-[var(--e-info)]",
                  ],
                  ["Respondieron", s.counts.respondio, "text-[var(--e-ok)]"],
                  ["Fallidos", s.counts.fallo, "text-[var(--e-error)]"],
                  ["A revisar", s.counts.revisar ?? 0, "text-[var(--e-texto)]"],
                  ["En envío", s.counts.enviando ?? 0, "text-[var(--e-texto-2)]"],
                  ["Lote actual", `${s.campaign.sent_in_batch}/${s.campaign.batch_size}`, "text-[var(--e-texto-2)]"],
                  [
                    "Ritmo",
                    `${s.campaign.min_send_delay_seconds}-${s.campaign.max_send_delay_seconds}s`,
                    "text-[var(--e-texto-2)]",
                  ],
                ].map(([label, value, color]) => (
                  <div
                    key={label as string}
                    className="min-w-0 rounded-lg bg-[var(--e-superficie-2)] px-2 py-2.5 text-center"
                  >
                    <p title={String(label)} className="truncate text-xs uppercase text-[var(--e-texto-3)]">{label}</p>
                    <p title={String(value)} className={`truncate text-sm font-semibold ${color}`}>{value}</p>
                  </div>
                ))}
              </div>

              <p className="text-center text-xs leading-snug text-[var(--e-texto-3)]">
                Los envíos siguen solos en segundo plano aunque cierres esta ventana.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>,
    destino
  );
}
