"use client";

import { useModoTutorial, verRecorrido } from "@/components/ayuda/eventos";

/**
 * Interruptor del modo tutorial (B1). Es un `switch` para el lector de pantalla: dice si está prendido.
 * Al prenderlo arranca el recorrido de la pantalla en la que estás.
 *
 * 11/12 (revisión de Dirección): `alPrender` reemplaza el arranque inmediato. Lo usa «Más»: la hoja es un diálogo
 * modal que deja `inert` todo lo de afuera, incluida la tarjeta del recorrido; por eso primero se cierra la hoja y
 * recién después arranca el recorrido, con el foco libre. Al lado del interruptor se lee «Prendido» o «Apagado»:
 * el estado no depende solo de la posición de la bolita.
 */
export function InterruptorTutorial({ className, alPrender }: { className?: string; alPrender?: () => void }) {
  const [modo, cambiar] = useModoTutorial();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={modo}
      data-tutorial="interruptor"
      onClick={() => {
        const nuevo = !modo;
        cambiar(nuevo);
        if (nuevo) (alPrender ?? verRecorrido)();
      }}
      className={className ?? "flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-left text-xs font-medium"}
    >
      <span>Modo tutorial</span>
      <span className="ayuda-interruptor-grupo">
        <span aria-hidden="true" className="ayuda-interruptor-estado">
          {modo ? "Prendido" : "Apagado"}
        </span>
        <span aria-hidden="true" className="ayuda-interruptor" data-prendido={modo ? "1" : "0"} />
      </span>
    </button>
  );
}
