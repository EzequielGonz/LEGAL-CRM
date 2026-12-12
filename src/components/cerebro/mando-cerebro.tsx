"use client";

import { BarraMando } from "@/components/cerebro/barra-mando";

/**
 * La caja «Preguntale · Enseñale · Ordenale» del Cerebro funcional (11/12). Es la misma `BarraMando`
 * de siempre; este envoltorio solo existe porque la página es de servidor y la barra pide una función.
 * Mientras piensa marca la caja (data-pensando), sin animaciones que distraigan.
 */
export function MandoCerebro() {
  return (
    <div className="czf-mando" data-pensando="0" id="mando">
      <BarraMando
        alPensar={(p) => {
          document.getElementById("mando")?.setAttribute("data-pensando", p ? "1" : "0");
        }}
      />
    </div>
  );
}
