"use client";

import Link from "next/link";
import type { TarjetaJarvis } from "@/lib/jarvis/tablero";
import { TarjetaResultado } from "@/components/jarvis/jv-resultado";
import { JvBorrador, type BorradorVista } from "@/components/jarvis/jv-borrador";

/**
 * Tarjetas y borradores de una respuesta de Jarvis en la pantalla de Jarvis,
 * el Cerebro y el Laboratorio (06/12). Antes esas pantallas no los mostraban:
 * Jarvis decía «Borrador listo» y no se veía nada. En la variante «jarvis» se
 * usan las mismas piezas que la hoja; en la «clasica», una versión simple con
 * los colores del panel (contraste AA en claro y oscuro).
 */
export function ResultadosJarvis({ tarjetas = [], borradores = [], variante }: { tarjetas?: TarjetaJarvis[]; borradores?: BorradorVista[]; variante: "jarvis" | "clasica" }) {
  if (tarjetas.length === 0 && borradores.length === 0) return null;
  if (variante === "jarvis") {
    return (
      <>
        {tarjetas.map((t, k) => (
          <TarjetaResultado key={`t${k}`} t={t} />
        ))}
        {borradores.map((b, k) => (
          <JvBorrador key={`b${k}`} b={b} />
        ))}
      </>
    );
  }
  return (
    <>
      {tarjetas.map((t, k) => (
        <TarjetaClasica key={`t${k}`} t={t} />
      ))}
      {borradores.map((b, k) => (
        <JvBorrador key={`b${k}`} b={b} variante="clasica" />
      ))}
    </>
  );
}

function TarjetaClasica({ t }: { t: TarjetaJarvis }) {
  const filas: { titulo: string; detalle: string }[] =
    t.tipo === "barras"
      ? t.datos.map((d) => ({ titulo: d.etiqueta, detalle: d.valor.toLocaleString("es-AR") }))
      : t.tipo === "personas"
        ? t.personas.map((p) => ({ titulo: p.nombre, detalle: p.detalle }))
        : t.filas.map((f) => ({ titulo: f.etiqueta, detalle: `${f.valor}${f.ok ? "" : " · revisar"}` }));
  return (
    <div className="mt-2 rounded-xl border border-slate-200 bg-white p-3">
      <p className="text-sm font-semibold text-slate-900">{t.titulo}</p>
      <ul className="mt-1 space-y-1" aria-label={t.titulo}>
        {filas.map((f, i) => (
          <li key={`${f.titulo}-${i}`} className="flex justify-between gap-3 text-sm">
            <span className="text-slate-800">{f.titulo}</span>
            <span className="text-right font-medium text-slate-900">{f.detalle}</span>
          </li>
        ))}
      </ul>
      {(t.nota || ("enlace" in t && t.enlace)) && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          {t.nota && <span>{t.nota}</span>}
          {"enlace" in t && t.enlace && (
            <Link prefetch={false} href={t.enlace.href} className="inline-flex min-h-[44px] items-center font-semibold text-slate-900 underline">
              {t.enlace.texto}
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
