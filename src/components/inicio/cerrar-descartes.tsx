"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { Boton, clasesBoton } from "@/components/premium/boton";
import { Icono } from "@/components/ui/icono-seccion";
import { textoDeFalloRecordatorio } from "@/lib/recordatorios/reglas";
import { avisoDescartar, leerResultadoDescartar, type AvisoDescartar } from "@/lib/hoy/descartar-resultado";

/** Color e ícono de cada resultado: nunca solo por color (guía §8). */
const ESTILO: Record<AvisoDescartar["tono"], { icono: string; color: string }> = {
  ok: { icono: "check", color: "text-[var(--e-ok)]" },
  nada: { icono: "check", color: "text-[var(--e-texto-3)]" },
  parcial: { icono: "alerta", color: "text-[var(--e-aviso)]" },
  error: { icono: "alerta", color: "text-[var(--e-error)]" },
};

/**
 * Cierra como perdidos los descartes reconocidos en «Hoy». Pide confirmación en la misma pantalla.
 * 21/12 (ola 3): dice cuántos se cerraron y cuántos fallaron por separado; las dos zonas de aviso (`status` y
 * `alert`) están siempre en la página, así el lector de pantalla anuncia el texto apenas cambia. Esc cancela.
 */
export function CerrarDescartes({ perfil, cantidad }: { perfil: string; cantidad: number }) {
  const router = useRouter();
  const [paso, setPaso] = useState<"inicio" | "confirmar" | "enviando">("inicio");
  const [aviso, setAviso] = useState<AvisoDescartar | null>(null);
  const botonCerrar = useRef<HTMLButtonElement>(null);
  const botonConfirmar = useRef<HTMLButtonElement>(null);
  const movioFoco = useRef(false);

  // El botón que tenía el foco se desmonta al cambiar de paso: el foco pasa al que lo reemplaza (nunca al body).
  useEffect(() => {
    if (!movioFoco.current) return;
    if (paso === "confirmar") botonConfirmar.current?.focus();
    else if (paso === "inicio") botonCerrar.current?.focus();
  }, [paso]);

  function cancelar() {
    movioFoco.current = true;
    setPaso("inicio");
  }

  async function cerrar() {
    movioFoco.current = true;
    setPaso("enviando");
    setAviso(null);
    try {
      const res = await fetch("/api/hoy/descartar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ perfil }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAviso({ tono: "error", texto: textoDeFalloRecordatorio(j?.error) });
      } else {
        const resultado = leerResultadoDescartar(j);
        setAviso(avisoDescartar(resultado));
        // Si se cerró alguno, la lista y las cifras se vuelven a leer.
        if (resultado.cerrados > 0) router.refresh();
      }
    } catch {
      // Fallo de red («Failed to fetch»): texto fijo en español.
      setAviso({ tono: "error", texto: textoDeFalloRecordatorio(undefined) });
    }
    setPaso("inicio");
  }

  function alTeclear(e: KeyboardEvent<HTMLSpanElement>) {
    if (e.key === "Escape" && paso === "confirmar") {
      e.stopPropagation();
      cancelar();
    }
  }

  const esError = aviso?.tono === "error" || aviso?.tono === "parcial";
  const estilo = aviso ? ESTILO[aviso.tono] : null;
  const linea = aviso ? (
    <span className="inline-flex min-h-[44px] items-center gap-2 text-sm text-[var(--e-texto-2)]">
      <span className={`shrink-0 ${estilo!.color}`}>
        <Icono nombre={estilo!.icono} className="h-4 w-4" />
      </span>
      <span className="min-w-0 break-words">{aviso.texto}</span>
    </span>
  ) : null;

  return (
    <span className="inline-flex flex-wrap items-center gap-2" onKeyDown={alTeclear}>
      {paso === "confirmar" ? (
        <>
          <span className="text-sm text-[var(--e-texto-2)]" id={`descartes-${perfil}-aviso`}>
            Quedan como perdidos, con su motivo. No se borra nada.
          </span>
          {/* Elemento nativo con las clases de Boton: necesita la referencia para recibir el foco. */}
          <button type="button" ref={botonConfirmar} onClick={cerrar} aria-describedby={`descartes-${perfil}-aviso`} className={clasesBoton("peligro", "sm")}>
            Sí, cerrar {cantidad === 1 ? "1" : `los ${cantidad}`}
          </button>
          <Boton variante="fantasma" tamano="sm" onClick={cancelar} title="También con Esc">
            Cancelar
          </Boton>
        </>
      ) : (
        <button
          type="button"
          ref={botonCerrar}
          disabled={paso === "enviando"}
          aria-busy={paso === "enviando" || undefined}
          onClick={() => { movioFoco.current = true; setPaso("confirmar"); }}
          className={clasesBoton("secundario", "sm")}
        >
          {paso === "enviando" ? "Cerrando…" : "Cerrar como perdidos"}
        </button>
      )}
      {/* Siempre montadas (vacías hasta que hay algo que decir): así el aviso se anuncia de verdad. */}
      <span role="status" aria-live="polite" aria-atomic="true" className="contents">
        {aviso && !esError ? linea : null}
      </span>
      <span role="alert" aria-live="assertive" aria-atomic="true" className="contents">
        {aviso && esError ? linea : null}
      </span>
    </span>
  );
}
