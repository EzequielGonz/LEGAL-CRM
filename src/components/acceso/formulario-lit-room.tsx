"use client";

import type { IngresoPin } from "./usar-ingreso-pin";
import estilos from "./ingreso-pin.module.css";

const DIGITOS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

/** Controles del PIN sobre la escena: teclado en pantallas táctiles y «Ingresar» en su propia fila. */
export function TecladoLitRoom({ ingreso }: { ingreso: IngresoPin }) {
  const { pin, actualizarPin, cargando } = ingreso;

  function tecla(contenido: string, valor: string, nombre?: string) {
    return (
      <button
        key={contenido}
        type="button"
        className={estilos.tecla}
        aria-label={nombre}
        disabled={cargando}
        // El foco sigue en el campo del PIN al tocar los números.
        onPointerDown={(evento) => evento.preventDefault()}
        onClick={() => actualizarPin(valor)}
      >
        {contenido}
      </button>
    );
  }

  return (
    <div className={`${estilos.acciones} ${estilos.teclado}`} role="group" aria-label="Controles del PIN">
      {DIGITOS.map((digito) => tecla(digito, pin + digito))}
      {tecla("⌫", pin.slice(0, -1), "Borrar el último número")}
      {tecla("0", pin + "0")}
      <button type="submit" className={estilos.ingresar} data-ocupado={cargando || undefined} disabled={cargando}>
        Ingresar
      </button>
    </div>
  );
}
