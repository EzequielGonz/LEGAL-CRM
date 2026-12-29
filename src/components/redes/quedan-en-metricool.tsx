"use client";

import { useEffect, useState } from "react";
import { pedirConfirmacion } from "@/components/ui/dialogo-confirmar";
import { textoQuedanEnMetricool, textoSacadas } from "@/lib/redes/pausa-textos";

/**
 * Con el calendario en pausa (25/12): cuántas publicaciones ya están en Metricool, que salen igual, y el botón para
 * sacarlas de allá. No muestra nada si no queda ninguna.
 */
export function QuedanEnMetricool({ perfil, cantidad }: { perfil: string; cantidad: number | null }) {
  const [quedan, setQuedan] = useState(cantidad);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  useEffect(() => setQuedan(cantidad), [cantidad]);

  async function sacar() {
    if (!(await pedirConfirmacion({ titulo: "¿Sacar de Metricool lo que falta publicar?", texto: "No se publican. Quedan guardadas en el panel; para que salgan hay que volver a programarlas con otra fecha u hora.", confirmar: "Sacar de Metricool", cancelar: "Volver", peligro: true }))) return;
    setOcupado(true);
    setAviso(null);
    try {
      const res = await fetch("/api/contenido/politica", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ perfil, canal: "todos", sacarDeMetricool: true }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return setAviso({ ok: false, texto: data?.error ?? "No se pudieron sacar." });
      setAviso(textoSacadas(data.resultado));
      setQuedan(data.enMetricool ?? null);
    } catch {
      setAviso({ ok: false, texto: "Se cortó la conexión y no se sabe cuántas se sacaron. Recargá la página antes de repetir." });
    } finally {
      setOcupado(false);
    }
  }

  const texto = textoQuedanEnMetricool(quedan);
  if (!texto && !aviso) return null;
  return (
    <div className="w-full space-y-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
      {texto && <p role="alert">{texto}</p>}
      {texto && (
        <button type="button" disabled={ocupado} onClick={sacar} className="tactil rounded-lg border border-amber-700 px-4 text-sm font-medium disabled:opacity-60">
          {ocupado ? "Sacando…" : "Sacar de Metricool"}
        </button>
      )}
      {aviso && <p role="status" className={aviso.ok ? "font-medium" : "font-medium text-red-700"}>{aviso.texto}</p>}
    </div>
  );
}
