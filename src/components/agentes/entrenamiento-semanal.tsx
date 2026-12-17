"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { Confirmar, type PedidoConfirmacion } from "@/components/laboratorio/confirmar";
import { irAPestana } from "./pestanas-bot";
import "@/components/laboratorio/laboratorio.css";

/**
 * 05/12 · Pestaña «Entrenamiento» de Bot IA: el bot aprende solo, una vez por semana.
 * Cada lunes se toman hasta 6 charlas reales de la semana de ESTE perfil, sin nombres, teléfonos
 * ni datos, se prueban con el bot de hoy en el simulador y queda una propuesta para aprobar acá y
 * en los pedidos de mejora. Nunca cambia el bot sin la aprobación (PIN y confirmación reforzada).
 */

interface Resumen { respuestas: number; retenidas: number; vacias: number; largas: number; conPregunta: number; motivos: string[] }
interface Corrida {
  id: string;
  semana: string;
  estado: string;
  casos: { id: string; mensajes: string[] }[];
  descartadas: number;
  resultados: { casos?: { id: string; mensajes: string[]; respuestas: string[]; resumen: Resumen }[]; tokens?: { entrada: number; salida: number } } | null;
  propuesta: string | null;
  motivos: string[];
  error: string | null;
  aprobada_at: string | null;
  created_at: string;
}

const ESTADO: Record<string, string> = {
  corriendo: "Corriendo",
  sin_casos: "Sin charlas para probar",
  sin_cambios: "Sin fallas: no hace falta cambiar nada",
  propuesta: "Propuesta para aprobar",
  aprobada: "Aprobada y aplicada",
  descartada: "Descartada",
  error: "No se pudo correr",
};

