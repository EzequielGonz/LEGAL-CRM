"use client";
/**
 * Uso de Claude (11/12, ORDENES 20): gasto de API del panel contra el tope del
 * mes, costo de la organización (si hay clave de administración) y enlace al uso
 * del plan Max. Va en /claude, en el lugar donde antes estaba solo el gasto.
 * No rompe si algo falla: lo dice en una línea.
 */
import { useEffect, useState } from "react";
import { usdCorto } from "@/lib/claude/precios";
import { armarCifrasGasto, NOTA_USO_PLAN_MAX, textoCostoOrganizacion, URL_USO_PLAN_MAX, type UsoOrganizacion } from "@/lib/claude/uso";

export interface PresupuestoUso {
  mensualUsd: number;
  mesUsd: number;
  porcentajeMes?: number;
  estado?: string;
  bloquea: boolean;
  motivo: string;
  medido: boolean;
}

interface Respuesta {
  presupuesto: PresupuestoUso | null;
  organizacion: UsoOrganizacion | null;
}

export function UsoClaude({ presupuesto }: { presupuesto?: PresupuestoUso | null }) {
  const [datos, setDatos] = useState<Respuesta | null>(null);
  const [fallo, setFallo] = useState(false);

  useEffect(() => {
    const ctl = new AbortController();
    fetch("/api/claude/uso", { cache: "no-store", signal: ctl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: Respuesta) => setDatos(d))
      .catch((e) => {
        if ((e as Error).name !== "AbortError") setFallo(true);
      });
    return () => ctl.abort();
  }, []);

  const p = presupuesto ?? datos?.presupuesto ?? null;
  const cifras = p && p.medido ? armarCifrasGasto({ mesUsd: p.mesUsd, mensualUsd: p.mensualUsd, medido: p.medido }) : null;
  const org = datos?.organizacion ?? null;

  return (
    <section className="cl-uso" aria-labelledby="cl-uso-titulo">
      <h3 id="cl-uso-titulo" className="cl-uso-titulo">
        Uso
      </h3>

      {cifras && p ? (
        <div>
          <p className={`cl-nota ${cifras.nivel === "aviso" ? "cl-aviso" : cifras.nivel === "tope" ? "cl-error" : ""}`}>
            API del panel este mes: {usdCorto(cifras.mesUsd)} de USD {cifras.mensualUsd} ({String(cifras.porcentaje).replace(".", ",")} %).
            {cifras.nivel === "aviso" ? " Pasó el 80 %." : ""}
            {cifras.nivel === "tope" ? " Tope alcanzado: Claude queda en pausa." : ""}
          </p>
          <div
            className="cl-uso-barra"
            role="progressbar"
            aria-label="Gasto de API del panel contra el tope del mes"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={cifras.anchoBarra}
            aria-valuetext={`${String(cifras.porcentaje).replace(".", ",")} % del tope`}
          >
            <span className={`cl-uso-relleno cl-uso-${cifras.nivel}`} style={{ width: `${cifras.anchoBarra}%` }} />
          </div>
        </div>
      ) : p ? (
        <p className="cl-nota cl-error">{p.motivo}</p>
      ) : fallo ? (
        <p className="cl-nota">No pude leer el gasto del panel ahora.</p>
      ) : (
        <p className="cl-nota">Leyendo el uso…</p>
      )}

      {org ? (
        org.estado === "ok" ? (
          <p className="cl-nota">{textoCostoOrganizacion(org.costo)}</p>
        ) : org.estado === "error" ? (
          <p className="cl-nota cl-aviso">Costo de la organización: {org.motivo}</p>
        ) : (
          <p className="cl-nota">Costo de la organización: sin clave de administración cargada.</p>
        )
      ) : null}

      <a className="cl-uso-enlace" href={URL_USO_PLAN_MAX} target="_blank" rel="noopener noreferrer">
        Ver uso del plan Max<span className="sr-only"> (se abre en una pestaña nueva)</span>
      </a>
      <p className="cl-nota cl-uso-aclara">{NOTA_USO_PLAN_MAX}</p>
    </section>
  );
}
