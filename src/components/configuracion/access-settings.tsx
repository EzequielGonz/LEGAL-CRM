"use client";

import { clasesBoton } from "@/components/premium/boton";
import { useState } from "react";
import { fechaHoraAR } from "@/lib/fecha-ar";

const EVENT_LABEL: Record<string, string> = {
  ingreso: "Ingreso",
  ingreso_fallido: "PIN incorrecto",
  bloqueo_origen: "Pausa de 15 minutos para un origen",
  intento_bloqueado: "Intento durante la pausa",
  salida: "Cierre de sesión",
  cambio_pin: "Cambio de PIN",
  cambio_pin_fallido: "Cambio de PIN rechazado",
  recuperacion_pin: "Recuperación del PIN",
  pin_inicial: "PIN inicial cargado",
  cierre_todas_sesiones: "Cierre en los demás dispositivos",
  pausa_general: "Cambio en la pausa general",
};

export interface AccessEventRow {
  id: number;
  at: string;
  kind: string;
  device: string | null;
}

function PinInput(props: { value: string; onChange: (v: string) => void; placeholder: string }) {
  // 15/11: hasta 8 números (el código anterior de 6 sigue sirviendo como «actual»).
  return (
    <input
      aria-label={props.placeholder}
      autoComplete="off"
      type="password"
      inputMode="numeric"
      maxLength={8}
      value={props.value}
      onChange={(e) => props.onChange(e.target.value.replace(/\D/g, "").slice(0, 8))}
      placeholder={props.placeholder}
      className="w-36 rounded-lg border border-[var(--e-control)] px-3 py-2 text-center font-mono text-sm tracking-widest focus-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]"
    />
  );
}

export function AccessSettings({
  pinSource,
  pinUpdatedAt,
  events,
}: {
  pinSource: string | null;
  pinUpdatedAt: string | null;
  events: AccessEventRow[];
}) {
  const [actual, setActual] = useState("");
  const [nuevo, setNuevo] = useState("");
  const [confirmacion, setConfirmacion] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const [pinOtras, setPinOtras] = useState("");
  const [msgOtras, setMsgOtras] = useState<{ ok: boolean; text: string } | null>(null);

  async function cambiar() {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/acceso/pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ actual, nuevo, confirmacion }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setMsg({ ok: false, text: data.error ?? "No se pudo cambiar el PIN." });
      else {
        setMsg({ ok: true, text: "PIN cambiado. Las sesiones abiertas siguen abiertas." });
        setActual("");
        setNuevo("");
        setConfirmacion("");
      }
    } finally {
      setBusy(false);
    }
  }

  async function cerrarOtras() {
    setMsgOtras(null);
    const res = await fetch("/api/acceso/cerrar-otras", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pin: pinOtras }),
    });
    const data = await res.json().catch(() => ({}));
    setPinOtras("");
    setMsgOtras(
      res.ok
        ? { ok: true, text: "Listo: los demás dispositivos van a tener que ingresar de nuevo (puede tardar hasta 30 segundos)." }
        : { ok: false, text: data.error ?? "No se pudo." }
    );
  }

  return (
    <div className="space-y-5">
      <p className="text-xs text-[var(--e-texto-3)]">
        PIN general de 8 números (el anterior de 6 sigue sirviendo hasta que lo cambies). La sesión de cada dispositivo vence a los 7 días sin uso y, aunque se use, a los 30 días del ingreso.
        Después de 5 intentos desde un mismo dispositivo o red, ese origen espera 15 minutos; si hay 30 intentos fallidos en total, el ingreso se pausa 15 minutos para todos (no afecta a las sesiones abiertas).
        {pinUpdatedAt && (
          <>
            {" "}Último cambio: {fechaHoraAR(pinUpdatedAt)}
            {pinSource === "inicial" ? " (PIN inicial)" : pinSource === "recuperacion" ? " (recuperación)" : " (desde el panel)"}.
          </>
        )}
      </p>

      <div>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--e-texto-3)]">Cambiar el PIN</h3>
        <div className="flex flex-wrap items-center gap-2">
          <PinInput value={actual} onChange={setActual} placeholder="PIN actual" />
          <PinInput value={nuevo} onChange={setNuevo} placeholder="PIN nuevo" />
          <PinInput value={confirmacion} onChange={setConfirmacion} placeholder="Repetir nuevo" />
          <button
            type="button"
            onClick={cambiar}
            disabled={busy || (actual.length !== 6 && actual.length !== 8) || nuevo.length !== 8 || confirmacion.length !== 8}
            aria-busy={busy} className={clasesBoton("secundario")}
          >
            {busy ? "Guardando..." : "Cambiar PIN"}
          </button>
        </div>
        <p role="status" className={`mt-2 text-sm ${msg?.ok ? "text-green-700" : "font-medium text-[var(--e-error)]"}`}>{msg?.text ?? ""}</p>
        <p className="mt-2 text-xs text-[var(--e-texto-3)]">
          Si se olvida el PIN: cargar un valor nuevo en la variable privada ACCESS_PIN_RESET del servidor (se aplica una sola vez).
        </p>
      </div>

      <div>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--e-texto-3)]">Cerrar sesión en los demás dispositivos</h3>
        <div className="flex flex-wrap items-center gap-2">
          <PinInput value={pinOtras} onChange={setPinOtras} placeholder="PIN" />
          <button
            type="button"
            onClick={cerrarOtras}
            disabled={pinOtras.length !== 6 && pinOtras.length !== 8}
            className={clasesBoton("peligro")}
          >
            Cerrar en los demás
          </button>
        </div>
        <p role="status" className={`mt-2 text-sm ${msgOtras?.ok ? "text-green-700" : "font-medium text-[var(--e-error)]"}`}>{msgOtras?.text ?? ""}</p>
      </div>

      <div>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--e-texto-3)]">Últimos accesos</h3>
        {events.length === 0 ? (
          <p className="text-xs text-[var(--e-texto-3)]">Todavía no hay registros.</p>
        ) : (
          <ul className="divide-y divide-[var(--e-borde)] text-xs">
            {[...events].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()).map((e) => (
              <li key={e.id} className="flex justify-between gap-3 py-1.5">
                <span className="text-[var(--e-texto-2)]">{EVENT_LABEL[e.kind] ?? e.kind}</span>
                <span className="text-[var(--e-texto-3)]">
                  {e.device ? `${e.device} · ` : ""}
                  {fechaHoraAR(e.at, { hourCycle: "h23", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
