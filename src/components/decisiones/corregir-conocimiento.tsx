"use client";

import { useState } from "react";
import { claseDe, cuerpoDeCorreccion, NOMBRE_CLASE, pieDeConocimiento, type Conocimiento } from "@/lib/cerebro/conocimiento";
import type { SlugPerfil } from "@/lib/marca";
import "./decisiones.css";

/**
 * De dónde sale una anotación del Cerebro, a cuál reemplazó y por qué, y el formulario para corregirla (25/12,
 * etapa 2 del plan). Va dentro de cada anotación de «Lo que el cerebro aprendió». La anterior se archiva, no se borra.
 */
export function CorregirConocimiento({ item, perfil, alGuardar }: { item: Conocimiento; perfil: SlugPerfil | null; alGuardar: () => void | Promise<void> }) {
  const [contenido, setContenido] = useState(item.contenido);
  const [motivo, setMotivo] = useState("");
  const [hasta, setHasta] = useState(item.vigente_hasta ? new Date(Date.parse(item.vigente_hasta) - 3 * 3_600_000).toISOString().slice(0, 10) : "");
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (ocupado) return;
    setOcupado(true);
    setAviso(null);
    try {
      const res = await fetch("/api/cerebro/conocimiento", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cuerpoDeCorreccion(item, perfil, { contenido, motivo, vigente_hasta: hasta || null })),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return setAviso({ ok: false, texto: typeof data.error === "string" ? data.error : "No se pudo guardar. Probá de nuevo." });
      setMotivo("");
      setAviso({ ok: true, texto: "Corregida. La anterior quedó archivada." });
      await alGuardar();
    } catch {
      setAviso({ ok: false, texto: "Sin conexión. Probá de nuevo." });
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div>
      <p className="dd-nota">
        {NOMBRE_CLASE[claseDe(item)]} · {pieDeConocimiento(item)}
      </p>
      {item.reemplaza ? <p className="dd-detalle">Antes decía: {item.reemplaza.contenido}</p> : null}
      <details className="dd-corregir">
        <summary>Corregir</summary>
        <form onSubmit={guardar} aria-busy={ocupado || undefined}>
          <label className="dd-campo">
            Cómo queda
            <textarea value={contenido} onChange={(e) => setContenido(e.target.value)} rows={4} minLength={5} maxLength={4000} required />
          </label>
          <label className="dd-campo">
            ¿Por qué la corregís?
            <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={2} minLength={5} maxLength={400} required />
          </label>
          <label className="dd-campo">
            Vale hasta (opcional)
            <input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} />
          </label>
          <button type="submit" className="dd-boton dd-boton--si" disabled={ocupado || motivo.trim().length < 5 || contenido.trim().length < 5}>
            {ocupado ? "Guardando…" : "Guardar la corrección"}
          </button>
        </form>
      </details>
      <p role="status" className={aviso && !aviso.ok ? "dd-error" : "dd-nota"}>
        {aviso?.texto}
      </p>
    </div>
  );
}
