"use client";

import { useId, useState } from "react";
import { OPCIONES_POSPONER, ROTULO_POSPONER, type OpcionPosponer } from "@/lib/recordatorios/reglas";

/**
 * Botones «Hecho» y «Posponer» de un recordatorio (05/12, plan B2). Llaman a la ruta del panel, que
 * comprueba la sesión y que el recordatorio sea del perfil. Al terminar avisan con `alTerminar`.
 */
export function AccionesRecordatorio({ id, perfil, texto, alTerminar }: { id: string; perfil: string; texto: string; alTerminar: (mensaje: string, nuevaFecha?: string) => void }) {
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [abierto, setAbierto] = useState(false);
  const idMenu = useId();

  const enviar = async (accion: "hecho" | "posponer", opcion?: OpcionPosponer) => {
    setEnviando(true);
    setError(null);
    try {
      const res = await fetch(`/api/recordatorios/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ perfil, accion, opcion }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error ?? "No se pudo guardar.");
      setAbierto(false);
      alTerminar(accion === "hecho" ? `Listo: «${texto}» quedó hecho.` : `Pospuesto: «${texto}».`, accion === "posponer" ? data?.recordatorio?.vence_at : undefined);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className="btn-gold-sm" disabled={enviando} onClick={() => enviar("hecho")}>
        Hecho<span className="sr-only">: {texto}</span>
      </button>
      <button type="button" className="btn-suave-sm" disabled={enviando} aria-expanded={abierto} aria-controls={idMenu} onClick={() => setAbierto((v) => !v)}>
        Posponer<span className="sr-only">: {texto}</span>
      </button>
      {abierto ? (
        <div id={idMenu} role="group" aria-label={`Posponer «${texto}»`} className="flex flex-wrap gap-2">
          {OPCIONES_POSPONER.map((o) => (
            <button key={o} type="button" className="btn-suave-sm" disabled={enviando} onClick={() => enviar("posponer", o)}>
              {ROTULO_POSPONER[o]}
            </button>
          ))}
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="w-full text-[13px] text-red-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}
