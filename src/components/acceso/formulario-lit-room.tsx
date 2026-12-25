"use client";

import type { Ref } from "react";
import type { IngresoPin } from "./usar-ingreso-pin";
import estilos from "./ingreso-pin.module.css";

const DIGITOS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

export function FormularioLitRoom({ ingreso, campo }: { ingreso: IngresoPin; campo: Ref<HTMLInputElement> }) {
  const { pin, actualizarPin, error, cargando, enviar } = ingreso;

  return (
    <main aria-labelledby="lit-room-titulo">
      <h1 id="lit-room-titulo" className="sr-only">Panel central</h1>
      <form onSubmit={enviar} noValidate aria-busy={cargando}>
        <label htmlFor="lit-room-pin" className="sr-only">PIN</label>
        <input
          ref={campo}
          id="lit-room-pin"
          className={estilos.campo}
          type="password"
          inputMode="numeric"
          autoComplete="current-password"
          maxLength={8}
          required
          autoFocus
          readOnly={cargando}
          value={pin}
          onChange={(evento) => actualizarPin(evento.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby="lit-room-ayuda lit-room-error"
        />
        <p id="lit-room-ayuda" className="sr-only">Ingresá 6 u 8 números y presioná Enter.</p>
        <p id="lit-room-error" role="alert" className="sr-only">{error}</p>
        <p role="status" className="sr-only">{cargando ? "Ingresando…" : ""}</p>
        <div className={estilos.acciones} role="group" aria-label="Controles del PIN">
          {DIGITOS.map((digito) => (
            <button
              key={digito}
              type="button"
              className={estilos.tecla}
              disabled={cargando}
              onPointerDown={(evento) => evento.preventDefault()}
              onClick={() => actualizarPin(pin + digito)}
            >
              {digito}
            </button>
          ))}
          <button
            type="button"
            className={estilos.tecla}
            aria-label="Borrar el último número"
            disabled={cargando}
            onPointerDown={(evento) => evento.preventDefault()}
            onClick={() => actualizarPin(pin.slice(0, -1))}
          >
            ⌫
          </button>
          <button
            type="button"
            className={estilos.tecla}
            disabled={cargando}
            onPointerDown={(evento) => evento.preventDefault()}
            onClick={() => actualizarPin(pin + "0")}
          >
            0
          </button>
          <button type="submit" className={estilos.ingresar} disabled={cargando}>
            Ingresar
          </button>
        </div>
      </form>
    </main>
  );
}
