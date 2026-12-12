"use client";
/**
 * Uso de cada modelo al pie de la barra izquierda (12/12, `cerebro/diseno-claude-inicio.md`):
 * Claude contra USD 100, Gemini contra USD 30 y la Oficina contra sus topes. La barra pasa a
 * «aviso» al 80 % y a «tope» al 100 %, siempre con la cifra escrita (nunca solo color). Abajo, el
 * enlace al uso del plan Max, que Anthropic no deja leer desde afuera.
 */
import { barraUso, type UsoModelo } from "@/lib/claude/inicio";
import { NOTA_USO_PLAN_MAX, URL_USO_PLAN_MAX } from "@/lib/claude/uso";
import { Icono } from "./iconos";

const NIVEL: Record<string, string> = { libre: "", aviso: " · pasó el 80 %", tope: " · tope alcanzado" };

export function UsoModelos({ usos }: { usos: UsoModelo[] }) {
  return (
    <section className="cl-uso" aria-labelledby="cl-uso-titulo">
      <h2 id="cl-uso-titulo" className="cl-seccion-titulo">
        Uso del mes
      </h2>
      <ul className="cl-uso-lista">
        {usos.map((u) => {
          const b = barraUso(u);
          return (
            <li key={u.id} className="cl-uso-fila" title={u.detalle ?? undefined}>
              <div className="cl-uso-cab">
                <span className="cl-uso-nombre">{u.nombre}</span>
                <span className={`cl-uso-cifra${b ? ` cl-uso-${b.nivel}` : ""}`}>{b ? b.porcentajeTexto : "Sin medir"}</span>
              </div>
              {b ? (
                <div
                  className="cl-uso-barra"
                  role="progressbar"
                  aria-label={`${u.nombre}: gasto del mes contra el tope`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={b.anchoBarra}
                  aria-valuetext={`${b.texto} (${b.porcentajeTexto})${NIVEL[b.nivel]}`}
                >
                  <span className={`cl-uso-relleno cl-uso-${b.nivel}`} style={{ transform: `scaleX(${b.anchoBarra / 100})` }} />
                </div>
              ) : (
                <div className="cl-uso-barra cl-uso-barra-vacia" aria-hidden="true" />
              )}
              <p className="cl-uso-detalle">
                {b ? b.texto : `Tope USD ${u.topeUsd}`}
                {b && b.nivel !== "libre" ? <strong className={`cl-uso-${b.nivel}`}>{NIVEL[b.nivel]}</strong> : null}
              </p>
            </li>
          );
        })}
      </ul>
      <a className="cl-uso-enlace" href={URL_USO_PLAN_MAX} target="_blank" rel="noopener noreferrer" title={NOTA_USO_PLAN_MAX}>
        Uso del plan Max
        <Icono nombre="externo" tamano={16} />
        <span className="sr-only"> (se abre en una pestaña nueva; {NOTA_USO_PLAN_MAX})</span>
      </a>
    </section>
  );
}
