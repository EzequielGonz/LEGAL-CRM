"use client";

import { useEffect, useState, type Ref } from "react";
import { MarcaPanel } from "@/components/ui/marca-panel";
import { Paralaje } from "@/components/vivo/paralaje";
import { Cartel } from "@/components/vivo/cartel";
import { pinValido, type IngresoPin } from "./usar-ingreso-pin";

export function PinLoginForm({ configured, ingreso, campo }: {
  configured: boolean;
  ingreso: IngresoPin;
  campo: Ref<HTMLInputElement>;
}) {
  const { pin, actualizarPin, error, fallos, cargando, destino, enviar } = ingreso;
  const [sacudir, setSacudir] = useState(false);

  useEffect(() => {
    if (!fallos) return;
    setSacudir(true);
    const fin = window.setTimeout(() => setSacudir(false), 450);
    return () => window.clearTimeout(fin);
  }, [fallos]);

  return (
    <form
      onSubmit={enviar}
      className={`pin-tarjeta${sacudir ? " pin-sacudida" : ""}${destino ? " vv-saliendo" : ""}`}
      aria-busy={cargando}
    >
      {/* Vuelta 6: escena parallax en capas con el logo que se dibuja (trazo animado). */}
      <Paralaje compacta className="vv-ingreso-escena">
        <span className="vv-logo-trazo">
          <MarcaPanel animada />
          <svg className="vv-trazo" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
            <rect x="2" y="2" width="96" height="96" rx="24" pathLength={1} vectorEffect="non-scaling-stroke" />
          </svg>
        </span>
      </Paralaje>
      <div className="mb-6 flex flex-col items-center text-center">
        {/* 22/11: rótulo mono como /cerebro, arriba del título. */}
        <p className="pin-kicker mb-2">Acceso privado · 4 perfiles</p>
        <Cartel como="h1" tamano="l" texto="Panel [central]" retrasoMs={250} className="pin-titulo" />
        <p className="pin-bajada mt-1.5 text-sm">Ingresá el PIN del panel para entrar.</p>
      </div>

      {!configured ? (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          El PIN todavía no está configurado. Hay que cargar la variable privada{" "}
          <span className="font-mono">ACCESS_PIN</span> (8 números) en el servidor y volver a entrar.
        </p>
      ) : (
        <>
          <label htmlFor="pin" className="pin-etiqueta">
            PIN
          </label>
          <input
            ref={campo}
            id="pin"
            type="password"
            inputMode="numeric"
            autoComplete="current-password"
            pattern="\d{6}|\d{8}"
            maxLength={8}
            required
            autoFocus
            readOnly={cargando}
            value={pin}
            onChange={(e) => actualizarPin(e.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "pin-error" : undefined}
            className="pin-campo"
          />
          {error && (
            <p id="pin-error" role="alert" className="pin-error animate-fade-in">
              {error}
            </p>
          )}

          <button type="submit" disabled={cargando || !pinValido(pin)} className="btn-gold pin-boton w-full">
            {cargando ? (
              <>
                <span className="pin-spinner" aria-hidden="true" /> Ingresando...
              </>
            ) : (
              <>
                Ingresar <span className="flecha-desliza" aria-hidden="true">→</span>
              </>
            )}
          </button>
        </>
      )}
    </form>
  );
}
