"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { diaDecision, type DecisionTomada } from "@/lib/decisiones/memoria";
import { NOMBRE_PERFIL, type Decision, type SlugDecision } from "@/lib/decisiones/reglas";

const HECHA = { aprobada: "Aprobada", rechazada: "Rechazada" } as const;

/** Cuántas se muestran de entrada y cuántas suma «Ver más». */
const TANDA = 10;

/**
 * Lo que el dueño ya decidió (25/12, etapa 2 del plan): cuándo, por qué, hasta cuándo vale y qué decisión reemplazó.
 * Cambiarla pide el motivo; la anterior no se borra, queda en el historial.
 */
export function YaDecidido({ decididas, vista }: { decididas: DecisionTomada[]; vista: SlugDecision | null }) {
  const [tope, setTope] = useState(TANDA);
  if (decididas.length === 0) return null;
  const quedan = decididas.length - tope;
  return (
    <details className="dd-hechas">
      <summary>Propuestas que ya decidiste ({decididas.length})</summary>
      <ul className="dd-lista">
        {decididas.slice(0, tope).map((d) => (
          <li key={`${d.perfil}/${d.clave}`} className="dd-tarjeta">
            <p className="dd-etiquetas">
              <span className="dd-estado">{d.vencida ? `${HECHA[d.estado]}, vencida` : HECHA[d.estado]}</span>
              {!vista ? <span className="dd-perfil">{d.perfil === "general" ? "Todos los perfiles" : NOMBRE_PERFIL[d.perfil]}</span> : null}
            </p>
            <h3 className="dd-asunto">{d.titulo}</h3>
            <p className="dd-nota">
              {diaDecision(d.fecha)}, por el {d.responsable}
              {d.vigente_hasta ? `. ${d.vencida ? "Valió" : "Vale"} hasta el ${diaDecision(d.vigente_hasta)}` : ""}
            </p>
            {d.motivo ? <p className="dd-detalle">Motivo: {d.motivo}</p> : null}
            {d.antes ? (
              <p className="dd-detalle">
                {d.antes.estado === d.estado ? "Renueva" : "Reemplaza a"} la del {diaDecision(d.antes.fecha)}: estaba {HECHA[d.antes.estado].toLowerCase()}.
              </p>
            ) : null}
            <Cambiar d={d} vista={vista} />
          </li>
        ))}
      </ul>
      {quedan > 0 ? (
        <button type="button" className="dd-boton dd-boton--no" onClick={() => setTope(tope + TANDA)}>
          Ver {Math.min(TANDA, quedan)} más de {quedan}
        </button>
      ) : null}
    </details>
  );
}

function Cambiar({ d, vista }: { d: DecisionTomada; vista: SlugDecision | null }) {
  const router = useRouter();
  const [motivo, setMotivo] = useState("");
  const [hasta, setHasta] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const nueva = d.estado === "aprobada" ? "rechazada" : "aprobada";

  async function guardar(decision: Decision) {
    if (ocupado) return;
    setOcupado(true);
    setAviso(null);
    try {
      const res = await fetch("/api/decisiones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ perfil: d.perfil, clave: d.clave, decision, vista, corrige: true, motivo, vigente_hasta: hasta || null }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return setAviso({ ok: false, texto: typeof data.error === "string" ? data.error : "No se pudo guardar. Probá de nuevo." });
      setMotivo("");
      setHasta("");
      setAviso({ ok: true, texto: "Guardado. La decisión anterior queda en el historial." });
      router.refresh();
    } catch {
      setAviso({ ok: false, texto: "Sin conexión. Probá de nuevo." });
    } finally {
      setOcupado(false);
    }
  }

  const falta = ocupado || motivo.trim().length < 5;
  return (
    <details className="dd-corregir">
      <summary>{d.vencida ? "Renovar o cambiar esta decisión" : "Cambiar esta decisión"}</summary>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void guardar(d.vencida ? d.estado : nueva);
        }}
        aria-busy={ocupado || undefined}
      >
        <label className="dd-campo">
          {d.vencida ? "¿Por qué la renovás o la cambiás?" : "¿Por qué la cambiás?"}
          <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={2} minLength={5} maxLength={400} required />
        </label>
        <label className="dd-campo">
          Vale hasta (opcional)
          <input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} />
        </label>
        {d.vencida ? (
          <button type="submit" className="dd-boton dd-boton--si" disabled={falta}>
            {ocupado ? "Guardando…" : `Renovar como ${d.estado}`}
          </button>
        ) : null}
        <button type={d.vencida ? "button" : "submit"} className={d.vencida ? "dd-boton dd-boton--no" : "dd-boton dd-boton--si"} onClick={d.vencida ? () => void guardar(nueva) : undefined} disabled={falta}>
          {ocupado ? "Guardando…" : `Pasar a ${nueva}`}
        </button>
      </form>
      <p role="status" className={aviso && !aviso.ok ? "dd-error" : "dd-nota"}>
        {aviso?.texto}
      </p>
    </details>
  );
}
