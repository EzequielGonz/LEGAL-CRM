"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { textoDeFalloRecordatorio } from "@/lib/recordatorios/reglas";

/** Cierra como perdidos los descartes reconocidos en «Hoy». Pide confirmación en la misma pantalla. */
export function CerrarDescartes({ perfil, cantidad }: { perfil: string; cantidad: number }) {
  const router = useRouter();
  const [paso, setPaso] = useState<"inicio" | "confirmar" | "enviando">("inicio");
  const [mensaje, setMensaje] = useState<string | null>(null);
  const botonCerrar = useRef<HTMLButtonElement>(null);
  const botonConfirmar = useRef<HTMLButtonElement>(null);
  const movioFoco = useRef(false);

  // El botón que tenía el foco se desmonta al cambiar de paso: el foco pasa al que lo reemplaza (nunca al body).
  useEffect(() => {
    if (!movioFoco.current) return;
    if (paso === "confirmar") botonConfirmar.current?.focus();
    else if (paso === "inicio") botonCerrar.current?.focus();
  }, [paso]);

  async function cerrar() {
    setPaso("enviando");
    setMensaje(null);
    try {
      const res = await fetch("/api/hoy/descartar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ perfil }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMensaje(textoDeFalloRecordatorio(j?.error));
      } else {
        setMensaje(j.cerrados === 1 ? "Se cerró 1 como perdido." : `Se cerraron ${j.cerrados} como perdidos.`);
        router.refresh();
      }
    } catch {
      // Fallo de red («Failed to fetch»): texto fijo en español.
      setMensaje(textoDeFalloRecordatorio(undefined));
    }
    setPaso("inicio");
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {paso === "confirmar" ? (
        <>
          <span className="text-sm text-[var(--e-texto-2)]">Quedan como perdidos, con su motivo. No se borra nada.</span>
          <button type="button" ref={botonConfirmar} onClick={cerrar} className="btn-gold-sm tactil">
            Sí, cerrar {cantidad === 1 ? "1" : `los ${cantidad}`}
          </button>
          <button type="button" onClick={() => { movioFoco.current = true; setPaso("inicio"); }} className="btn-suave-sm tactil">
            Cancelar
          </button>
        </>
      ) : (
        <button type="button" ref={botonCerrar} disabled={paso === "enviando"} onClick={() => { movioFoco.current = true; setPaso("confirmar"); }} className="btn-suave-sm tactil">
          {paso === "enviando" ? "Cerrando…" : "Cerrar como perdidos"}
        </button>
      )}
      {mensaje ? (
        <span role="status" className="text-sm text-[var(--e-texto-2)]">
          {mensaje}
        </span>
      ) : null}
    </span>
  );
}
