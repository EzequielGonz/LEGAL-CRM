"use client";

import { useModoTutorial, verRecorrido } from "@/components/ayuda/eventos";

/**
 * Interruptor del modo tutorial (B1). Es un `switch` para el lector de pantalla: dice si está prendido.
 * Al prenderlo arranca el recorrido de la pantalla en la que estás.
 */
export function InterruptorTutorial({ className }: { className?: string }) {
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
        if (nuevo) verRecorrido();
      }}
      className={className ?? "flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-left text-xs font-medium"}
    >
      <span>Modo tutorial</span>
      <span aria-hidden="true" className="ayuda-interruptor" data-prendido={modo ? "1" : "0"} />
    </button>
  );
}
