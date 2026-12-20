"use client";

import { useId, useRef, useState } from "react";
import { MENSAJE_MOTIVO, textoDeFalloRecordatorio, MOTIVO_MAX, MOTIVO_MIN, OPCIONES_POSPONER, ROTULO_POSPONER, type OpcionPosponer } from "@/lib/recordatorios/reglas";

/**
 * Botones «Hecho», «Posponer» y «Archivar» de un recordatorio (05/12, plan B2). Llaman a la ruta del panel, que
 * comprueba la sesión y que el recordatorio sea del perfil. Al terminar avisan con `alTerminar`.
 * 06/12 (revisión): «Archivar» pide el motivo (nada se borra) y `aria-controls` se pone solo con el panel abierto.
 */
export function AccionesRecordatorio({ id, perfil, texto, alTerminar }: { id: string; perfil: string; texto: string; alTerminar: (mensaje: string, nuevaFecha?: string) => void }) {
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [abierto, setAbierto] = useState<null | "posponer" | "archivar">(null);
  const [motivo, setMotivo] = useState("");
  const idMenu = useId();
  const idMotivo = useId();
  const campoMotivo = useRef<HTMLInputElement>(null);

  const enviar = async (accion: "hecho" | "posponer" | "archivar", opcion?: OpcionPosponer) => {
    if (accion === "archivar" && motivo.trim().length < MOTIVO_MIN) {
      setError(MENSAJE_MOTIVO);
      campoMotivo.current?.focus();
      return;
    }
    setEnviando(true);
    setError(null);
    try {
      const res = await fetch(`/api/recordatorios/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ perfil, accion, opcion, motivo: accion === "archivar" ? motivo.trim() : undefined }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(textoDeFalloRecordatorio(data?.error));
      setAbierto(null);
      setMotivo("");
      alTerminar(
        accion === "hecho" ? `Listo: «${texto}» quedó hecho.` : accion === "archivar" ? `Archivado: «${texto}». Queda guardado con su motivo; no se borró.` : `Pospuesto: «${texto}».`,
        accion === "posponer" ? data?.recordatorio?.vence_at : undefined
      );
    } catch (e) {
      // Un fallo de red trae textos en inglés («Failed to fetch»): el texto pasa siempre por la regla pura.
      setError(textoDelError(e));
    } finally {
      setEnviando(false);
    }
  };

  const alternar = (que: "posponer" | "archivar") => {
    setError(null);
    setAbierto((v) => (v === que ? null : que));
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className="btn-gold-sm tactil" disabled={enviando} onClick={() => enviar("hecho")}>
        Hecho<span className="sr-only">: {texto}</span>
      </button>
      <button type="button" className="btn-suave-sm tactil" disabled={enviando} aria-expanded={abierto === "posponer"} aria-controls={abierto === "posponer" ? idMenu : undefined} onClick={() => alternar("posponer")}>
        Posponer<span className="sr-only">: {texto}</span>
      </button>
      <button type="button" className="btn-suave-sm tactil" disabled={enviando} aria-expanded={abierto === "archivar"} aria-controls={abierto === "archivar" ? idMenu : undefined} onClick={() => alternar("archivar")}>
        Archivar<span className="sr-only">: {texto}</span>
      </button>
      {abierto === "posponer" ? (
        <div id={idMenu} role="group" aria-label={`Posponer «${texto}»`} className="flex flex-wrap gap-2">
          {OPCIONES_POSPONER.map((o) => (
            <button key={o} type="button" className="btn-suave-sm tactil" disabled={enviando} onClick={() => enviar("posponer", o)}>
              {ROTULO_POSPONER[o]}
            </button>
          ))}
        </div>
      ) : null}
      {abierto === "archivar" ? (
        <form
          id={idMenu}
          aria-label={`Archivar «${texto}»`}
          className="flex w-full flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void enviar("archivar");
          }}
        >
          <label htmlFor={idMotivo} className="text-sm text-slate-700">
            ¿Por qué lo archivás?
          </label>
          <input
            id={idMotivo}
            ref={campoMotivo}
            autoFocus
            type="text"
            value={motivo}
            maxLength={MOTIVO_MAX}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Ej.: ya lo llamé por teléfono"
            className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-950"
          />
          <button type="submit" className="btn-gold-sm tactil" disabled={enviando}>
            {enviando ? "Archivando…" : "Archivar"}
          </button>
          <button type="button" className="btn-suave-sm tactil" disabled={enviando} onClick={() => setAbierto(null)}>
            Cancelar
          </button>
        </form>
      ) : null}
      {error ? (
        <p role="alert" className="w-full text-sm text-red-700">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** El error ya viene armado por `textoDeFalloRecordatorio` si lo lanzamos nosotros; si vino de la red, texto fijo. */
function textoDelError(e: unknown): string {
  const m = e instanceof Error ? e.message : "";
  return m.includes("No se cambió nada") ? m : textoDeFalloRecordatorio(undefined);
}
