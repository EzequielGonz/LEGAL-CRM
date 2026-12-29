"use client";

/**
 * Informe para el dueño (12/12): lo que el comité de auditoría aprobó y la empresa ejecutó, con el botón
 * «Deshacer»; el tablero de plata (captados, derivados y ventas cerradas por rubro, «sin medir» si no hay
 * dato) y el ranking de equipos. Solo lectura, salvo Deshacer. Sin la migración 0712, las listas quedan vacías.
 */
import { useCallback, useEffect, useState } from "react";
import { ETIQUETA_EJECUCION, type EstadoEjecucion } from "@/lib/oficina/empresa/manos";
import { textoCifra, totalDe, type FilaTablero } from "@/lib/oficina/empresa/resultados";
import type { Ranking } from "@/lib/oficina/empresa/ranking";
import { nombreRubro } from "@/lib/oficina/empresa/director";
import type { Slug } from "@/lib/alcance";

interface Ejecucion {
  id: string;
  accion: string;
  estado: EstadoEjecucion;
  motivo: string | null;
  titulo: string;
}

interface Datos {
  tablero: { semanas: string[]; filas: FilaTablero[] };
  ranking: Ranking;
  ejecuciones: Ejecucion[];
}

export function InformeEmpresa() {
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [deshaciendo, setDeshaciendo] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try {
      const r = await fetch("/api/oficina/empresa/resultados", { cache: "no-store" });
      const d = await r.json().catch(() => null);
      if (!r.ok || !d) throw new Error(d?.error || "No se pudo leer el informe.");
      setDatos(d);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo leer el informe.");
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  async function deshacer(id: string) {
    setDeshaciendo(id);
    setMensaje("");
    try {
      const r = await fetch("/api/oficina/empresa/deshacer", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d?.error || "No se pudo deshacer.");
      setMensaje(`Deshecha. ${(d.pasos ?? []).join(" ")}`);
      await cargar();
    } catch (e) {
      setMensaje(e instanceof Error ? e.message : "No se pudo deshacer.");
    } finally {
      setDeshaciendo(null);
    }
  }

  if (error) return <p className="emp-sutil emp-chico">{error}</p>;
  if (!datos) return <p className="emp-sutil emp-chico">Cargando el informe…</p>;

  const porRubro = new Map<Slug, FilaTablero[]>();
  for (const f of datos.tablero.filas) porRubro.set(f.rubro, [...(porRubro.get(f.rubro) ?? []), f]);
  const equipos = datos.ranking.equipos.filter((e) => e.puesto_ranking !== null).slice(0, 5);

  return (
    <div className="emp-informe">
      <h3 className="emp-h3">Lo que ejecutó la empresa</h3>
      {datos.ejecuciones.length === 0 ? (
        <p className="emp-sutil">Todavía no hay ejecuciones auditadas.</p>
      ) : (
        <ul className="emp-lista">
          {datos.ejecuciones.map((e) => (
            <li key={e.id} className="emp-item">
              <div className="emp-item-cab">
                <b>{e.titulo}</b>
                <span className="emp-sutil emp-chico">{ETIQUETA_EJECUCION[e.estado] ?? e.estado}</span>
              </div>
              {e.motivo ? <p className="emp-sutil emp-chico">{e.motivo}</p> : null}
              {(e.estado === "ejecutada" || e.estado === "aprobada_auditoria") && (
                <button type="button" className="emp-boton" disabled={deshaciendo === e.id} onClick={() => void deshacer(e.id)}>
                  {deshaciendo === e.id ? "Deshaciendo…" : "Deshacer"}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {mensaje ? (
        <p className="emp-chico" role="status">
          {mensaje}
        </p>
      ) : null}

      <h3 className="emp-h3">Plata: últimas {datos.tablero.semanas.length} semanas</h3>
      <table className="emp-tabla">
        <thead>
          <tr>
            <th scope="col">Rubro</th>
            <th scope="col">Captados</th>
            <th scope="col">Derivados</th>
            <th scope="col">Ventas cerradas</th>
          </tr>
        </thead>
        <tbody>
          {[...porRubro.entries()].map(([rubro, filas]) => (
            <tr key={rubro}>
              <th scope="row">{nombreRubro(rubro)}</th>
              <td>{textoCifra(totalDe(filas, "captados"))}</td>
              <td>{textoCifra(totalDe(filas, "derivados"))}</td>
              <td>{textoCifra(totalDe(filas, "ventas"))}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3 className="emp-h3">Competencia entre equipos</h3>
      {equipos.length === 0 ? (
        <p className="emp-sutil">Sin medir: todavía ninguna acción se comparó contra el grupo de control.</p>
      ) : (
        <ol className="emp-lista">
          {equipos.map((e) => (
            <li key={e.sala} className="emp-item">
              <b>
                {e.puesto_ranking}.º {e.nombre}
              </b>{" "}
              <span className="emp-sutil emp-chico">
                {textoCifra(e.puntos)} puntos · captados {textoCifra(e.captados)} · ventas {textoCifra(e.ventas)}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
