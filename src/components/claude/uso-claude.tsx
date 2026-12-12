"use client";
/**
 * Cuentas de /claude (11/12, ORDENES 20; 12/12 rediseño): uso de cada modelo del mes contra su tope, como en la
 * captura de referencia: Claude (API del panel, USD 100), Gemini (USD 30) y la Oficina (USD 5 + USD 30). La barra cambia
 * de color al 80 %. Debajo, el costo de la organización (si hay clave de administración) y el enlace al uso del plan Max.
 * No rompe si algo falla: lo dice en una línea.
 */
import { useEffect, useState } from "react";
import { usdCorto } from "@/lib/claude/precios";
import { armarCifrasGasto, NOTA_USO_PLAN_MAX, textoCostoOrganizacion, URL_USO_PLAN_MAX, type UsoOrganizacion } from "@/lib/claude/uso";
import type { CuentaUso } from "@/lib/claude/inicio";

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
  cuentas?: CuentaUso[];
}

const coma = (v: number) => String(v).replace(".", ",");

function FilaCuenta({ c }: { c: CuentaUso }) {
  const pct = coma(c.porcentaje);
  return (
    <li className={`cl-cuenta cl-cuenta-${c.nivel}`}>
      <div className="cl-cuenta-fila">
        <span className="cl-cuenta-nombre">{c.nombre}</span>
        <span className="cl-cuenta-cifra">{c.usadoUsd === null ? "Sin medir" : `USD ${coma(c.usadoUsd)} de ${coma(c.topeUsd)}`}</span>
      </div>
      <div className="cl-uso-barra" role="progressbar" aria-label={`Uso de ${c.nombre} contra su tope del mes`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={c.ancho} aria-valuetext={c.usadoUsd === null ? "Sin medir" : `${pct} % del tope`}>
        <span className={`cl-uso-relleno cl-uso-${c.nivel === "sin_dato" ? "libre" : c.nivel}`} style={{ width: `${c.ancho}%` }} />
      </div>
      <p className="cl-cuenta-nota">
        {c.nivel === "aviso" ? "Pasó el 80 %. " : ""}
        {c.nivel === "tope" ? "Llegó al tope. " : ""}
        {c.nota}
      </p>
    </li>
  );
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
  const cuentas = datos?.cuentas ?? null;

  return (
    <section className="cl-uso" aria-labelledby="cl-uso-titulo">
      <h3 id="cl-uso-titulo" className="cl-uso-titulo">
        Cuentas
      </h3>

      {cuentas ? (
        <ul className="cl-cuentas">
          {cuentas.map((c) => (
            <FilaCuenta key={c.clave} c={c} />
          ))}
        </ul>
      ) : cifras && p ? (
        <div>
          <p className={`cl-nota ${cifras.nivel === "aviso" ? "cl-aviso" : cifras.nivel === "tope" ? "cl-error" : ""}`}>
            API del panel este mes: {usdCorto(cifras.mesUsd)} de USD {cifras.mensualUsd} ({String(cifras.porcentaje).replace(".", ",")} %).
            {cifras.nivel === "aviso" ? " Pasó el 80 %." : ""}
            {cifras.nivel === "tope" ? " Tope alcanzado: Claude queda en pausa." : ""}
          </p>
          <div className="cl-uso-barra" role="progressbar" aria-label="Gasto de API del panel contra el tope del mes" aria-valuemin={0} aria-valuemax={100} aria-valuenow={cifras.anchoBarra} aria-valuetext={`${String(cifras.porcentaje).replace(".", ",")} % del tope`}>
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

      {cuentas && p && !p.medido ? <p className="cl-nota cl-error">{p.motivo}</p> : null}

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
        Uso del plan Max<span className="sr-only"> (se abre en una pestaña nueva)</span>
      </a>
      <p className="cl-nota cl-uso-aclara">{NOTA_USO_PLAN_MAX}</p>
    </section>
  );
}
