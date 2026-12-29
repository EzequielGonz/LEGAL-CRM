"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/**
 * «El bot entiende los audios» de un perfil (13/11). Encendido: cuando una
 * persona manda un audio, se pasa a texto y el bot le contesta a lo que
 * dijo. Apagado: el bot le pide que lo escriba, como antes.
 */
export function AudiosControl({ perfil, encendido }: { perfil: string; encendido: boolean }) {
  const router = useRouter();
  const [activo, setActivo] = useState(encendido);
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null);

  async function cambiar() {
    const nuevo = !activo;
    setOcupado(true);
    setMsg(null);
    try {
      const res = await fetch("/api/audios/ajuste", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ perfil, encendido: nuevo }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMsg({ ok: false, texto: data.error ?? "No se pudo cambiar. Probá de nuevo." });
        return;
      }
      setActivo(nuevo);
      setMsg({ ok: true, texto: nuevo ? "Encendido: los audios que lleguen se pasan a texto." : "Apagado: el bot vuelve a pedir que lo escriban." });
      router.refresh();
    } catch {
      setMsg({ ok: false, texto: "Sin conexión: no se cambió nada." });
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="space-y-2 text-sm">
      <p className="text-[var(--e-texto-2)]">
        Cuando una persona manda un audio, el sistema lo pasa a texto y el bot le contesta a lo que dijo. El texto queda escrito debajo del audio en el chat. Si un audio dura más de 5 minutos o no se
        entiende, el bot le pide que lo escriba.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          role="switch"
          aria-checked={activo}
          onClick={cambiar}
          disabled={ocupado}
          className={`tactil rounded-lg px-4 text-sm font-medium disabled:opacity-60 ${activo ? "border border-[var(--e-control)] bg-[var(--e-superficie)] text-[var(--e-texto)]" : "bg-[var(--e-oro)] text-[var(--e-tinta-oro)]"}`}
        >
          {ocupado ? "Guardando…" : activo ? "Apagar" : "Encender"}
        </button>
        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${activo ? "bg-[var(--e-superficie-2)] text-[var(--e-ok)]" : "bg-[var(--e-superficie-2)] text-[var(--e-texto-2)]"}`}>{activo ? "Encendido" : "Apagado"}</span>
        <p role="status" aria-live="polite" className={msg ? (msg.ok ? "text-[var(--e-ok)]" : "font-medium text-[var(--e-error)]") : "sr-only"}>
          {msg?.texto ?? ""}
        </p>
      </div>
      <p className="text-xs text-[var(--e-texto-3)]">Esto no enciende el bot ni levanta la pausa general: el bot sigue contestando solo donde ya contesta.</p>
    </div>
  );
}
