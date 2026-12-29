"use client";

/**
 * Arreglos 06/12 · Pedidos de código que esperan tu permiso, en la Oficina.
 * Jarvis los deja con «Espera tu permiso»; los de un perfil también se ven en
 * la Bandeja de ese perfil, y los de «Todo el panel» se ven solo acá. Mismo
 * botón «Aprobar» que la Bandeja: recién ahí pasan a la cola de la Oficina.
 * No programa nada: solo cambia el estado del pedido.
 */
import { useCallback, useEffect, useState } from "react";
import { PropuestaCodigo } from "@/components/bandeja/propuesta-codigo";
import { etiquetaDeTarea, filaATarea, type TareaBandeja } from "@/lib/bandeja-claude";
import { ESTADO_ESPERA_PERMISO, textoTrasAprobar } from "@/lib/jarvis/pedido-codigo";
import { marcaDe, type SlugPerfil } from "@/lib/marca";

const nombreDe = (s: SlugPerfil | null) => (s ? marcaDe(s).nombre : "Todo el panel");

export function PermisosCodigo() {
  const [pedidos, setPedidos] = useState<TareaBandeja[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try {
      const r = await fetch("/api/bandeja-claude", { cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d?.error || "No se pudo leer.");
      const lista = (Array.isArray(d?.tareas) ? d.tareas : []).map(filaATarea).filter((t: TareaBandeja | null): t is TareaBandeja => Boolean(t));
      setPedidos(lista.filter((t: TareaBandeja) => t.estado === ESTADO_ESPERA_PERMISO));
      setError(null);
    } catch {
      setError("No pude leer los pedidos que esperan tu permiso. Probá recargar en un rato.");
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function aprobar(id: string) {
    setOcupado(id);
    setAviso(null);
    try {
      const r = await fetch(`/api/bandeja-claude/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accion: "aprobar" }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d?.error || "No se pudo aprobar.");
      // 11/12: dice si arrancó sola o si hay que apretar «Arrancar ahora» (está en esta misma pantalla).
      setAviso(textoTrasAprobar(d?.disparo?.estado).texto);
      await cargar();
    } catch (err: any) {
      setAviso(err?.message || "No se pudo aprobar.");
    } finally {
      setOcupado(null);
    }
  }

  if (error) return <p className="cz-muted" role="alert">{error}</p>;
  if (!pedidos || pedidos.length === 0) return null;

  return (
    <section aria-labelledby="permisos-codigo-titulo" className="cz-card" style={{ marginBottom: 16 }}>
      <header>
        <h2 id="permisos-codigo-titulo" style={{ fontSize: "1rem", fontWeight: 600 }}>
          {pedidos.length === 1 ? "Un cambio de código espera tu permiso" : `${pedidos.length} cambios de código esperan tu permiso`}
        </h2>
      </header>
      <p className="cz-muted">Jarvis los propuso y no tocó nada. Leé qué cambia, por qué y qué archivos toca; si lo aprobás, pasa a la cola de la Oficina.</p>
      <ul style={{ display: "grid", gap: 12 }}>
        {pedidos.map((t) => (
          <li key={t.id} style={{ borderTop: "1px solid var(--line)", paddingTop: 10 }}>
            <p className="cz-muted">{etiquetaDeTarea(t, nombreDe)}</p>
            {t.tipo_pedido === "codigo" && t.propuesta_codigo ? <PropuestaCodigo propuesta={t.propuesta_codigo} oscuro /> : <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{t.pedido}</p>}
            <button type="button" className="cz-btn" style={{ marginTop: 10 }} disabled={ocupado !== null} onClick={() => aprobar(t.id)} aria-label="Aprobar este cambio de código y pasarlo a la cola de la Oficina">
              {ocupado === t.id ? "Aprobando…" : "Aprobar"}
            </button>
          </li>
        ))}
      </ul>
      <p role="status" aria-live="polite" className="cz-muted">
        {aviso ?? ""}
      </p>
    </section>
  );
}