async function pedir<T = any>(url: string, cuerpo?: unknown): Promise<T> {
  const r = await fetch(url, { method: cuerpo === undefined ? "GET" : "POST", cache: "no-store", headers: cuerpo === undefined ? undefined : { "Content-Type": "application/json" }, body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error ?? "No se pudo completar. Probá de nuevo en un momento.");
  return j as T;
}

export function EntrenamientoSemanal({ perfil, nombre }: { perfil: string; nombre: string }) {
  const idT = useId();
  const idPin = useId();
  const [corridas, setCorridas] = useState<Corrida[] | null>(null);
  const [apagado, setApagado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [pin, setPin] = useState("");
  const [pedido, setPedido] = useState<PedidoConfirmacion | null>(null);

  const cargar = useCallback(async () => {
    try {
      const j = await pedir<{ apagado: boolean; corridas: Corrida[] }>(`/api/agentes/entrenamiento?perfil=${encodeURIComponent(perfil)}`);
      setCorridas(j.corridas ?? []);
      setApagado(!!j.apagado);
      setError(null);
    } catch (e) {
      setCorridas([]);
      setError((e as Error).message);
    }
  }, [perfil]);
  useEffect(() => { void cargar(); }, [cargar]);

  async function correrAhora() {
    setOcupado(true);
    setOk(null);
    setError(null);
    try {
      const r = await pedir<{ estado?: string; yaCorrida?: boolean; casos?: number }>("/api/agentes/entrenamiento", { perfil, accion: "correr" });
      setOk(r.estado === "sin_casos" ? "No hubo charlas de la semana para probar." : r.estado === "sin_cambios" ? `Se probaron ${r.casos} charlas y no hubo fallas.` : `Listo: se probaron ${r.casos ?? 0} charlas. Mirá la propuesta abajo.`);
      await cargar();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  function aprobar(c: Corrida) {
    setPedido({
      titulo: `¿Aplico la propuesta de la semana ${c.semana} al bot de ${nombre}?`,
      reforzada: true,
      textoSi: "Sí, aplicar",
      detalle: (
        <>
          <p>Se suma este bloque a las instrucciones del bot de {nombre}:</p>
          <pre className="lab-sub whitespace-pre-wrap text-xs">{c.propuesta}</pre>
          <p>Queda en el historial y se puede volver atrás desde el Laboratorio.</p>
        </>
      ),
      hacer: async () => {
        const r = await pedir<{ donde: string }>("/api/agentes/entrenamiento", { perfil, accion: "aprobar", id: c.id, pin });
        setPin("");
        await cargar();
        return `Aplicado en ${r.donde}.`;
      },
    });
  }

  function descartar(c: Corrida) {
    setPedido({
      titulo: `¿Descarto la propuesta de la semana ${c.semana}?`,
      textoSi: "Sí, descartar",
      detalle: <p>No se borra: queda guardada como descartada. El bot de {nombre} no cambia.</p>,
      hacer: async () => {
        await pedir("/api/agentes/entrenamiento", { perfil, accion: "descartar", id: c.id });
        await cargar();
        return "Propuesta descartada.";
      },
    });
  }

  function probar(c: Corrida) {
    try { sessionStorage.setItem("comparar-preset", JSON.stringify({ perfil, a: { tipo: "hoy" }, b: { tipo: "propuesta", id: c.id } })); } catch { /* nada */ }
    irAPestana("comparar");
  }

  return (
    <section aria-labelledby={idT} className="lab space-y-4">
      <div className="lab-tarjeta">
        <h2 id={idT} className="text-xl font-semibold">Entrenamiento semanal del bot de {nombre}</h2>
        <p className="lab-t2 mt-1 max-w-2xl text-sm">
          Cada lunes desde las 9 se toman hasta 6 charlas reales de la semana, se les sacan nombres, teléfonos y datos, se prueban con el bot de hoy y queda una propuesta acá y en los pedidos de mejora. Nada cambia sin tu aprobación.
        </p>
        {apagado && <p className="lab-msg lab-msg-error mt-3">Está apagado con la variable ENTRENAMIENTO_SEMANAL.</p>}
        <div className="lab-acciones mt-3">
          <button type="button" className="lab-boton" disabled={ocupado || apagado} onClick={correrAhora}>
            {ocupado ? "Probando… (hasta un minuto)" : "Correr ahora"}
          </button>
        </div>
        <p className="lab-ayuda">Usa un poco de IA, dentro del tope de gasto. Si ya corrió esta semana, la reemplaza.</p>
      </div>

      {error && <p role="alert" className="lab-msg lab-msg-error">{error}</p>}
      {ok && <p role="status" className="lab-msg lab-msg-ok">{ok}</p>}

      {!corridas ? (
        <p role="status" className="lab-t2 text-sm">Cargando…</p>
      ) : corridas.length === 0 ? (
        <div className="lab-tarjeta"><p className="text-sm">Todavía no corrió ninguna semana para {nombre}.</p></div>
      ) : (
        corridas.map((c) => {
          const casos = c.resultados?.casos ?? [];
          return (
            <article key={c.id} className="lab-tarjeta space-y-3" aria-label={`Semana ${c.semana}`}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-lg font-semibold">Semana {c.semana}</h3>
                <p className="text-sm font-semibold">{ESTADO[c.estado] ?? c.estado}</p>
              </div>
              <p className="lab-t2 text-sm">
                {c.casos?.length ?? 0} charlas probadas{c.descartadas ? ` · ${c.descartadas} descartadas por repetidas o con datos` : ""}
                {c.resultados?.tokens ? ` · ${(c.resultados.tokens.entrada + c.resultados.tokens.salida).toLocaleString("es-AR")} tokens` : ""}
              </p>
              {c.error && <p className="lab-msg lab-msg-error">{c.error}</p>}
              {c.propuesta && (
                <div>
                  <p className="text-sm font-semibold">Qué falló: {c.motivos.join(", ")}</p>
                  <pre className="lab-sub mt-2 whitespace-pre-wrap text-sm">{c.propuesta}</pre>
                </div>
              )}
              {casos.length > 0 && (
                <details className="lab-sub">
                  <summary className="cursor-pointer text-sm font-semibold">Ver las charlas probadas (sin datos de nadie)</summary>
                  <ul className="mt-2 space-y-3">
                    {casos.map((k) => (
                      <li key={k.id} className="text-sm">
                        <p><strong>Persona:</strong> {k.mensajes.join(" / ")}</p>
                        {k.respuestas.map((r, i) => <p key={i} className="lab-t2"><strong>Bot:</strong> {r}</p>)}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              {c.estado === "propuesta" && (
                <div className="space-y-2">
                  <div className="max-w-xs">
                    <label htmlFor={`${idPin}-${c.id}`} className="lab-etiqueta">Código de confirmación</label>
                    <input id={`${idPin}-${c.id}`} className="lab-campo" type="password" inputMode="numeric" autoComplete="off" value={pin} onChange={(e) => setPin(e.target.value)} />
                  </div>
                  <div className="lab-acciones">
                    <button type="button" className="lab-boton-sec" onClick={() => probar(c)}>Probar la propuesta</button>
                    <button type="button" className="lab-boton" disabled={!pin} onClick={() => aprobar(c)}>Aprobar y aplicar</button>
                    <button type="button" className="lab-boton-peligro" onClick={() => descartar(c)}>Descartar</button>
                  </div>
                </div>
              )}
            </article>
          );
        })
      )}
      {pedido && <Confirmar pedido={pedido} onCerrar={() => setPedido(null)} onResultado={(o, e) => { setOk(o); setError(e); }} />}
    </section>
  );
}
