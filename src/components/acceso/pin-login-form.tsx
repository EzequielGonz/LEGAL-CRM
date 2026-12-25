"use client";

import { useEffect, useState, type Ref } from "react";
import { MarcaPanel } from "@/components/ui/marca-panel";
import { Paralaje } from "@/components/vivo/paralaje";
import { Cartel } from "@/components/vivo/cartel";
import { TecladoLitRoom } from "./formulario-lit-room";
import { pinValido, type IngresoPin } from "./usar-ingreso-pin";
import estilos from "./ingreso-pin.module.css";

/**
 * Formulario único del PIN. En la versión ligera es la tarjeta completa; `enEscena`, el campo queda invisible
 * y el monitor muestra los puntos y los avisos. El <input> es el mismo en los dos casos: al terminar de cargar
 * la escena (o si se cae) no se pierden los dígitos ni el foco.
 */
export function PinLoginForm({ configured, ingreso, campo, enEscena = false }: {
  configured: boolean;
  ingreso: IngresoPin;
  campo: Ref<HTMLInputElement>;
  enEscena?: boolean;
}) {
  const { pin, actualizarPin, error, fallos, cargando, enviar } = ingreso;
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
      noValidate
      className={enEscena ? undefined : `pin-tarjeta${sacudir ? " pin-sacudida" : ""}`}
      aria-busy={cargando}
    >
      {/* Vuelta 6: escena parallax en capas con el logo que se dibuja (trazo animado). */}
      {!enEscena && (
        <Paralaje compacta className="vv-ingreso-escena">
          <span className="vv-logo-trazo">
            <MarcaPanel animada />
            <svg className="vv-trazo" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
              <rect x="2" y="2" width="96" height="96" rx="24" pathLength={1} vectorEffect="non-scaling-stroke" />
            </svg>
          </span>
        </Paralaje>
      )}
      {enEscena ? (
        <h1 className="sr-only">Panel central</h1>
      ) : (
        <div className="mb-6 flex flex-col items-center text-center">
          {/* 22/11: rótulo mono como /cerebro, arriba del título. */}
          <p className="pin-kicker mb-2">Acceso privado · 4 perfiles</p>
          <Cartel como="h1" tamano="l" texto="Panel [central]" retrasoMs={250} className="pin-titulo" />
          <p className="pin-bajada mt-1.5 text-sm">Ingresá el PIN del panel para entrar.</p>
        </div>
      )}

      {!configured ? (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          El PIN todavía no está configurado. Hay que cargar la variable privada{" "}
          <span className="font-mono">ACCESS_PIN</span> (8 números) en el servidor y volver a entrar.
        </p>
      ) : (
        <>
          <label htmlFor="pin" className={enEscena ? "sr-only" : "pin-etiqueta"}>
            PIN
          </label>
          <input
            ref={campo}
            id="pin"
            type="password"
            // La escena trae su teclado: el del celular taparía el monitor.
            inputMode={enEscena ? "none" : "numeric"}
            autoComplete="current-password"
            maxLength={8}
            required
            autoFocus
            readOnly={cargando}
            value={pin}
            onChange={(e) => actualizarPin(e.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby="pin-ayuda pin-error"
            className={enEscena ? estilos.campo : "pin-campo"}
          />
          {/* Lugar reservado: el aviso reemplaza a la ayuda y el botón no se corre. */}
          <div className={enEscena ? "sr-only" : estilos.avisos}>
            <p id="pin-ayuda" className={error ? "sr-only" : undefined}>Son 6 u 8 números.</p>
            <p id="pin-error" role="alert" className={error ? "pin-error" : undefined}>{error}</p>
          </div>
          <p role="status" className="sr-only">{cargando ? "Ingresando…" : ""}</p>

          {enEscena ? (
            <TecladoLitRoom ingreso={ingreso} />
          ) : (
            <button type="submit" disabled={cargando || !pinValido(pin)} data-ocupado={cargando || undefined} className="btn-gold pin-boton w-full">
              Ingresar
              {cargando && <span className="pin-spinner" aria-hidden="true" />}
            </button>
          )}
        </>
      )}
    </form>
  );
}
